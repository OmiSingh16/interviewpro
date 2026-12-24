import { createClient } from "@/lib/supabase/server";
import { redirect, notFound } from "next/navigation";
import { Suspense } from "react";
import { io } from "next/cache";
import { LiveClient } from "@/features/live-interview/live-client";

async function LiveContent({ params }: { params: Promise<{ id: string }> }) {
  await io();
  const { id } = await params;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: interview } = await supabase
    .from("interviews")
    .select("id, role, difficulty, duration_minutes, question_count, status")
    .eq("id", id)
    .eq("user_id", user.id)
    .single();

  if (!interview) notFound();

  // Only ready, paused, or in_progress interviews can show live
  if (!["ready", "paused", "in_progress"].includes(interview.status)) {
    redirect(`/interviews/${id}`);
  }

  return (
    <LiveClient
      interview={{
        id: interview.id,
        role: interview.role,
        difficulty: interview.difficulty,
        durationMinutes: interview.duration_minutes,
        questionCount: interview.question_count,
      }}
      session={null}
      existingSessionId={null}
    />
  );
}

export default function LivePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<div className="p-8">Loading...</div>}>
      <LiveContent params={params} />
    </Suspense>
  );
}