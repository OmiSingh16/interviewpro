import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { io } from "next/cache";

async function DashboardContent() {
  await io();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, onboarded_at")
    .eq("id", user.id)
    .single();

  if (!profile?.onboarded_at) {
    redirect("/onboarding");
  }

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold text-foreground">
        Hi, {profile.full_name || "there"}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Dashboard — Phase 5 mein real data aayega
      </p>

      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-sm text-muted-foreground">Completed</p>
          <p className="mt-1 text-2xl font-bold text-foreground">0</p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-sm text-muted-foreground">Average score</p>
          <p className="mt-1 text-2xl font-bold text-foreground">—</p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="text-sm text-muted-foreground">Voice minutes left</p>
          <p className="mt-1 text-2xl font-bold text-foreground">60</p>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-border bg-surface p-6">
        <p className="text-sm text-muted-foreground">
          Start your first interview — coming in Phase 2
        </p>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <DashboardContent />
    </Suspense>
  );
}