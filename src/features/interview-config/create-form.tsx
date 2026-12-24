"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { createInterviewSchema, type CreateInterviewInput } from "@/lib/validation/interview";
import { ROLE_SUGGESTIONS, ROLES, DURATIONS } from "./role-suggestions";

type Props = {
  defaultValues?: Partial<CreateInterviewInput>;
  minutesRemaining: number;
};

export function CreateInterviewForm({ defaultValues, minutesRemaining }: Props) {
  const router = useRouter();
  const [skillInput, setSkillInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CreateInterviewInput>({
    resolver: zodResolver(createInterviewSchema),
    defaultValues: {
      role: defaultValues?.role ?? "Frontend",
      experienceLevel: defaultValues?.experienceLevel ?? "fresher",
      interviewType: defaultValues?.interviewType ?? "technical",
      difficulty: defaultValues?.difficulty ?? "medium",
      durationMinutes: defaultValues?.durationMinutes ?? 15,
      questionCount: defaultValues?.questionCount ?? 5,
      skills: defaultValues?.skills ?? [],
    },
  });

  const skills = watch("skills");
  const duration = watch("durationMinutes");
  const questionCount = watch("questionCount");
  const interviewType = watch("interviewType");
  const role = watch("role");

  const maxQuestions = Math.min(10, Math.floor(duration / 2));
  const suggestions = ROLE_SUGGESTIONS[role.toLowerCase()] ?? [];

  function addSkill() {
    const trimmed = skillInput.trim();
    if (trimmed && !skills.includes(trimmed) && skills.length < 10) {
      setValue("skills", [...skills, trimmed], { shouldValidate: true });
      setSkillInput("");
    }
  }

  function removeSkill(skill: string) {
    setValue("skills", skills.filter((s) => s !== skill), { shouldValidate: true });
  }

  function setDuration(d: number) {
    setValue("durationMinutes", d as CreateInterviewInput["durationMinutes"]);
    const max = Math.min(10, Math.floor(d / 2));
    if (questionCount > max) {
      setValue("questionCount", max);
    }
  }

  async function onSubmit(data: CreateInterviewInput) {
    setLoading(true);
    setError(null);
    setGenerating(true);
    try {
      const res = await fetch("/api/interviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.error?.code === "QUOTA_DAILY") {
          setError("Daily interview limit reached. Try again tomorrow.");
        } else if (json.error?.code === "AI_FAILED") {
          setError("Question generation failed. Please retry.");
        } else {
          setError(json.error?.message || "Could not create interview");
        }
        setLoading(false);
        setGenerating(false);
        return;
      }
      router.push(`/interviews/${json.id}/prepare`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
      setLoading(false);
      setGenerating(false);
    }
  }

  if (generating) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="w-full max-w-md rounded-xl border border-border bg-surface p-8 text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <h2 className="text-lg font-semibold text-foreground">Preparing your questions…</h2>
          <p className="mt-2 text-sm text-muted-foreground">Usually under 20 seconds.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl lg:grid lg:grid-cols-[1fr_320px] lg:gap-8">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
        {/* Role */}
        <div>
          <label className="block text-sm font-medium text-foreground">Role</label>
          <select
            {...register("role")}
            className="mt-1 w-full rounded-lg border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          {errors.role && <p className="mt-1 text-sm text-destructive">{errors.role.message}</p>}
        </div>

        {/* Level */}
        <div>
          <label className="block text-sm font-medium text-foreground">Experience level</label>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(["fresher", "junior", "mid", "senior"] as const).map((l) => (
              <label key={l} className="cursor-pointer">
                <input type="radio" value={l} {...register("experienceLevel")} className="peer sr-only" />
                <div className="rounded-lg border border-border px-3 py-2 text-center text-sm text-foreground peer-checked:border-primary peer-checked:bg-primary/10">
                  {l === "fresher" ? "Fresher" : l === "junior" ? "Junior" : l === "mid" ? "Mid" : "Senior"}
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Type */}
        <div>
          <label className="block text-sm font-medium text-foreground">Interview type</label>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {(["technical", "hr", "behavioral", "mixed"] as const).map((t) => (
              <label key={t} className="cursor-pointer">
                <input type="radio" value={t} {...register("interviewType")} className="peer sr-only" />
                <div className="rounded-lg border border-border px-3 py-2 text-center text-sm text-foreground peer-checked:border-primary peer-checked:bg-primary/10">
                  {t === "technical" ? "Technical" : t === "hr" ? "HR" : t === "behavioral" ? "Behavioral" : "Mixed"}
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Difficulty */}
        <div>
          <label className="block text-sm font-medium text-foreground">Difficulty</label>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {(["easy", "medium", "hard"] as const).map((d) => (
              <label key={d} className="cursor-pointer">
                <input type="radio" value={d} {...register("difficulty")} className="peer sr-only" />
                <div className="rounded-lg border border-border px-3 py-2 text-center text-sm text-foreground peer-checked:border-primary peer-checked:bg-primary/10">
                  {d === "easy" ? "Easy" : d === "medium" ? "Medium" : "Hard"}
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Duration */}
        <div>
          <label className="block text-sm font-medium text-foreground">Duration</label>
          <div className="mt-2 grid grid-cols-4 gap-2">
            {DURATIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDuration(d)}
                className={`rounded-lg border px-3 py-2 text-center text-sm ${
                  duration === d
                    ? "border-primary bg-primary/10 text-foreground"
                    : "border-border text-muted-foreground"
                }`}
              >
                {d} min
              </button>
            ))}
          </div>
        </div>

        {/* Question count */}
        <div>
          <label className="block text-sm font-medium text-foreground">
            Questions: {questionCount} (max {maxQuestions})
          </label>
          <input
            type="range"
            min={3}
            max={maxQuestions}
            value={questionCount}
            onChange={(e) => setValue("questionCount", Number(e.target.value))}
            className="mt-2 w-full"
          />
          {errors.questionCount && <p className="mt-1 text-sm text-destructive">{errors.questionCount.message}</p>}
        </div>

        {/* Skills */}
        <div>
          <label className="block text-sm font-medium text-foreground">
            Skills {interviewType === "technical" || interviewType === "mixed" ? "(required)" : "(optional)"}
          </label>
          <div className="mt-1 flex gap-2">
            <input
              value={skillInput}
              onChange={(e) => setSkillInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSkill(); } }}
              className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-foreground focus:border-primary focus:outline-none"
              placeholder="Type a skill and press Enter"
            />
            <button type="button" onClick={addSkill} className="rounded-lg border border-border px-3 py-2 text-sm text-foreground">
              Add
            </button>
          </div>
          {suggestions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => { if (!skills.includes(s) && skills.length < 10) setValue("skills", [...skills, s], { shouldValidate: true }); }}
                  className="rounded-full border border-border px-2 py-0.5 text-xs text-muted-foreground hover:border-primary hover:text-primary"
                >
                  + {s}
                </button>
              ))}
            </div>
          )}
          <div className="mt-2 flex flex-wrap gap-1">
            {skills.map((s) => (
              <span key={s} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-xs text-primary">
                {s}
                <button type="button" onClick={() => removeSkill(s)} className="text-primary">×</button>
              </span>
            ))}
          </div>
          {errors.skills && <p className="mt-1 text-sm text-destructive">{errors.skills.message}</p>}
        </div>

        {error && (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-lg bg-primary px-4 py-2.5 font-medium text-primary-foreground disabled:opacity-50"
        >
          {loading ? "Generating..." : "Generate questions"}
        </button>
      </form>

      {/* Sticky summary */}
      <aside className="mt-6 lg:mt-0 lg:sticky lg:top-6 lg:self-start">
        <div className="rounded-xl border border-border bg-surface p-4">
          <h3 className="text-sm font-semibold text-foreground">Summary</h3>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Role</dt>
              <dd className="text-foreground">{role}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Duration</dt>
              <dd className="text-foreground">{duration} min</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Questions</dt>
              <dd className="text-foreground">{questionCount}</dd>
            </div>
            <div className="flex justify-between border-t border-border pt-2">
              <dt className="text-muted-foreground">Minutes left this month</dt>
              <dd className="text-foreground">{minutesRemaining}</dd>
            </div>
          </dl>
        </div>
      </aside>
    </div>
  );
}