import { Suspense } from "react";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { io } from "next/cache";

async function AppShell({ children }: { children: React.ReactNode }) {
  await io();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, onboarded_at")
    .eq("id", user.id)
    .single();

  return (
    <div className="min-h-screen bg-background">
      <aside className="fixed left-0 top-0 hidden h-screen w-60 flex-col border-r border-border bg-surface p-4 lg:flex">
        <div className="mb-6 text-lg font-bold text-foreground">InterviewPro</div>
        <nav className="flex flex-col gap-1">
          <Link href="/dashboard" className="rounded-lg px-3 py-2 text-sm text-foreground hover:bg-background">
            Dashboard
          </Link>
          <Link href="/interviews/new" className="rounded-lg px-3 py-2 text-sm text-foreground hover:bg-background">
            New interview
          </Link>
          <Link href="/history" className="rounded-lg px-3 py-2 text-sm text-foreground hover:bg-background">
            History
          </Link>
          <Link href="/settings" className="rounded-lg px-3 py-2 text-sm text-foreground hover:bg-background">
            Settings
          </Link>
        </nav>
        <div className="mt-auto text-xs text-muted-foreground">
          {profile?.full_name || user.email}
        </div>
      </aside>

      <main className="p-4 lg:ml-60">{children}</main>
    </div>
  );
}

export default function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}