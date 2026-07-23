/**
 * Dry-run validation for seed:rag — safe to run before seeding the full corpus.
 *
 * Isolated from the production seed path: inserts a SMALL batch of chunks under
 * sentinel docSlugs ("_dryrun-*"), validates, then deletes them. Real corpus
 * rows (any docSlug not starting with "_dryrun-") are never touched.
 *
 * Checks:
 *   1. Embeds chunks from the first 2 corpus docs (≤10 chunks) via the active
 *      provider (NIM nv-embed-v1 when NIM_MODE=true, else OpenAI).
 *   2. Reads the rows back: vector dimensionality + embeddingModel tag.
 *   3. Plants a decoy row tagged with the OTHER embedding model and runs a real
 *      retrieval query — asserts results come back and the decoy is excluded
 *      (i.e. the embeddingModel filter scopes correctly).
 *
 * Run: npx tsx scripts/dry-run-rag.ts
 */
import "dotenv/config";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "../src/lib/prisma";
import { chunkMarkdown } from "../src/lib/ai/rag/chunking";
import { currentEmbeddingModel, embedBatch } from "../src/lib/ai/rag/embeddings";
import { searchRegulatoryCorpus } from "../src/lib/ai/rag/retrieval";
import { aiConfig } from "../src/lib/ai/config";

const CORPUS_DIR = join(process.cwd(), "prisma", "rag-corpus");
const SENTINEL = "_dryrun-";
const MAX_DOCS = 2;
const MAX_CHUNKS = 10;

const failures: string[] = [];
function report(name: string, ok: boolean, detail: string) {
  console.log(`  ${ok ? "✓ PASS" : "✗ FAIL"}  ${name} — ${detail}`);
  if (!ok) failures.push(name);
}

async function cleanup() {
  const deleted = await prisma.regulatoryChunk.deleteMany({
    where: { docSlug: { startsWith: SENTINEL } },
  });
  if (deleted.count > 0) console.log(`\nCleaned up ${deleted.count} dry-run rows.`);
}

