import { z } from "zod";

export const createInterviewSchema = z
  .strictObject({
    role: z.string().trim().min(2, "Role must be at least 2 characters").max(60),
    experienceLevel: z.enum(["fresher", "junior", "mid", "senior"]),
    interviewType: z.enum(["technical", "hr", "behavioral", "mixed"]),
    difficulty: z.enum(["easy", "medium", "hard"]),
    durationMinutes: z.union([
      z.literal(10),
      z.literal(15),
      z.literal(20),
      z.literal(30),
    ]),
    questionCount: z.number().int().min(3).max(10),
    skills: z.array(z.string().trim().min(1).max(40)).max(10),
    retakeOf: z.string().uuid().optional(),
  })
  .refine(
    (v) => v.questionCount <= Math.floor(v.durationMinutes / 2),
    { path: ["questionCount"], message: "Too many questions for this duration" },
  )
  .refine(
    (v) =>
      !["technical", "mixed"].includes(v.interviewType) || v.skills.length > 0,
    { path: ["skills"], message: "Add at least one skill for technical/mixed" },
  );

export type CreateInterviewInput = z.infer<typeof createInterviewSchema>;