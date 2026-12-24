import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { Suspense } from "react";
import { io } from "next/cache";
import { PrepareClient } from "@/features/live-interview/prepare-client";

export const instant = false;

async function PrepareContent({ params }: { params: Promise<{ id: string }> }) {
  await io();
  const { id } = await params;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: interview } = await supabase
    .from("interviews")
    .select("id, role, experience_level, interview_type, difficulty, duration_minutes, question_count, status")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!interview) notFound();

  if (interview.status !== "ready" && interview.status !== "paused") {
    redirect(`/interviews/${id}`);
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("voice_consent_at")
    .eq("id", user.id)
    .single();

  return (
    <PrepareClient
      interview={{
        id: interview.id,
        role: interview.role,
        experienceLevel: interview.experience_level,
        interviewType: interview.interview_type,
        difficulty: interview.difficulty,
        durationMinutes: interview.duration_minutes,
        questionCount: interview.question_count,
      }}
      hasConsent={Boolean(profile?.voice_consent_at)}
    />
  );
}

export default function PreparePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="p-8">Loading...</div>}>
      <PrepareContent params={params} />
    </Suspense>
  );
}