async function main() {
  console.log(`Mode: ${aiConfig.nimMode ? "NIM" : "default"}`);
  const model = currentEmbeddingModel();
  console.log(`Resolved embedding model: ${model}\n`);

  if (!aiConfig.embeddingsReady()) {
    console.error(
      aiConfig.nimMode
        ? "✗ FAIL — NIM_MODE=true but NVIDIA_API_KEY is not set. Add it to .env and re-run."
        : "✗ FAIL — OPENAI_API_KEY is not set. Add it to .env and re-run.",
    );
    process.exit(1);
  }

  await cleanup(); // clear leftovers from any previous aborted run

  try {
    // ── 1. Embed a small batch ────────────────────────────────────────────────
    const files = readdirSync(CORPUS_DIR).filter((f) => f.endsWith(".md")).sort().slice(0, MAX_DOCS);
    const batch: { slug: string; heading: string; content: string }[] = [];
    for (const file of files) {
      const slug = SENTINEL + file.replace(/\.md$/, "");
      const markdown = readFileSync(join(CORPUS_DIR, file), "utf8");
      const title = markdown.match(/^# (.+)$/m)?.[1] ?? slug;
      for (const c of chunkMarkdown(title, markdown)) {
        if (batch.length >= MAX_CHUNKS) break;
        batch.push({ slug, heading: c.heading, content: c.content });
      }
    }
    console.log(`Embedding ${batch.length} chunks from ${files.join(", ")} ...`);

    let embeddings: number[][];
    try {
      embeddings = await embedBatch(batch.map((b) => b.content));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      report("embedding call", false, msg);
      if (/404|not.?found|no such model/i.test(msg)) {
        console.error(
          `\n  → Likely a model-ID mismatch: "${model}" may not be the exact NIM catalog ID.` +
            `\n    Check build.nvidia.com and fix the one line in models.yaml (nim.embedding).`,
        );
      }
      throw new Error("aborting — cannot embed");
    }
    report("embedding call", true, `${embeddings.length} vectors returned`);

    const apiDims = new Set(embeddings.map((e) => e.length));
    report(
      "API vector dimensionality",
      apiDims.size === 1,
      `dims from API: ${[...apiDims].join(", ")}`,
    );

    for (let i = 0; i < batch.length; i++) {
      const vector = `[${embeddings[i].join(",")}]`;
      await prisma.$executeRaw`
        INSERT INTO "RegulatoryChunk" (id, "docSlug", heading, content, embedding, "embeddingModel", "createdAt")
        VALUES (${crypto.randomUUID()}, ${batch[i].slug}, ${batch[i].heading}, ${batch[i].content}, ${vector}::vector, ${model}, NOW())
      `;
    }

    // ── 2. Read back: dims + tag ──────────────────────────────────────────────
    const rows = await prisma.$queryRaw<
      { docSlug: string; embeddingModel: string; dims: number }[]
    >`
      SELECT "docSlug", "embeddingModel", vector_dims(embedding) AS dims
      FROM "RegulatoryChunk"
      WHERE "docSlug" LIKE ${SENTINEL + "%"}
    `;
    const dbDims = new Set(rows.map((r) => Number(r.dims)));
    const tags = new Set(rows.map((r) => r.embeddingModel));
    report(
      "rows persisted",
      rows.length === batch.length,
      `${rows.length}/${batch.length} rows in RegulatoryChunk`,
    );
    report(
      "stored vector dimensionality",
      dbDims.size === 1 && [...apiDims][0] === [...dbDims][0],
      `dims in DB: ${[...dbDims].join(", ")}`,
    );
    report(
      "embeddingModel tag",
      tags.size === 1 && tags.has(model),
      `tag: ${[...tags].join(", ")} (expected: ${model})`,
    );

    // ── 3. Retrieval scoping: plant a decoy tagged with the OTHER model ──────
    const decoyModel =
      model === "text-embedding-3-small" ? "nvidia/nv-embed-v1" : "text-embedding-3-small";
    const decoyDims = decoyModel === "nvidia/nv-embed-v1" ? 4096 : 1536;
    const decoyVector = `[${Array(decoyDims).fill(0).join(",")}]`;
    await prisma.$executeRaw`
      INSERT INTO "RegulatoryChunk" (id, "docSlug", heading, content, embedding, "embeddingModel", "createdAt")
      VALUES (${crypto.randomUUID()}, ${SENTINEL + "decoy"}, ${"decoy"}, ${"Section 80C decoy row embedded with a different model — retrieval must never return this."}, ${decoyVector}::vector, ${decoyModel}, NOW())
    `;

    // Query must target content that's actually IN the small batch (the first
    // docs alphabetically are ltcg-stcg.md and ppf-epf-nps.md).
    const results = await searchRegulatoryCorpus(
      "What is the LTCG tax rate when selling equity mutual funds?",
      5,
    );
    report(
      "retrieval returns results",
      results.length > 0,
      results.length > 0
        ? `${results.length} chunks, top: [${results[0].docSlug} > ${results[0].heading}] score ${results[0].score.toFixed(3)}`
        : "0 results — filter may be scoping wrong or embeddings mismatched",
    );
    report(
      "retrieval excludes other-model rows",
      results.every((r) => r.docSlug !== SENTINEL + "decoy"),
      `decoy (tagged ${decoyModel}) ${results.some((r) => r.docSlug === SENTINEL + "decoy") ? "LEAKED into results" : "correctly excluded"}`,
    );
  } finally {
    await cleanup();
  }

  console.log(
    failures.length === 0
      ? "\n✅ DRY RUN PASSED — seed:rag is safe to run on the full corpus (npm run seed:rag)."
      : `\n❌ DRY RUN FAILED — ${failures.length} check(s) failed: ${failures.join("; ")}. Do NOT run the full seed yet.`,
  );
  await prisma.$disconnect();
  process.exit(failures.length === 0 ? 0 : 1);
}

main().catch(async (err) => {
  console.error("\n❌ DRY RUN ABORTED:", err instanceof Error ? err.message : err);
  await cleanup().catch(() => {});
  await prisma.$disconnect();
  process.exit(1);
});
