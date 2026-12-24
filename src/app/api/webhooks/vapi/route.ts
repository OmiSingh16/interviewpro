import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookToken } from "@/server/vapi/webhook-auth";
import { webhookPayloadSchema ,type WebhookMessage } from "@/server/vapi/events";
import { createAdminClient } from "@/lib/supabase/admin";
import { ingestSession } from "@/server/services/ingestion";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  // 1. Auth
  if (!verifyWebhookToken(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // 2. Parse
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid json" }, { status: 400 });
  }

  const parsed = webhookPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid payload" }, { status: 400 });
  }

  const message = parsed.data.message as WebhookMessage;
  const callId = message.call?.id;
  if (!callId) {
    return NextResponse.json({ ok: true });
  }

  const admin = createAdminClient();

  // 3. Dispatch by type
  if (message.type === "status-update") {
    const { data: session } = await admin
      .from("interview_sessions")
      .select("id, status, interview_id")
      .eq("vapi_call_id", callId)
      .single();

    if (session) {
      if (message.status === "in-progress" && session.status === "created") {
        await admin
          .from("interview_sessions")
          .update({ status: "active", started_at: new Date().toISOString() })
          .eq("id", session.id);
        await admin
          .from("interviews")
          .update({ status: "in_progress" })
          .eq("id", session.interview_id);
      }
      // ended — wait for end-of-call-report
    }
    return NextResponse.json({ ok: true });
  }

  if (message.type === "tool-calls") {
    const toolCalls = message.toolCallList ?? message.toolCalls ?? [];
    const { data: session } = await admin
      .from("interview_sessions")
      .select("id, interview_id, user_id, current_question_id, last_tool_call_id, last_tool_result")
      .eq("vapi_call_id", callId)
      .single();

    if (!session) {
      return NextResponse.json({ ok: true });
    }

    const results = [];
    for (const tc of toolCalls) {
      if (tc.function?.name !== "next_step") continue;

      const rawArgs = tc.function.arguments;
      let args: { outcome?: string; followUpText?: string };
      try {
        args = typeof rawArgs === "string" ? JSON.parse(rawArgs) : (rawArgs as unknown as typeof args);
      } catch {
        args = {};
      }

      const outcome = args.outcome ?? "answered";
      const followUp = args.followUpText ?? "";

      // Call advance_question
      try {
        const { data, error } = await admin.rpc("advance_question", {
          p_session: session.id,
          p_tool_call_id: tc.id,
          p_outcome: outcome,
          p_follow_up: followUp,
          p_elapsed_seconds: 0,
        });
        if (error) throw error;

        const result = typeof data === "string" ? data : JSON.stringify(data);
        results.push({
          name: "next_step",
          toolCallId: tc.id,
          result,
        });
      } catch (err) {
        console.error("advance_question error:", err);
        results.push({
          name: "next_step",
          toolCallId: tc.id,
          result: JSON.stringify({ action: "wrap_up" }),
        });
      }
    }

    return NextResponse.json({ results });
  }

  if (message.type === "end-of-call-report") {
    const messages = (message.artifact?.messages ?? []) as Array<Record<string, unknown>>;
    await ingestSession({
      vapiCallId: callId,
      transcript: message.transcript,
      messages: messages as never,
      durationSeconds: message.durationSeconds,
      endedReason: message.endedReason,
    });
    return NextResponse.json({ ok: true });
  }

  // Unknown type — 200
  return NextResponse.json({ ok: true });
}