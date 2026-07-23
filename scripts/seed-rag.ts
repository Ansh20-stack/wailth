/**
 * Seed the pgvector regulatory corpus: chunk + embed + insert.
 * Idempotent per doc (delete-then-insert by docSlug).
 *
 * Run: npm run seed:rag   (requires OPENAI_API_KEY and DATABASE_URL)
 */
import "dotenv/config";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { prisma } from "../src/lib/prisma";
import { chunkMarkdown } from "../src/lib/ai/rag/chunking";
import { currentEmbeddingModel, embedBatch } from "../src/lib/ai/rag/embeddings";
import { aiConfig } from "../src/lib/ai/config";

const CORPUS_DIR = join(process.cwd(), "prisma", "rag-corpus");

async function main() {
  if (!aiConfig.embeddingsReady()) {
    console.error(
      aiConfig.nimMode
        ? "NIM_MODE=true but NVIDIA_API_KEY is not set — cannot embed with nv-embed-v1."
        : "OPENAI_API_KEY is not set — embeddings unavailable. The RAG stage will simply return no chunks until you seed.",
    );
    process.exit(1);
  }

  const embeddingModel = currentEmbeddingModel();
  console.log(`Mode: ${aiConfig.nimMode ? "NIM" : "default"} — embedding with ${embeddingModel}\n`);

  const files = readdirSync(CORPUS_DIR).filter((f) => f.endsWith(".md"));
  if (files.length === 0) {
    console.error(`No markdown files in ${CORPUS_DIR}`);
    process.exit(1);
  }

  for (const file of files) {
    const slug = file.replace(/\.md$/, "");
    const markdown = readFileSync(join(CORPUS_DIR, file), "utf8");
    const title = markdown.match(/^# (.+)$/m)?.[1] ?? slug;
    const chunks = chunkMarkdown(title, markdown);

    if (chunks.length === 0) {
      console.warn(`  ${slug}: no chunks, skipping`);
      continue;
    }

    console.log(`Embedding ${slug} (${chunks.length} chunks)...`);
    const embeddings = await embedBatch(chunks.map((c) => c.content));

    // Idempotent re-seed per (doc, embedding model) — other models' corpora untouched.
    await prisma.regulatoryChunk.deleteMany({
      where: { docSlug: slug, embeddingModel },
    });
    for (let i = 0; i < chunks.length; i++) {
      const vector = `[${embeddings[i].join(",")}]`;
      await prisma.$executeRaw`
        INSERT INTO "RegulatoryChunk" (id, "docSlug", heading, content, embedding, "embeddingModel", "createdAt")
        VALUES (${crypto.randomUUID()}, ${slug}, ${chunks[i].heading}, ${chunks[i].content}, ${vector}::vector, ${embeddingModel}, NOW())
      `;
    }
    console.log(`  ${slug}: inserted ${chunks.length} chunks`);
  }

  const count = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT count(*) AS count FROM "RegulatoryChunk"
    WHERE embedding IS NOT NULL AND "embeddingModel" = ${embeddingModel}
  `;
  console.log(`\nDone. ${count[0].count} embedded chunks for ${embeddingModel}.`);
  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
