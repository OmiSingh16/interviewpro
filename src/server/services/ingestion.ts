import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

type TranscriptTurn = {
  role: "interviewer" | "candidate";
  text: string;
  secondsFromStart: number;
  questionId: string | null;
};

type RawMessage = {
  role?: string;
  message?: string;
  secondsFromStart?: number;
  toolCalls?: Array<{ id?: string; function?: { name?: string; arguments?: string } }>;
  toolCallId?: string;
  result?: string;
};

function normalizeRole(role: string | undefined): "interviewer" | "candidate" | null {
  if (role === "bot" || role === "assistant") return "interviewer";
  if (role === "user") return "candidate";
  return null;
}

export async function ingestSession(params: {
  vapiCallId: string;
  transcript: string | undefined;
  messages: RawMessage[];
  durationSeconds: number | undefined;
  endedReason: string | undefined;
}) {
  const admin = createAdminClient();

  const { data: session } = await admin
    .from("interview_sessions")
    .select("id, interview_id, user_id, status, current_question_id")
    .eq("vapi_call_id", params.vapiCallId)
    .single();

  if (!session) {
    console.warn("Webhook for unknown call:", params.vapiCallId);
    return { status: "unknown_call" };
  }

  if (session.status === "finalized" || session.status === "failed") {
    return { status: session.status };
  }

  // Walk turns: tool results switch current question
  const turns: TranscriptTurn[] = [];
  let currentQuestionId: string | null = session.current_question_id;

  for (const msg of params.messages) {
    if (msg.role === "system") continue;

    if (msg.role === "tool_calls" && Array.isArray(msg.toolCalls)) {
      // tool call — question switch
      for (const tc of msg.toolCalls) {
        if (tc.function?.name === "next_step") {
          try {
            const args = JSON.parse(tc.function.arguments || "{}");
            if (args.outcome === "answered" || args.outcome === "skipped") {
              // question switch happens on next tool_call_result
            }
          } catch {
            // ignore
          }
        }
      }
      continue;
    }

    if (msg.role === "tool_call_result") {
      // Result contains the next question id
      try {
        const result = JSON.parse(msg.result || "{}");
        if (result.question_id) {
          currentQuestionId = result.question_id;
        }
      } catch {
        // ignore
      }
      continue;
    }

    const role = normalizeRole(msg.role);
    if (role && msg.message) {
      turns.push({
        role,
        text: msg.message,
        secondsFromStart: msg.secondsFromStart ?? 0,
        questionId: currentQuestionId,
      });
    }
  }

  // Join candidate turns per question
  const answersByQuestion: Record<string, string> = {};
  for (const turn of turns) {
    if (turn.role === "candidate" && turn.questionId) {
      answersByQuestion[turn.questionId] =
        (answersByQuestion[turn.questionId] || "") + " " + turn.text;
    }
  }
  const answers = Object.entries(answersByQuestion).map(([questionId, text]) => ({
    question_id: questionId,
    answer_text: text.trim(),
  }));

  const seconds = params.durationSeconds ?? 0;

  // Call finalize_session
  try {
    const { data, error } = await admin.rpc("finalize_session", {
      p_session: session.id,
      p_transcript: turns,
      p_seconds: seconds,
      p_reason: params.endedReason ?? "unknown",
      p_answers: answers,
    });
    if (error) throw error;
    return { status: data };
  } catch (err) {
    console.error("finalize_session error:", err);
    return { status: "error" };
  }
}