import "server-only";
import { timingSafeEqual } from "crypto";

export function verifyWebhookToken(authHeader: string | null): boolean {
  const expected = process.env.VAPI_WEBHOOK_TOKEN;
  if (!expected || !authHeader) return false;
  const provided = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : authHeader;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}