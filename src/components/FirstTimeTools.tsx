import React, { useState } from "react";
import { ArrowRight, CheckCircle } from "lucide-react";
import { ServiceGlossary } from "./ServiceGlossary";

interface DiagnosticQuestion {
  id: number;
  question: string;
  options: string[];
  correctIdx: number;
  explanation: string;
  recommendationTab: string;
  recommendationText: string;
}

const DIAG_QUESTIONS: DiagnosticQuestion[] = [
  {
    id: 1,
    question: "Under the AWS Shared Responsibility Model, which of the following is entirely the customer's responsibility?",
    options: [
      "Physical security of datacenters",
      "Configuration of Guest Operating Systems and Firewalls",
      "Decommissioning physical magnetic hard drives",
      "Hypervisor patch management"
    ],
    correctIdx: 1,
    explanation: "AWS is responsible for security 'OF' the cloud (hardware, physical security, virtualization software). The customer is responsible for security 'IN' the cloud (guest operating systems, user data, firewalls).",
    recommendationTab: "flashcards",
    recommendationText: "Study Cloud Concepts and Security flashcards to build standard boundary confidence."
  },
  {
    id: 2,
    question: "You want to set up an alert that sends an email when your bill is forecasted to reach $100. Which tool is best suited?",
    options: [
      "AWS Trusted Advisor",
      "AWS Cost Explorer",
      "AWS Budgets",
      "AWS Pricing Calculator"
    ],
    correctIdx: 2,
    explanation: "AWS Budgets allows you to set custom budgets and alerts based on actual or forecasted cost thresholds.",
    recommendationTab: "vault",
    recommendationText: "Review the 'Cost Explorer vs Budgets' card in the Distractor Vault to master billing tools."
  },
  {
    id: 3,
    question: "Which AWS service is designed for DDoS protection of web apps at Layers 3 and 4?",
    options: [
      "Amazon GuardDuty",
      "AWS WAF",
      "Amazon Inspector",
      "AWS Shield"
    ],
    correctIdx: 3,
    explanation: "AWS Shield protects against DDoS attacks on network layers. AWS WAF targets Layer 7 (application-level exploits).",
    recommendationTab: "matching",
    recommendationText: "Jump into the Scenario Matcher Game to train quick-response service identification!"
  }
];

interface FirstTimeToolsProps {
  onNavigateToTab: (tab: string) => void;
  onSelectDomain: (domainId: string) => void;
  /** On the Learn tab the glossary leads; on Today the quick check does. */
  glossaryFirst?: boolean;
}

