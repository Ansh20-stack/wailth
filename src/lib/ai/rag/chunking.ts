export interface CorpusChunk {
  heading: string;
  content: string;
}

const MAX_CHUNK_CHARS = 1800;

/**
 * Split a markdown doc on `##` headings; hard-split oversized sections.
 * Each chunk's content is prefixed with `docTitle > heading` for embedding quality.
 */
export function chunkMarkdown(docTitle: string, markdown: string): CorpusChunk[] {
  const sections = markdown.split(/^## /m);
  const chunks: CorpusChunk[] = [];

  for (const section of sections) {
    const trimmed = section.trim();
    if (!trimmed) continue;
    const [firstLine, ...rest] = trimmed.split("\n");
    const heading = firstLine.replace(/^#+\s*/, "").trim() || docTitle;
    const body = rest.join("\n").trim();
    if (!body) continue;

    for (let i = 0; i < body.length; i += MAX_CHUNK_CHARS) {
      const part = body.slice(i, i + MAX_CHUNK_CHARS).trim();
      if (part.length < 40) continue;
      chunks.push({
        heading,
        content: `${docTitle} > ${heading}\n\n${part}`,
      });
    }
  }
  return chunks;
}
