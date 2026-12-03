import { withoutAccountCards } from "./customCards";

// "Reset All Progress": clears every browser-side store that feeds the readiness score.
// The readiness engine reads far more than flashcards and quizzes (vault, architecture studio, game
// stats, spaced-repetition schedules, AI workforce memory), so a reset that only clears study and quiz
// history leaves a non-zero percentage behind. Keep this list in step with readinessService.

/** Local key of the learner's custom flashcards (same value as CUSTOM_FLASHCARDS_KEY in fsrsService). */
const CUSTOM_CARDS_KEY = "aws_custom_flashcards_v2";

/**
 * Removes custom flashcards that belong to an account from this browser, and keeps guest cards (made while signed
 * out, never tied to an account). Their cloud copy is untouched and returns at the next sign-in.
 */
export const removeAccountCustomFlashcards = (): void => {
  try {
    const raw = localStorage.getItem(CUSTOM_CARDS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    const guestOnly = Array.isArray(parsed) ? withoutAccountCards(parsed) : [];
    if (guestOnly.length > 0) localStorage.setItem(CUSTOM_CARDS_KEY, JSON.stringify(guestOnly));
    else localStorage.removeItem(CUSTOM_CARDS_KEY);
  } catch {
    /* storage unavailable or corrupt: nothing to remove */
  }
};

/** Exact localStorage keys that hold learning evidence or derived progress. */
export const PROGRESS_LOCAL_KEYS = [
  "aws_distractor_progress_v1",
  "cm_daily_run_v1",
  "cm_boss_v1",
  "cm_first_win_v1",
  "aws_algorand_bounty_claims_v1",
  "aws_distractor_minted_pairs_v1",
  "aws_arch_sandbox_progress_v1",
  "aws_match_best_streak",
  "aws_slot_highest_win",
  "aws_slot_jackpots_won",
  "aws_fsrs_schedule_v1",
  "aws_gamification_v2",
  "aws_confidence_snapshots_v1",
  "aws_confidence_config_v1",
  "aws_exam_checklist_state_v1",
  "aws_learning_path_profile_v1",
  "aws_s3_lab_passed_v1",
  "cm_missions_v1",
  "aws_readiness_unlocked_milestones_v2",
  "aws_clf_c02_blueprint_lesson_v1",
  "aws_offline_quiz_history_v1",
  "aws_offline_study_history_v1",
  "aws_slot_credits_v2",
  "cloudmaster_agent_workforce_memory_v1",
] as const;

/** Removes the learner's Professor Cloud Missions history on the server (Postgres). Throws on failure. */
export const clearServerMissionProgress = async (idToken: string, fetchImpl: typeof fetch = fetch): Promise<void> => {
  const res = await fetchImpl("/api/labs/missions/progress", { method: "DELETE", headers: { Authorization: `Bearer ${idToken}` } });
  if (!res.ok) throw new Error(`mission reset HTTP ${res.status}`);
};

/**
 * Removes all progress from this browser: the keys above, the guest copies (`aws_guest_*_v1`) and the
 * per-account copy of the given uid. Never touches settings such as dark mode or the sign-in session.
 */
export const clearLocalProgress = (uid?: string | null): void => {
  removeAccountCustomFlashcards();
  try {
    for (const key of PROGRESS_LOCAL_KEYS) localStorage.removeItem(key);
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("aws_guest_") && key.endsWith("_v1")) localStorage.removeItem(key);
      if (key.startsWith("hone_")) localStorage.removeItem(key); // streak and daily-goal pathway state
      if (uid && key === `aws_user_${uid}_progress_v1`) localStorage.removeItem(key);
    }
  } catch {
    /* storage unavailable: nothing to clear */
  }
};
