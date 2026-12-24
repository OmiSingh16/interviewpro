import { NextRequest, NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { startSessionSchema } from "@/lib/validation/session";
import { buildVariables } from "@/server/vapi/assistant";

const MONTHLY_SECONDS = Number(process.env.QUOTA_MONTHLY_SECONDS ?? 3600);

export async function POST(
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

  const body = await request.json().catch(() => ({}));
  const parsed = startSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid body", fields: parsed.error.flatten().fieldErrors } },
      { status: 400 },
    );
  }

  const admin = createAdminClient();

  // Profile check
  const { data: profile } = await admin
    .from("profiles")
    .select("full_name, voice_consent_at")
    .eq("id", user.id)
    .single();

  if (!profile?.voice_consent_at && !parsed.data.consent) {
    return NextResponse.json(
      { error: { code: "CONSENT_REQUIRED", message: "Voice consent required" } },
      { status: 403 },
    );
  }

  // Call start_session SQL function
  let sessionRow: {
    session_id: string;
    question_id: string;
    question_text: string;
    max_seconds: number;
    is_resume: boolean;
  } | null = null;

  try {
    const { data, error } = await admin.rpc("start_session", {
      p_user: user.id,
      p_interview: interviewId,
      p_monthly_seconds: MONTHLY_SECONDS,
    });
    if (error) throw error;
    const rows = Array.isArray(data) ? data : [data];
    sessionRow = rows[0];
  } catch (err: unknown) {
    const msg = (err as { message?: string })?.message || String(err);
    if (msg.includes("NOT_FOUND")) {
      return NextResponse.json({ error: { code: "NOT_FOUND", message: "Interview not found" } }, { status: 404 });
    }
    if (msg.includes("INVALID_STATE")) {
      return NextResponse.json({ error: { code: "INVALID_STATE", message: "Interview is not ready" } }, { status: 409 });
    }
    if (msg.includes("SESSION_ACTIVE")) {
      return NextResponse.json({ error: { code: "SESSION_ACTIVE", message: "A session is already active" } }, { status: 409 });
    }
    if (msg.includes("QUOTA_MINUTES")) {
      return NextResponse.json({ error: { code: "QUOTA_MINUTES", message: "Monthly voice minutes exhausted" } }, { status: 429 });
    }
    if (msg.includes("TIME_EXHAUSTED")) {
      return NextResponse.json({ error: { code: "TIME_EXHAUSTED", message: "Interview time exhausted" } }, { status: 409 });
    }
    if (msg.includes("NOTHING_TO_ASK")) {
      return NextResponse.json({ error: { code: "NOTHING_TO_ASK", message: "No questions left" } }, { status: 409 });
    }
    console.error("start_session error:", err);
    return NextResponse.json({ error: { code: "INTERNAL", message: "Could not start session" } }, { status: 500 });
  }

  if (!sessionRow) {
    return NextResponse.json({ error: { code: "INTERNAL", message: "No session returned" } }, { status: 500 });
  }

  // Fetch interview config for variables
  const { data: interview } = await admin
    .from("interviews")
    .select("role, experience_level, interview_type, difficulty, duration_minutes, question_count, skills")
    .eq("id", interviewId)
    .single();

  if (!interview) {
    return NextResponse.json({ error: { code: "NOT_FOUND", message: "Interview not found" } }, { status: 404 });
  }

  const variables = buildVariables({
    candidateName: profile?.full_name || "Candidate",
    role: interview.role,
    experienceLevel: interview.experience_level,
    interviewType: interview.interview_type,
    difficulty: interview.difficulty,
    durationMinutes: interview.duration_minutes,
    questionCount: interview.question_count,
    skills: interview.skills ?? [],
    firstQuestion: sessionRow.question_text,
    isResume: sessionRow.is_resume,
    sessionId: sessionRow.session_id,
  });

  // Short-lived public JWT
  const publicToken = jwt.sign(
    {
      orgId: process.env.VAPI_ORG_ID!,
      token: {
        tag: "public",
        restrictions: {
          allowedOrigins: [process.env.VAPI_ALLOWED_ORIGIN!],
          allowedAssistantIds: [process.env.VAPI_ASSISTANT_ID!],
          allowTransientAssistant: false,
        },
      },
    },
    process.env.VAPI_PRIVATE_KEY!,
    { algorithm: "HS256", expiresIn: "5m" },
  );

  return NextResponse.json({
    sessionId: sessionRow.session_id,
    token: publicToken,
    assistantId: process.env.VAPI_ASSISTANT_ID!,
    variables,
    maxSeconds: sessionRow.max_seconds,
    isResume: sessionRow.is_resume,
  });
}