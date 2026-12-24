import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createInterviewSchema } from "@/lib/validation/interview";
import { generateQuestions, isRepeatQuestion } from "@/server/services/questions";

export const maxDuration = 60;

const DAILY_LIMIT = Number(process.env.QUOTA_DAILY_INTERVIEWS ?? 3);

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Not signed in" } },
      { status: 401 },
    );
  }

  const body = await request.json();
  const parsed = createInterviewSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid interview configuration",
          fields: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  const data = parsed.data;
  const admin = createAdminClient();

  // Check onboarding
  const { data: profile } = await admin
    .from("profiles")
    .select("onboarded_at")
    .eq("id", user.id)
    .single();

  if (!profile?.onboarded_at) {
    return NextResponse.json(
      { error: { code: "ONBOARDING_REQUIRED", message: "Complete onboarding first" } },
      { status: 403 },
    );
  }

  // Create interview via SQL function (atomic quota check)
  let interviewId: string;
  try {
    const { data: createdId, error } = await admin.rpc("create_interview", {
      p_user: user.id,
      p_role: data.role,
      p_level: data.experienceLevel,
      p_type: data.interviewType,
      p_difficulty: data.difficulty,
      p_duration: data.durationMinutes,
      p_count: data.questionCount,
      p_skills: data.skills,
      p_retake_of: data.retakeOf ?? null,
      p_daily_limit: DAILY_LIMIT,
    });
    if (error) throw error;
    interviewId = createdId as string;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("QUOTA_DAILY")) {
      return NextResponse.json(
        { error: { code: "QUOTA_DAILY", message: "Daily interview limit reached" } },
        { status: 429 },
      );
    }
    if (msg.includes("NOT_FOUND")) {
      return NextResponse.json(
        { error: { code: "NOT_FOUND", message: "Retake source not found" } },
        { status: 404 },
      );
    }
    console.error("create_interview error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Could not create interview" } },
      { status: 500 },
    );
  }

  // Retake: questions already copied — skip generation
  if (data.retakeOf) {
    return NextResponse.json({ id: interviewId, status: "ready" }, { status: 201 });
  }

  // Generate questions
  try {
    let questions = await generateQuestions({
      userId: user.id,
      role: data.role,
      experienceLevel: data.experienceLevel,
      interviewType: data.interviewType,
      difficulty: data.difficulty,
      durationMinutes: data.durationMinutes,
      questionCount: data.questionCount,
      skills: data.skills,
    });

    // Dedupe against previous questions
    // Local dedupe first
const seen = new Set<string>();
const locallyUnique = questions.filter((q) => {
  if (seen.has(q.text)) return false;
  seen.add(q.text);
  return true;
});

// Then RPC check only for unique ones
const filtered: typeof questions = [];
for (const q of locallyUnique) {
  const repeat = await isRepeatQuestion(user.id, data.role, q.text);
  if (!repeat) {
    filtered.push(q);
  }
}

    if (filtered.length < data.questionCount) {
      // One more attempt
      const more = await generateQuestions({
        userId: user.id,
        role: data.role,
        experienceLevel: data.experienceLevel,
        interviewType: data.interviewType,
        difficulty: data.difficulty,
        durationMinutes: data.durationMinutes,
        questionCount: data.questionCount - filtered.length,
        skills: data.skills,
      });
      for (const q of more) {
        if (filtered.length >= data.questionCount) break;
        const repeat = await isRepeatQuestion(user.id, data.role, q.text);
        if (!repeat && !filtered.some((f) => f.text === q.text)) {
          filtered.push(q);
        }
      }
    }

    if (filtered.length < data.questionCount) {
      await admin
        .from("interviews")
        .update({ status: "generation_failed", failure_code: "TOO_FEW_QUESTIONS" })
        .eq("id", interviewId);
      return NextResponse.json(
        { error: { code: "AI_FAILED", message: "Could not generate enough unique questions" } },
        { status: 502 },
      );
    }

    // Insert questions
    const rows = filtered.slice(0, data.questionCount).map((q, i) => ({
      interview_id: interviewId,
      user_id: user.id,
      position: i + 1,
      category: q.category,
      skill: q.skill,
      text: q.text,
      expected_points: q.expected_points,
      follow_up_hints: q.follow_up_hints,
    }));

    const { error: insertError } = await admin.from("interview_questions").insert(rows);
    if (insertError) throw insertError;

    await admin.from("interviews").update({ status: "ready" }).eq("id", interviewId);

    return NextResponse.json({ id: interviewId, status: "ready" }, { status: 201 });
  } catch (err) {
    console.error("Question generation failed:", err);
    await admin
      .from("interviews")
      .update({ status: "generation_failed", failure_code: "AI_ERROR" })
      .eq("id", interviewId);
    return NextResponse.json(
      { error: { code: "AI_FAILED", message: "Question generation failed" } },
      { status: 502 },
    );
  }
}