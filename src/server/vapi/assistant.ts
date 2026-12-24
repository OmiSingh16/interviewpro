import "server-only";

export type AssistantVariables = {
  candidate_name: string;
  role: string;
  experience_level: string;
  interview_type: string;
  difficulty: string;
  duration_minutes: string;
  question_count: string;
  skills: string;
  first_question: string;
  is_resume: boolean;
  session_id: string;
};

export function buildVariables(params: {
  candidateName: string;
  role: string;
  experienceLevel: string;
  interviewType: string;
  difficulty: string;
  durationMinutes: number;
  questionCount: number;
  skills: string[];
  firstQuestion: string;
  isResume: boolean;
  sessionId: string;
}): AssistantVariables {
  return {
    candidate_name: params.candidateName || "Candidate",
    role: params.role,
    experience_level: params.experienceLevel,
    interview_type: params.interviewType,
    difficulty: params.difficulty,
    duration_minutes: String(params.durationMinutes),
    question_count: String(params.questionCount),
    skills: params.skills.join(", "),
    first_question: params.firstQuestion,
    is_resume: params.isResume,
    session_id: params.sessionId,
  };
}

export const ASSISTANT_FIRST_MESSAGE_TEMPLATE = `{% if is_resume %}Welcome back. Let's continue. {% else %}Hello {{ candidate_name }}, this is your {{ interview_type }} interview for the {{ role }} role. {% endif %}{{ first_question }}`;