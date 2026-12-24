
import { z } from "zod";

const callIdSchema = z.object({
  id: z.string(),
});

export const webhookPayloadSchema = z.object({
  message: z.object({
    type: z.string(),
  }).passthrough(),
});

export type WebhookToolCall = {
  id: string;
  type?: string;
  function?: {
    name?: string;
    arguments?: string;
  };
};

export type WebhookMessage = {
  type: string;
  call?: { id: string };
  toolCallList?: WebhookToolCall[];
  toolCalls?: WebhookToolCall[];
  status?: string;
  endedReason?: string;
  durationSeconds?: number;
  transcript?: string;
  artifact?: {
    messages: unknown[];
  };
};