export const FirstTimeTools: React.FC<FirstTimeToolsProps> = ({
  onNavigateToTab,
  glossaryFirst
}) => {
  // Assessment State
  const [assessmentStep, setAssessmentStep] = useState<"welcome" | "question" | "result">("welcome");
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);

  const handleStartDiag = () => {
    setAssessmentStep("question");
    setCurrentQuestionIdx(0);
    setAnswers([]);
    setSelectedOption(null);
    setIsAnswered(false);
  };

  const handleOptionSelect = (idx: number) => {
    if (isAnswered) return;
    setSelectedOption(idx);
    setIsAnswered(true);
    setAnswers(prev => [...prev, idx]);
  };

  const handleNextQuestion = () => {
    if (currentQuestionIdx < DIAG_QUESTIONS.length - 1) {
      setCurrentQuestionIdx(prev => prev + 1);
      setSelectedOption(null);
      setIsAnswered(false);
    } else {
      setAssessmentStep("result");
    }
  };

  const correctAnswersCount = answers.filter((ans, idx) => ans === DIAG_QUESTIONS[idx].correctIdx).length;
  
  return (
    <div className="flex flex-col gap-4 animate-fade-in">
      
      {/* SECTION 1: Welcome & Diagnostic Assessment */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-4 sm:p-6 space-y-4">
        
        {assessmentStep === "welcome" && (
          <div className="flex flex-col md:flex-row items-center gap-6 justify-between p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl">
            <div className="space-y-1.5 text-left max-w-xl">
              <span className="text-[9px] font-black tracking-widest text-[#FF9900] uppercase font-mono bg-[#FF9900]/10 px-2.5 py-0.5 rounded border border-[#FF9900]/20 inline-block">
                AWS Quick-Start Guide
              </span>
              <h3 className="font-extrabold text-sm text-slate-800 dark:text-slate-100 tracking-tight uppercase">
                First Time studying? Take our 2-Minute Diagnostic Kickstart
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-normal">
                AWS service boundaries can be confusing at first. Take our micro-assessment of high-yield CLF-C02 questions to instantly unlock a personalized learning route customized around your weak points.
              </p>
            </div>
            <button
              onClick={handleStartDiag}
              className="min-h-[44px] px-4 py-2.5 bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-[11px] font-black uppercase tracking-wider rounded-sm shrink-0 inline-flex items-center gap-1.5 transition-all cursor-pointer hover:scale-102"
            >
              Start Diagnostic Quiz
              <ArrowRight className="w-3.5 h-3.5 text-[#FF9900]" />
            </button>
          </div>
        )}

        {assessmentStep === "question" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <span className="text-[10px] uppercase font-bold text-slate-400 font-mono">
                Diagnostic Assessment — Question {currentQuestionIdx + 1} of {DIAG_QUESTIONS.length}
              </span>
              <div className="flex space-x-1">
                {DIAG_QUESTIONS.map((_, i) => (
                  <span 
                    key={i} 
                    className={`w-4 h-1.5 rounded-full ${
                      i === currentQuestionIdx ? "bg-slate-900 dark:bg-white" : i < currentQuestionIdx ? "bg-emerald-500" : "bg-slate-200 dark:bg-slate-700"
                    }`}
                  />
                ))}
              </div>
            </div>

            <h4 className="text-sm font-black text-slate-800 dark:text-slate-100 leading-relaxed">
              {DIAG_QUESTIONS[currentQuestionIdx].question}
            </h4>

            <div className="grid grid-cols-1 gap-2.5 pt-1">
              {DIAG_QUESTIONS[currentQuestionIdx].options.map((option, idx) => {
                let optionStyle = "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950";
                if (isAnswered) {
                  const isCorrectOption = idx === DIAG_QUESTIONS[currentQuestionIdx].correctIdx;
                  const isUserSelection = idx === selectedOption;

                  if (isCorrectOption) {
                    optionStyle = "border-emerald-400 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 font-bold";
                  } else if (isUserSelection) {
                    optionStyle = "border-rose-400 dark:border-rose-600 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200 font-bold";
                  } else {
                    optionStyle = "border-slate-100 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-60";
                  }
                }

                return (
                  <button
                    key={idx}
                    disabled={isAnswered}
                    onClick={() => handleOptionSelect(idx)}
                    className={`w-full p-3.5 border rounded-sm text-xs font-semibold text-left transition-all flex items-center justify-between cursor-pointer ${optionStyle}`}
                  >
                    <span>{option}</span>
                    {isAnswered && idx === DIAG_QUESTIONS[currentQuestionIdx].correctIdx && (
                      <CheckCircle className="w-4 h-4 text-emerald-500 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {isAnswered && (
              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl space-y-2 animate-fade-in">
                <span className="text-[9px] font-black uppercase text-slate-400 block font-mono">
                  Concept Breakdown
                </span>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {DIAG_QUESTIONS[currentQuestionIdx].explanation}
                </p>
                <div className="pt-2 flex justify-end">
                  <button
                    onClick={handleNextQuestion}
                    className="min-h-[44px] px-4 py-2 bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-[11px] font-black uppercase tracking-wider rounded-sm inline-flex items-center gap-1.5 transition-all cursor-pointer"
                  >
                    {currentQuestionIdx < DIAG_QUESTIONS.length - 1 ? "Next Question" : "View Placement recommendations"}
                    <ArrowRight className="w-3.5 h-3.5 text-[#FF9900]" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {assessmentStep === "result" && (
          <div className="space-y-4">
            <div className="text-center py-4 border-b border-slate-100 dark:border-slate-800 space-y-1">
              <span className="text-[10px] uppercase font-bold text-[#FF9900] tracking-widest font-mono block">
                Assessment diagnostic results
              </span>
              <h3 className="text-lg font-black text-slate-800 dark:text-slate-100">
                Your Starter Study Profile: {correctAnswersCount === DIAG_QUESTIONS.length ? "Cloud Master" : correctAnswersCount > 0 ? "Aspiring Cloud Practitioner" : "AWS Novice Learner"}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                You correctly answered <span className="text-slate-800 dark:text-slate-100 font-bold font-mono">{correctAnswersCount} out of {DIAG_QUESTIONS.length}</span> diagnostic questions.
              </p>
            </div>

            <div className="space-y-3">
              <h4 className="text-[10px] uppercase font-bold text-slate-400 font-mono">
                Your Custom Training Strategy
              </h4>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {DIAG_QUESTIONS.map((q, i) => {
                  const wasCorrect = answers[i] === q.correctIdx;
                  return (
                    <div 
                      key={i}
                      className={`p-4 border rounded-sm flex flex-col justify-between space-y-3 ${
                        wasCorrect ? "bg-emerald-50/20 dark:bg-emerald-950/30 border-emerald-100 dark:border-emerald-900" : "bg-rose-50/20 dark:bg-rose-950/30 border-rose-100 dark:border-rose-900"
                      }`}
                    >
                      <div className="space-y-1.5">
                        <span className={`text-[9px] uppercase font-bold font-mono px-1.5 py-0.5 rounded inline-block ${
                          wasCorrect ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                        }`}>
                          Question {i + 1}: {wasCorrect ? "PASSED" : "REVIEW NEEDED"}
                        </span>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 font-semibold line-clamp-2">
                          "{q.question}"
                        </p>
                      </div>

                      <div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2 leading-tight">
                          {q.recommendationText}
                        </p>
                        <button
                          onClick={() => onNavigateToTab(q.recommendationTab)}
                          className="w-full min-h-[44px] text-center py-1.5 border border-slate-200 dark:border-slate-700 hover:border-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-[11px] font-black uppercase tracking-wider rounded-xs transition-colors cursor-pointer"
                        >
                          Unlock module
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 flex justify-center">
              <button
                onClick={() => setAssessmentStep("welcome")}
                className="min-h-[44px] px-4 py-2 bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white text-[11px] font-black uppercase tracking-wider rounded-sm cursor-pointer"
              >
                Reset Diagnostic Quiz
              </button>
            </div>
          </div>
        )}

      </div>

      <div className={glossaryFirst ? "order-first" : ""}>
        <ServiceGlossary />
      </div>

    </div>
  );
};
