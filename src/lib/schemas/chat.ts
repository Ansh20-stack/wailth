import { z } from "zod";

export const ChatRequestSchema = z.object({
  conversationId: z.string().cuid().optional(),
  message: z.string().min(1).max(4000),
});

export type ChatRequest = z.infer<typeof ChatRequestSchema>;
