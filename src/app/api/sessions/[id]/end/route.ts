import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { z } from "zod";

const endSchema = z.strictObject({
  intent: z.enum(["pause", "finish"]),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: sessionId } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHENTICATED", message: "Not signed in" } },
      { status: 401 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const parsed = endSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid intent" } },
      { status: 400 },
    );
  }

  const admin = createAdminClient();

  // Session user ka hai?
  const { data: session } = await admin
    .from("interview_sessions")
    .select("id, interview_id, user_id, status")
    .eq("id", sessionId)
    .eq("user_id", user.id)
    .single();

  if (!session) {
    return NextResponse.json(
      { error: { code: "NOT_FOUND", message: "Session not found" } },
      { status: 404 },
    );
  }

  if (session.status === "finalized" || session.status === "failed") {
    return NextResponse.json({ ok: true, status: session.status });
  }

  // Set end_intent + status ending
  const { error } = await admin
    .from("interview_sessions")
    .update({ end_intent: parsed.data.intent, status: "ending" })
    .eq("id", sessionId);

  if (error) {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: error.message } },
      { status: 500 },
    );
  }

  return NextResponse.json({ ok: true }, { status: 202 });
}