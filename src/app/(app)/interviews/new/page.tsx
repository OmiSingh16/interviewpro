import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { CreateInterviewForm } from "@/features/interview-config/create-form";
import { io } from "next/cache";

async function NewInterviewContent() {
  await io();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("target_role, experience_level, preferred_type, skills")
    .eq("id", user.id)
    .single();

  if (!profile) redirect("/onboarding");

  // Minutes remaining this month
  const { data: usage } = await supabase
    .from("usage_events")
    .select("amount")
    .eq("user_id", user.id)
    .eq("kind", "voice_seconds")
    .gte("created_at", new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString());

  const usedSeconds = (usage ?? []).reduce((sum, u) => sum + (u.amount ?? 0), 0);
  const minutesRemaining = Math.max(0, 60 - Math.floor(usedSeconds / 60));

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold text-foreground">New interview</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Configure your practice session
      </p>
      <div className="mt-6">
        <CreateInterviewForm
          defaultValues={{
            role: profile.target_role ?? "Frontend",
            experienceLevel: profile.experience_level ?? "fresher",
            interviewType: profile.preferred_type ?? "technical",
            skills: profile.skills ?? [],
          }}
          minutesRemaining={minutesRemaining}
        />
      </div>
    </div>
  );
}

export default function NewInterviewPage() {
  return (
    <div className="mx-auto max-w-5xl">
      <NewInterviewContent />
    </div>
  );
}