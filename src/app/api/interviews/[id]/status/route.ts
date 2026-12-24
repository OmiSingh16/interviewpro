import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: interviewId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Not signed in" } },
      { status: 401 },
    );
  }

  const { data: interview } = await supabase
    .from("interviews")
    .select("id, status, seconds_used, duration_minutes, question_count")
    .eq("id", interviewId)
    .eq("user_id", user.id)
    .single();

  if (!interview) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Interview not found" } },
      { status: 404 },
    );
  }

  // Current session (active ya created)
  const { data: session } = await supabase
    .from("interview_sessions")
    .select("id, status, current_question_id, max_seconds, started_at")
    .eq("interview_id", interviewId)
    .in("status", ["created", "active", "ending"])
    .order("created_at", { ascending: false })
    .limit(1)
    .single();

  // Current question text (agar session hai)
  let currentQuestion: string | null = null;
  if (session?.current_question_id) {
    const { data: q } = await supabase
      .from("interview_questions")
      .select("text")
      .eq("id", session.current_question_id)
      .single();
    currentQuestion = q?.text ?? null;
  }

  return NextResponse.json({
    status: interview.status,
    secondsUsed: interview.seconds_used,
    durationMinutes: interview.duration_minutes,
    totalQuestions: interview.question_count,
    session: session
      ? {
          id: session.id,
          status: session.status,
          currentQuestionId: session.current_question_id,
          maxSeconds: session.max_seconds,
          startedAt: session.started_at,
        }
      : null,
    currentQuestion,
  });
}