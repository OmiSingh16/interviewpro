import { z } from "zod";

export const generatedQuestionSchema = z.object({
  category: z.enum(["technical", "conceptual", "scenario", "behavioral", "hr"]),
  skill: z.string().min(1).max(40),
  text: z.string().min(10).max(600),
  expected_points: z.array(z.string().min(1)).min(3).max(6),
  follow_up_hints: z.array(z.string().min(1)).max(3), // 2 → 3 (model zyada de raha hai)
});

export const generatedQuestionsSchema = z.object({
  questions: z.array(generatedQuestionSchema),
});

export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;
export type GeneratedQuestions = z.infer<typeof generatedQuestionsSchema>;

export const questionsJsonSchema = {
  type: "object",
  additionalProperties: false,
  required: ["questions"],
  properties: {
    questions: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["category", "skill", "text", "expected_points", "follow_up_hints"],
        properties: {
          category: {
            type: "string",
            enum: ["technical", "conceptual", "scenario", "behavioral", "hr"],
          },
          skill: { type: "string" },
          text: { type: "string" },
          expected_points: {
            type: "array",
            items: { type: "string" },
            minItems: 3,
            maxItems: 6,
          },
          follow_up_hints: {
            type: "array",
            items: { type: "string" },
            maxItems: 2,
          },
        },
      },
    },
  },
} as const;