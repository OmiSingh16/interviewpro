import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { profileSchema } from "@/lib/validation/profile";

export async function PATCH(request: NextRequest) {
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
  const parsed = profileSchema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid profile data",
          fields: parsed.error.flatten().fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  const { completeOnboarding, ...profileData } = parsed.data;

  const updateData: Record<string, unknown> = {
    full_name: profileData.fullName,
    target_role: profileData.targetRole,
    experience_level: profileData.experienceLevel,
    skills: profileData.skills,
    preferred_type: profileData.preferredType,
  };

  if (completeOnboarding) {
    updateData.onboarded_at = new Date().toISOString();
  }

  const { data, error } = await supabase
    .from("profiles")
    .update(updateData)
    .eq("id", user.id)
    .select()
    .single();

  if (error) {
    return NextResponse.json(
      { error: { code: "INTERNAL", message: error.message } },
      { status: 500 },
    );
  }

  return NextResponse.json({ profile: data });
}