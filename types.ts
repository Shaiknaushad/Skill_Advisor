// types.ts

export interface CareerPath {
  title: string;
  description: string;
  salaryRange: string;
  fitScore: number;
  timeline: string;
}

export interface LearningPlanStep {
  step: number;
  title: string;
  description: string;
  type: 'Course' | 'Project' | 'Certification' | 'Reading';
}

export interface JobAnalysis {
  matchingSkills: string[];
  missingSkills: string[];
  overallFit: string;
  suggestions: string;
}

export interface InterviewTurn {
  id: string;
  speaker: 'user' | 'model';
  text: string;
  feedback?: string;
}
