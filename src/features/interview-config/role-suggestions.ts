export const ROLE_SUGGESTIONS: Record<string, string[]> = {
  frontend: ["React", "TypeScript", "CSS", "HTML", "Next.js"],
  backend: ["Node.js", "Python", "SQL", "REST", "Docker"],
  "full stack": ["React", "Node.js", "SQL", "TypeScript"],
  java: ["Spring", "JPA", "SQL", "Maven"],
  python: ["Django", "FastAPI", "Pandas", "SQL"],
  "node.js": ["Express", "TypeScript", "MongoDB", "REST"],
  android: ["Kotlin", "Jetpack Compose", "Room", "Retrofit"],
  devops: ["Docker", "Kubernetes", "CI/CD", "AWS"],
  "data analyst": ["SQL", "Excel", "Python", "Tableau"],
};

export const ROLES = [
  "Frontend",
  "Backend",
  "Full Stack",
  "Java",
  "Python",
  "Node.js",
  "Android",
  "DevOps",
  "Data Analyst",
  "Other",
] as const;

export const DURATIONS = [10, 15, 20, 30] as const;