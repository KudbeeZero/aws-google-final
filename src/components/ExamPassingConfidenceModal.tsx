import React, { useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ExamConfidenceReport } from "../services/readinessService";
import { ProfessorDrillIntent } from "../types/studyLoop";
import { ExamConfidenceHub } from "./ExamConfidenceHub";

interface ExamPassingConfidenceModalProps {
  report: ExamConfidenceReport;
  isOpen: boolean;
  onClose: () => void;
  onNavigateToTab: (tabKey: string) => void;
  onLaunchProfessorDrill?: (intent: Omit<ProfessorDrillIntent, "id" | "createdAt">) => void;
  dailyStudyGoal?: number;
  onUpdateDailyGoal?: (mins: number) => void;
  targetExamDate?: string;
  loading?: boolean;
}

export const ExamPassingConfidenceModal: React.FC<ExamPassingConfidenceModalProps> = ({
  report,
  isOpen,
  loading,
  onClose,
  onNavigateToTab,
  onLaunchProfessorDrill,
  dailyStudyGoal,
  onUpdateDailyGoal,
  targetExamDate,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Exam Passing Confidence Hub"
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 12 }}
            transition={{ duration: 0.2 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl flex justify-center"
          >
            <ExamConfidenceHub
              report={report}
              variant="modal"
              onClose={onClose}
              onNavigateToTab={onNavigateToTab}
              onLaunchProfessorDrill={onLaunchProfessorDrill}
              dailyStudyGoal={dailyStudyGoal}
              onUpdateDailyGoal={onUpdateDailyGoal}
              targetExamDate={targetExamDate}
              loading={loading}
            />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
