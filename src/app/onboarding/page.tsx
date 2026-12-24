"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { profileSchema, type ProfileInput } from "@/lib/validation/profile";

const ROLE_SUGGESTIONS: Record<string, string[]> = {
  "frontend": ["React", "TypeScript", "CSS", "HTML", "Next.js"],
  "backend": ["Node.js", "Python", "SQL", "REST", "Docker"],
  "full stack": ["React", "Node.js", "SQL", "TypeScript"],
  "java": ["Spring", "JPA", "SQL", "Maven"],
  "python": ["Django", "FastAPI", "Pandas", "SQL"],
  "node.js": ["Express", "TypeScript", "MongoDB", "REST"],
  "android": ["Kotlin", "Jetpack Compose", "Room", "Retrofit"],
  "devops": ["Docker", "Kubernetes", "CI/CD", "AWS"],
  "data analyst": ["SQL", "Excel", "Python", "Tableau"],
};

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [skillInput, setSkillInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<ProfileInput>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: "",
      targetRole: "",
      experienceLevel: "fresher",
      skills: [],
      preferredType: "technical",
    },
  });

  const skills = watch("skills");
  const targetRole = watch("targetRole");

  function addSkill() {
    const trimmed = skillInput.trim();
    if (trimmed && !skills.includes(trimmed) && skills.length < 20) {
      setValue("skills", [...skills, trimmed], { shouldValidate: true });
      setSkillInput("");
    }
  }

  function removeSkill(skill: string) {
    setValue("skills", skills.filter((s) => s !== skill), { shouldValidate: true });
  }

  async function onSubmit(data: ProfileInput) {
    setLoading(true);
    setError(null);
    const res = await fetch("/api/profile", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, completeOnboarding: true }),
    });
    if (!res.ok) {
      const json = await res.json();
      setError(json.error?.message || "Failed to save profile");
      setLoading(false);
      return;
    }
    router.push("/dashboard");
  }

  const suggestions = ROLE_SUGGESTIONS[targetRole.toLowerCase()] ?? [];

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-[500px] rounded-xl border border-border bg-surface p-8">
        <div className="mb-6 flex items-center gap-2">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-2 flex-1 rounded-full ${
                s <= step ? "bg-primary" : "bg-border"
              }`}
            />
          ))}
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          {step === 1 && (
            <>
              <h1 className="text-2xl font-bold text-foreground">Welcome to InterviewPro</h1>
              <p className="text-sm text-muted-foreground">Let's get to know you</p>

              <div>
                <label className="block text-sm font-medium text-foreground">Full name</label>
                <input
                  {...register("fullName")}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  placeholder="Priya Sharma"
                />
                {errors.fullName && (
                  <p className="mt-1 text-sm text-destructive">{errors.fullName.message}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">Target role</label>
                <input
                  {...register("targetRole")}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                  placeholder="Frontend Developer"
                />
                {errors.targetRole && (
                  <p className="mt-1 text-sm text-destructive">{errors.targetRole.message}</p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setStep(2)}
                className="w-full rounded-lg bg-primary px-4 py-2.5 font-medium text-primary-foreground"
              >
                Continue
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <h1 className="text-2xl font-bold text-foreground">Your experience</h1>
              <p className="text-sm text-muted-foreground">This helps us tailor questions</p>

              <div>
                <label className="block text-sm font-medium text-foreground">Experience level</label>
                <select
                  {...register("experienceLevel")}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="fresher">Fresher</option>
                  <option value="junior">Junior (≤2 years)</option>
                  <option value="mid">Mid-level (2-5 years)</option>
                  <option value="senior">Senior (5+ years)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-foreground">Skills</label>
                <div className="mt-1 flex gap-2">
                  <input
                    value={skillInput}
                    onChange={(e) => setSkillInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addSkill();
                      }
                    }}
                    className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                    placeholder="Type a skill and press Enter"
                  />
                  <button
                    type="button"
                    onClick={addSkill}
                    className="rounded-lg border border-border px-3 py-2 text-sm text-foreground"
                  >
                    Add
                  </button>
                </div>

                {suggestions.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          if (!skills.includes(s) && skills.length < 20) {
                            setValue("skills", [...skills, s], { shouldValidate: true });
                          }
                        }}
                        className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground hover:border-primary hover:text-primary"
                      >
                        + {s}
                      </button>
                    ))}
                  </div>
                )}

                <div className="mt-2 flex flex-wrap gap-1">
                  {skills.map((s) => (
                    <span
                      key={s}
                      className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary"
                    >
                      {s}
                      <button type="button" onClick={() => removeSkill(s)} className="text-primary">
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="flex-1 rounded-lg border border-border px-4 py-2.5 font-medium text-foreground"
                >
                  Back
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="flex-1 rounded-lg bg-primary px-4 py-2.5 font-medium text-primary-foreground"
                >
                  Continue
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h1 className="text-2xl font-bold text-foreground">Almost there</h1>
              <p className="text-sm text-muted-foreground">Choose your preferred interview type</p>

              <div>
                <label className="block text-sm font-medium text-foreground">Interview type</label>
                <select
                  {...register("preferredType")}
                  className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="technical">Technical</option>
                  <option value="hr">HR</option>
                  <option value="behavioral">Behavioral</option>
                  <option value="mixed">Mixed</option>
                </select>
              </div>

              {error && (
                <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="flex-1 rounded-lg border border-border px-4 py-2.5 font-medium text-foreground"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 rounded-lg bg-primary px-4 py-2.5 font-medium text-primary-foreground disabled:opacity-50"
                >
                  {loading ? "Saving..." : "Finish"}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}