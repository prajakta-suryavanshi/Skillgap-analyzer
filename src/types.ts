import { AnalysisResult } from "./services/geminiService";

export interface User {
  id: number;
  email: string;
  name: string;
  education?: string;
  branch?: string;
  career_interest?: string;
}

export interface AnalysisRecord {
  id: number;
  user_id: number;
  job_role: string;
  resume_text: string;
  analysis_json: AnalysisResult;
  created_at: string;
}

export interface ProgressRecord {
  id: number;
  user_id: number;
  skill_name: string;
  status: 'Learning' | 'Completed';
}
