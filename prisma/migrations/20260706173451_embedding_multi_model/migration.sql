-- Drop the 1536-dim constraint so OpenAI (1536d) and NIM nv-embed-v1 (4096d)
-- embeddings can coexist; retrieval filters by "embeddingModel" so dimensions
-- never meet in one distance computation. (Table is empty — no data rewrite.)
ALTER TABLE "RegulatoryChunk" ALTER COLUMN "embedding" TYPE vector;

-- AlterTable
ALTER TABLE "RegulatoryChunk" ADD COLUMN     "embeddingModel" TEXT NOT NULL DEFAULT 'text-embedding-3-small';
