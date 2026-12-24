import "server-only";

const apiKey = process.env.GROQ_API_KEY;
if (!apiKey) {
  throw new Error("GROQ_API_KEY environment variable is missing");
}

export const GROQ_BASE_URL = "https://api.groq.com/openai/v1";

export const MODELS = {
  questions: process.env.OPENAI_MODEL_QUESTIONS || "openai/gpt-oss-20b",
  evaluation: process.env.OPENAI_MODEL_EVALUATION || "openai/gpt-oss-20b",
} as const;