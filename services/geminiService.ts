import { GoogleGenAI, Type, Chat } from "@google/genai";
import { CareerPath, LearningPlanStep, JobAnalysis } from './types';

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY! });

/**
 * Extracts a list of professional skills from a resume text.
 * @param resumeText The text content of a resume.
 * @returns A promise that resolves to an array of skill strings.
 */
export async function extractSkillsFromResume(resumeText: string): Promise<string[]> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Analyze the following resume text and extract a list of professional skills. Focus on technical skills, software, and methodologies. \n\nResume:\n${resumeText}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            skills: {
              type: Type.ARRAY,
              items: {
                type: Type.STRING,
                description: "A professional skill extracted from the resume.",
              },
            },
          },
          required: ["skills"],
        },
      },
    });

    const json = JSON.parse(response.text);
    return json.skills || [];
  } catch (error) {
    console.error("Error extracting skills from resume:", error);
    throw new Error("Failed to extract skills. The AI model might be unavailable or the response was invalid.");
  }
}

/**
 * Extracts skills from a LinkedIn or GitHub profile URL.
 * @param profileUrl The URL of the user's profile.
 * @param platform 'LinkedIn' or 'GitHub'.
 * @returns A promise that resolves to an array of skill strings.
 */
export async function extractSkillsFromProfileUrl(profileUrl: string, platform: 'LinkedIn' | 'GitHub'): Promise<string[]> {
    try {
        const prompt = `Based on a typical ${platform} profile for a user with the URL ${profileUrl}, infer and list a set of likely professional skills. For GitHub, focus on programming languages, frameworks, and technologies found in repositories. For LinkedIn, focus on skills listed in job titles, descriptions, and endorsements.`;
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: prompt,
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        skills: {
                            type: Type.ARRAY,
                            items: {
                                type: Type.STRING,
                                description: `A professional skill inferred from the ${platform} profile.`,
                            },
                        },
                    },
                    required: ["skills"],
                },
            },
        });
        const json = JSON.parse(response.text);
        return json.skills || [];
    } catch (error) {
        console.error(`Error extracting skills from ${platform} URL:`, error);
        throw new Error(`Failed to extract skills from ${platform} profile.`);
    }
}


/**
 * Recommends career paths based on a list of skills.
 * @param skills An array of user's skills.
 * @returns A promise that resolves to an array of CareerPath objects.
 */
export async function getCareerPaths(skills: string[]): Promise<CareerPath[]> {
  if (skills.length === 0) return [];
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Based on the following skills, recommend 3 suitable career paths. For each, provide a title, a brief description, a typical salary range, a fit score (out of 100), and an estimated timeline to get job-ready.\n\nSkills: ${skills.join(', ')}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              salaryRange: { type: Type.STRING },
              fitScore: { type: Type.INTEGER },
              timeline: { type: Type.STRING },
            },
            required: ["title", "description", "salaryRange", "fitScore", "timeline"],
          },
        },
      },
    });
    return JSON.parse(response.text);
  } catch (error) {
    console.error("Error getting career paths:", error);
    throw new Error("Failed to generate career paths.");
  }
}

/**
 * Creates a personalized learning plan for a target career and existing skills.
 * @param targetCareer The career the user wants to achieve.
 * @param skills The user's current skills.
 * @returns A promise that resolves to an array of LearningPlanStep objects.
 */
export async function getLearningPlan(targetCareer: string, skills: string[]): Promise<LearningPlanStep[]> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Create a step-by-step learning plan to become a ${targetCareer}, considering my existing skills: ${skills.join(', ')}. The plan should include a mix of courses, hands-on projects, and recommended certifications.`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              step: { type: Type.INTEGER },
              title: { type: Type.STRING },
              description: { type: Type.STRING },
              type: { type: Type.STRING, enum: ['Course', 'Project', 'Certification', 'Reading'] },
            },
            required: ["step", "title", "description", "type"],
          },
        },
      },
    });
    return JSON.parse(response.text);
  } catch (error) {
    console.error("Error getting learning plan:", error);
    throw new Error("Failed to generate learning plan.");
  }
}

/**
 * Analyzes a job description against a user's skills.
 * @param jobDescription The text of the job description.
 * @param skills The user's current skills.
 * @returns A promise that resolves to a JobAnalysis object.
 */
export async function analyzeJobDescription(jobDescription: string, skills: string[]): Promise<JobAnalysis> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Analyze the following job description against my list of skills. Identify which of my skills match the job requirements and which skills are missing. Provide an overall fit assessment and suggestions for improvement.\n\nMy Skills: ${skills.join(', ')}\n\nJob Description:\n${jobDescription}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matchingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
            overallFit: { type: Type.STRING },
            suggestions: { type: Type.STRING },
          },
          required: ["matchingSkills", "missingSkills", "overallFit", "suggestions"],
        },
      },
    });
    return JSON.parse(response.text);
  } catch (error) {
    console.error("Error analyzing job description:", error);
    throw new Error("Failed to analyze job description.");
  }
}


/**
 * Creates a new chat session for a mock interview.
 * @param jobTitle The job title for the interview.
 * @returns A Chat session object.
 */
export function createInterviewChat(jobTitle: string): Chat {
    const chat = ai.chats.create({
        model: 'gemini-2.5-flash',
        config: {
            systemInstruction: `You are an expert interviewer conducting a mock interview for a '${jobTitle}' position. Start by asking the first question. After the user responds, provide brief, constructive feedback on their answer and then ask the next relevant question. Keep the conversation flowing like a real interview.`,
        },
    });
    return chat;
}
