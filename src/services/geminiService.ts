import { GoogleGenAI, Type } from "@google/genai";

function getAI() {
  const apiKey = process.env.GEMINI_API_KEY || "";
  return new GoogleGenAI({ apiKey });
}

export interface AnalysisResult {
  matchPercentage: number;
  matchingSkills: string[];
  missingSkills: string[];
  weakSkills: string[];
  recommendations: {
    skill: string;
    courseTitle: string;
    platform: string;
    difficulty: string;
    estimatedTime: string;
    link: string;
  }[];
  roadmap: {
    step: number;
    title: string;
    description: string;
  }[];
  resumeScore: number;
  suggestions: string[];
  interviewQuestions: string[];
}

export async function analyzeResume(resumeText: string, jobDescription: string): Promise<AnalysisResult> {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `
      Analyze the following resume text against the job description.
      
      RESUME:
      ${resumeText}
      
      JOB DESCRIPTION:
      ${jobDescription}
      
      Provide a detailed skill gap analysis and recommendations.
    `,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          matchPercentage: { type: Type.NUMBER },
          matchingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
          missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
          weakSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                skill: { type: Type.STRING },
                courseTitle: { type: Type.STRING },
                platform: { type: Type.STRING },
                difficulty: { type: Type.STRING },
                estimatedTime: { type: Type.STRING },
                link: { type: Type.STRING }
              },
              required: ["skill", "courseTitle", "platform", "difficulty", "estimatedTime", "link"]
            }
          },
          roadmap: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                step: { type: Type.NUMBER },
                title: { type: Type.STRING },
                description: { type: Type.STRING }
              },
              required: ["step", "title", "description"]
            }
          },
          resumeScore: { type: Type.NUMBER },
          suggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
          interviewQuestions: { type: Type.ARRAY, items: { type: Type.STRING } }
        },
        required: ["matchPercentage", "matchingSkills", "missingSkills", "weakSkills", "recommendations", "roadmap", "resumeScore", "suggestions", "interviewQuestions"]
      }
    }
  });

  return JSON.parse(response.text || "{}");
}

export async function parseResumeFromImage(base64Image: string): Promise<string> {
  const ai = getAI();
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: "image/jpeg",
            data: base64Image
          }
        },
        { text: "Extract all text from this resume image. Maintain the structure as much as possible." }
      ]
    }
  });
  return response.text || "";
}
