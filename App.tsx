import React, { useState, useRef } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import {
  extractSkillsFromResume,
  getCareerPaths,
  getLearningPlan,
  analyzeJobDescription,
  extractSkillsFromProfileUrl,
  createInterviewChat
} from './services/geminiService';
import { CareerPath, LearningPlanStep, JobAnalysis, InterviewTurn } from './types';
import type { Chat } from '@google/genai';

// Set workerSrc for pdfjs
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@4.4.168/build/pdf.worker.min.mjs`;

type Tab = 'profile' | 'career' | 'learning' | 'analyzer' | 'interview';
type ProfileImportSource = 'LinkedIn' | 'GitHub' | '';

function App() {
  const [activeTab, setActiveTab] = useState<Tab>('profile');
  const [resumeContent, setResumeContent] = useState<string>('');
  const [skills, setSkills] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Profile & Skills State
  const [profileUrl, setProfileUrl] = useState('');
  const [importSource, setImportSource] = useState<ProfileImportSource>('');

  // Career Path State
  const [careerPaths, setCareerPaths] = useState<CareerPath[]>([]);

  // Learning Plan State
  const [selectedCareer, setSelectedCareer] = useState<string>('');
  const [learningPlan, setLearningPlan] = useState<LearningPlanStep[]>([]);

  // Job Analyzer State
  const [jobDescription, setJobDescription] = useState<string>('');
  const [jobAnalysis, setJobAnalysis] = useState<JobAnalysis | null>(null);

  // Mock Interview State
  const [interviewJobTitle, setInterviewJobTitle] = useState('');
  const [interviewHistory, setInterviewHistory] = useState<InterviewTurn[]>([]);
  const [userResponse, setUserResponse] = useState('');
  const chatRef = useRef<Chat | null>(null);
  const interviewLogRef = useRef<HTMLDivElement>(null);


  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || file.type !== 'application/pdf') {
      setError('Please upload a valid PDF file.');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
      let textContent = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const text = await page.getTextContent();
        textContent += text.items.map(item => ('str' in item ? item.str : '')).join(' ');
      }
      setResumeContent(textContent);
    } catch (e) {
      console.error(e);
      setError('Failed to parse PDF file.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleExtractSkills = async () => {
      if (!resumeContent.trim()) {
          setError("Resume content is empty. Please upload, import, or paste resume text first.");
          return;
      }
      setIsLoading(true);
      setError(null);
      try {
          const extracted = await extractSkillsFromResume(resumeContent);
          setSkills(prev => [...new Set([...prev, ...extracted])]); // Merge and remove duplicates
      } catch (e) {
          setError(e instanceof Error ? e.message : 'An unknown error occurred.');
      } finally {
          setIsLoading(false);
      }
  };

  const handleImportFromProfile = async () => {
      if (!profileUrl.trim() || !importSource) {
          setError("Please enter a valid profile URL.");
          return;
      }
      setIsLoading(true);
      setError(null);
      try {
          const extracted = await extractSkillsFromProfileUrl(profileUrl, importSource);
          setSkills(prev => [...new Set([...prev, ...extracted])]);
          setProfileUrl('');
          setImportSource('');
      } catch (e) {
          setError(e instanceof Error ? e.message : 'An unknown error occurred.');
      } finally {
          setIsLoading(false);
      }
  };

  const handleGenerateCareerPaths = async () => {
    if (skills.length === 0) {
      setError("Please extract skills from your resume first.");
      return;
    }
    setIsLoading(true);
    setError(null);
    setCareerPaths([]);
    try {
      const paths = await getCareerPaths(skills);
      setCareerPaths(paths);
      setActiveTab('career');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'An unknown error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateLearningPlan = async () => {
    if (!selectedCareer) {
      setError("Please select a career path first.");
      return;
    }
    setIsLoading(true);
    setError(null);
    setLearningPlan([]);
    try {
      const plan = await getLearningPlan(selectedCareer, skills);
      setLearningPlan(plan);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'An unknown error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAnalyzeJob = async () => {
    if (!jobDescription.trim()) {
      setError("Please paste a job description.");
      return;
    }
    if (skills.length === 0) {
      setError("Please extract skills from your resume first.");
      return;
    }
    setIsLoading(true);
    setError(null);
    setJobAnalysis(null);
    try {
      const analysis = await analyzeJobDescription(jobDescription, skills);
      setJobAnalysis(analysis);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'An unknown error occurred.');
    } finally {
      setIsLoading(false);
    }
  };

    const startInterview = async () => {
        if (!interviewJobTitle.trim()) {
            setError("Please enter a job title to start the interview.");
            return;
        }
        setIsLoading(true);
        setError(null);
        setInterviewHistory([]);
        try {
            chatRef.current = createInterviewChat(interviewJobTitle);
            const response = await chatRef.current.sendMessage({ message: "Start the interview." });
            const firstQuestion: InterviewTurn = {
                id: `model-${Date.now()}`,
                speaker: 'model',
                text: response.text,
            };
            setInterviewHistory([firstQuestion]);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'An unknown error occurred while starting the interview.');
        } finally {
            setIsLoading(false);
        }
    };

    const sendInterviewResponse = async () => {
        if (!userResponse.trim() || !chatRef.current) return;
        
        const userTurn: InterviewTurn = {
            id: `user-${Date.now()}`,
            speaker: 'user',
            text: userResponse,
        };
        setInterviewHistory(prev => [...prev, userTurn]);
        
        setIsLoading(true);
        const currentResponse = userResponse;
        setUserResponse('');

        try {
            const response = await chatRef.current.sendMessage({ message: currentResponse });
            // The model's response is expected to contain feedback then the next question.
            const modelTurn: InterviewTurn = {
                id: `model-${Date.now()}`,
                speaker: 'model',
                text: response.text,
            };
            setInterviewHistory(prev => [...prev, modelTurn]);
             if (interviewLogRef.current) {
                interviewLogRef.current.scrollTop = interviewLogRef.current.scrollHeight;
            }
        } catch (e) {
            setError(e instanceof Error ? e.message : 'An unknown error occurred during the interview.');
        } finally {
            setIsLoading(false);
        }
    };
    
  const TabButton = ({ tab, label }: { tab: Tab; label: string }) => (
    <button
      onClick={() => setActiveTab(tab)}
      className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
        activeTab === tab
          ? 'bg-indigo-600 text-white'
          : 'text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
      }`}
    >
      {label}
    </button>
  );

  const SkillTag = ({ skill }: { skill: string }) => (
    <span className="inline-block bg-indigo-100 text-indigo-800 text-sm font-medium mr-2 mb-2 px-2.5 py-0.5 rounded-full dark:bg-indigo-900 dark:text-indigo-300">
      {skill}
    </span>
  );

  const renderContent = () => {
    switch (activeTab) {
      case 'profile':
        return (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">Resume Content</h3>
              <textarea
                value={resumeContent}
                onChange={(e) => setResumeContent(e.target.value)}
                placeholder="Paste your resume here, or upload a PDF."
                className="w-full h-48 p-2 border border-gray-300 rounded-md dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                aria-label="Resume Content"
              />
              <div className="mt-2 flex items-center gap-4">
                 <label className="cursor-pointer bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 font-semibold py-2 px-4 border border-indigo-600 dark:border-indigo-400 rounded-md hover:bg-indigo-50 dark:hover:bg-gray-600 transition-colors">
                    Upload PDF
                   <input type="file" className="hidden" accept=".pdf" onChange={handleFileUpload} />
                 </label>
                 <button onClick={handleExtractSkills} className="bg-indigo-600 text-white font-semibold py-2 px-4 rounded-md hover:bg-indigo-700 transition-colors disabled:opacity-50" disabled={isLoading || !resumeContent.trim()}>
                   {isLoading ? 'Extracting...' : 'Extract Skills'}
                 </button>
              </div>
            </div>
            
             <div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">Import from Profile</h3>
                <div className="flex gap-2 mb-2">
                    <button onClick={() => setImportSource('LinkedIn')} className={`px-4 py-2 rounded-md ${importSource === 'LinkedIn' ? 'bg-blue-600 text-white' : 'bg-gray-200 dark:bg-gray-700'}`}>LinkedIn</button>
                    <button onClick={() => setImportSource('GitHub')} className={`px-4 py-2 rounded-md ${importSource === 'GitHub' ? 'bg-gray-800 text-white' : 'bg-gray-200 dark:bg-gray-700'}`}>GitHub</button>
                </div>
              {importSource && (
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={profileUrl}
                    onChange={(e) => setProfileUrl(e.target.value)}
                    placeholder={`Enter your ${importSource} profile URL`}
                    className="flex-grow p-2 border border-gray-300 rounded-md dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                  />
                  <button onClick={handleImportFromProfile} className="bg-indigo-600 text-white font-semibold py-2 px-4 rounded-md hover:bg-indigo-700 disabled:opacity-50" disabled={isLoading}>
                    Import
                  </button>
                </div>
              )}
            </div>

            <div>
              <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">Extracted Skills</h3>
              <div className="p-4 bg-gray-100 dark:bg-gray-800 rounded-md min-h-[50px]">
                {skills.length > 0 ? skills.map(s => <SkillTag key={s} skill={s} />) : <p className="text-gray-500 dark:text-gray-400">No skills extracted yet.</p>}
              </div>
            </div>

            <div className="text-center pt-4">
              <button onClick={handleGenerateCareerPaths} className="w-full md:w-auto bg-green-600 text-white font-bold py-2 px-6 rounded-md hover:bg-green-700 transition-colors disabled:opacity-50" disabled={isLoading || skills.length === 0}>
                Suggest Career Paths
              </button>
            </div>
          </div>
        );
      case 'career':
        return (
          <div>
            <h2 className="text-xl font-bold mb-4">Recommended Career Paths</h2>
            {isLoading && <p>Generating recommendations...</p>}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {careerPaths.map(path => (
                <div key={path.title} className="bg-white dark:bg-gray-800 p-4 rounded-lg shadow">
                  <h3 className="text-lg font-bold text-indigo-600 dark:text-indigo-400">{path.title}</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400 mb-2">{path.salaryRange}</p>
                  <p className="mb-2">{path.description}</p>
                  <div className="flex justify-between items-center text-sm">
                    <span>Fit Score: <span className="font-bold">{path.fitScore}%</span></span>
                    <span>Timeline: <span className="font-bold">{path.timeline}</span></span>
                  </div>
                   <button onClick={() => { setSelectedCareer(path.title); setActiveTab('learning'); }} className="mt-4 w-full bg-indigo-600 text-white font-semibold py-2 px-4 rounded-md hover:bg-indigo-700 transition-colors">
                     Create Learning Plan
                   </button>
                </div>
              ))}
            </div>
            {careerPaths.length === 0 && !isLoading && <p>No career paths generated yet. Go to the Profile tab to get started.</p>}
          </div>
        );
      case 'learning':
        return (
          <div className="space-y-4">
            <h2 className="text-xl font-bold mb-4">Personalized Learning Plan</h2>
            <div className="flex gap-2">
                <select value={selectedCareer} onChange={e => setSelectedCareer(e.target.value)} className="flex-grow p-2 border border-gray-300 rounded-md dark:bg-gray-800 dark:border-gray-600 dark:text-white">
                  <option value="">Select a Career Path</option>
                  {careerPaths.map(p => <option key={p.title} value={p.title}>{p.title}</option>)}
                </select>
                <button onClick={handleGenerateLearningPlan} className="bg-indigo-600 text-white font-semibold py-2 px-4 rounded-md hover:bg-indigo-700 disabled:opacity-50" disabled={isLoading || !selectedCareer}>
                  {isLoading ? 'Generating...' : 'Generate Plan'}
                </button>
            </div>
            {learningPlan.length > 0 && (
              <div className="space-y-3">
                {learningPlan.map(step => (
                  <div key={step.step} className="p-4 bg-white dark:bg-gray-800 rounded-lg shadow">
                    <span className={`inline-block px-2 py-0.5 text-xs font-semibold rounded-full mb-2 ${step.type === 'Course' ? 'bg-blue-200 text-blue-800' : step.type === 'Project' ? 'bg-green-200 text-green-800' : 'bg-yellow-200 text-yellow-800'}`}>{step.type}</span>
                    <h3 className="font-bold">{step.step}. {step.title}</h3>
                    <p>{step.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      case 'analyzer':
        return (
          <div className="space-y-4">
            <h2 className="text-xl font-bold mb-4">Job Description Analyzer</h2>
            <textarea
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste the full job description here."
                className="w-full h-40 p-2 border border-gray-300 rounded-md dark:bg-gray-800 dark:border-gray-600 dark:text-white"
              />
            <button onClick={handleAnalyzeJob} className="w-full bg-indigo-600 text-white font-semibold py-2 px-4 rounded-md hover:bg-indigo-700 disabled:opacity-50" disabled={isLoading || skills.length === 0 || !jobDescription.trim()}>
                {isLoading ? 'Analyzing...' : 'Analyze Job Fit'}
            </button>
            {jobAnalysis && (
                 <div className="space-y-4 p-4 bg-white dark:bg-gray-800 rounded-lg shadow">
                    <div>
                        <h3 className="font-bold text-lg">Overall Fit</h3>
                        <p>{jobAnalysis.overallFit}</p>
                    </div>
                     <div>
                        <h3 className="font-bold text-lg text-green-600">Matching Skills</h3>
                        <div className="flex flex-wrap gap-2 mt-1">
                            {jobAnalysis.matchingSkills.map(s => <SkillTag key={s} skill={s} />)}
                        </div>
                    </div>
                     <div>
                        <h3 className="font-bold text-lg text-red-600">Missing Skills</h3>
                        <div className="flex flex-wrap gap-2 mt-1">
                            {jobAnalysis.missingSkills.map(s => <SkillTag key={s} skill={s} />)}
                        </div>
                    </div>
                     <div>
                        <h3 className="font-bold text-lg">Suggestions</h3>
                        <p>{jobAnalysis.suggestions}</p>
                    </div>
                 </div>
            )}
          </div>
        );
    case 'interview':
        return (
            <div className="space-y-4">
                <h2 className="text-xl font-bold mb-4">Mock Interview Practice</h2>
                {!chatRef.current ? (
                    <div className="flex gap-2">
                        <input
                            type="text"
                            value={interviewJobTitle}
                            onChange={e => setInterviewJobTitle(e.target.value)}
                            placeholder="Enter job title (e.g., Frontend Developer)"
                            className="flex-grow p-2 border border-gray-300 rounded-md dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                        />
                        <button onClick={startInterview} disabled={isLoading || !interviewJobTitle.trim()} className="bg-green-600 text-white font-semibold py-2 px-4 rounded-md hover:bg-green-700 disabled:opacity-50">
                            Start Session
                        </button>
                    </div>
                ) : (
                    <div className="flex flex-col h-[60vh]">
                        <div ref={interviewLogRef} className="flex-grow overflow-y-auto p-4 bg-white dark:bg-gray-800 rounded-lg shadow mb-4 space-y-4">
                            {interviewHistory.map(turn => (
                                <div key={turn.id} className={`flex flex-col ${turn.speaker === 'user' ? 'items-end' : 'items-start'}`}>
                                    <div className={`max-w-xl p-3 rounded-lg ${turn.speaker === 'user' ? 'bg-indigo-500 text-white' : 'bg-gray-200 dark:bg-gray-700 text-gray-900 dark:text-white'}`}>
                                        <p style={{whiteSpace: 'pre-wrap'}}>{turn.text}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                         <div className="flex gap-2">
                            <input
                                type="text"
                                value={userResponse}
                                onChange={e => setUserResponse(e.target.value)}
                                onKeyPress={e => e.key === 'Enter' && !isLoading && sendInterviewResponse()}
                                placeholder="Type your answer..."
                                className="flex-grow p-2 border border-gray-300 rounded-md dark:bg-gray-800 dark:border-gray-600 dark:text-white"
                                disabled={isLoading}
                            />
                            <button onClick={sendInterviewResponse} disabled={isLoading || !userResponse.trim()} className="bg-indigo-600 text-white font-semibold py-2 px-4 rounded-md hover:bg-indigo-700 disabled:opacity-50">
                                Send
                            </button>
                        </div>
                    </div>
                )}
            </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-white p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto">
        <header className="text-center mb-8">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 dark:text-white">AI Career & Skills Advisor</h1>
          <p className="mt-2 text-md text-gray-600 dark:text-gray-400">Your personal guide to navigating the job market.</p>
        </header>

        <div className="flex flex-wrap gap-2 mb-6 border-b border-gray-200 dark:border-gray-700 pb-4 justify-center">
          <TabButton tab="profile" label="1. Profile & Skills" />
          <TabButton tab="career" label="2. Career Paths" />
          <TabButton tab="learning" label="3. Learning Plan" />
          <TabButton tab="analyzer" label="4. Job Analyzer" />
          <TabButton tab="interview" label="5. Mock Interview" />
        </div>
        
        {error && <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-md relative mb-4" role="alert">{error}</div>}

        <main className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg">
          {renderContent()}
        </main>
      </div>
    </div>
  );
}

export default App;
