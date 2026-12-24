import { z } from "zod";

export const profileSchema = z.object({
  fullName: z.string().trim().min(1, "Name is required").max(100),
  targetRole: z.string().trim().min(2, "Role must be at least 2 characters").max(60),
  experienceLevel: z.enum(["fresher", "junior", "mid", "senior"]),
  skills: z.array(z.string().trim().min(1).max(40)).max(20),
  preferredType: z.enum(["technical", "hr", "behavioral", "mixed"]),
  completeOnboarding: z.boolean().optional(),
});

export type ProfileInput = z.infer<typeof profileSchema>;