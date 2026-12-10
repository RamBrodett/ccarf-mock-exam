/** Types and pure helpers shared by server and client code. Nothing here may touch the DB. */
import { EXAM } from "@/data/exam-meta";

export type Mode = "study" | "exam";
export type Level = "none" | "early" | "weak" | "developing" | "strong";

export interface ScenarioInfo {
  id: number;
  title: string;
  description: string;
}

/** Revealed only in study mode, and only after the learner has answered. */
export interface Feedback {
  correctIndex: number; // display index
  isCorrect: boolean;
  explanation: string;
  /** Display order; null at the correct option. */
  whyNot: (string | null)[];
  basis: string;
}

export interface RunnerQuestion {
  id: string;
  position: number;
  scenarioId: number;
  domainId: number;
  taskId: string;
  stem: string;
  options: string[]; // already shuffled
  selected: number | null; // display index
  flagged: boolean;
  timeMs: number;
  feedback: Feedback | null;
}

export interface RunnerAttempt {
  id: number;
  mode: Mode;
  title: string;
  total: number;
  /** Server clock at load time, so the countdown isn't fooled by a wrong local clock. */
  serverNow: number;
  /** Epoch ms when an exam ends; null in study mode. */
  deadline: number | null;
  /** Study: milliseconds of un-paused time already banked on the server. */
  activeMs: number;
  questions: RunnerQuestion[];
  scenarios: Record<number, ScenarioInfo>;
}

export interface ReviewQuestion {
  id: string;
  position: number;
  scenarioId: number;
  domainId: number;
  taskId: string;
  stem: string;
  options: string[];
  selected: number | null;
  correctIndex: number;
  isCorrect: boolean;
  flagged: boolean;
  timeMs: number;
  explanation: string;
  whyNot: (string | null)[];
  basis: string;
}

export interface DomainResult {
  domainId: number;
  correct: number;
  total: number;
}

export interface ResultsData {
  id: number;
  mode: Mode;
  title: string;
  status: "in_progress" | "submitted";
  startedAt: number;
  finishedAt: number | null;
  durationMs: number;
  timeLimitMs: number | null;
  total: number;
  answered: number;
  correct: number;
  scaled: number;
  passed: boolean;
  domains: DomainResult[];
  questions: ReviewQuestion[];
  scenarios: Record<number, ScenarioInfo>;
  /** Scaled score of the learner's previous submitted exam, for a quick "did I improve" cue. */
  previousExam: { scaled: number; id: number } | null;
}

/**
 * Estimated scaled score. The real exam uses equating across forms (not published), so this is a
 * straight-line mapping of percent correct onto 100–1000 and is only a rough guide.
 */
export function estimateScaled(correct: number, total: number): number {
  if (total <= 0) return EXAM.scaledMin;
  return Math.round(EXAM.scaledMin + (EXAM.scaledMax - EXAM.scaledMin) * (correct / total));
}

export const isPassing = (scaled: number) => scaled >= EXAM.passScaled;

/** Fraction of questions you need right for the estimated score to reach the pass mark (≈ 68.9%). */
export const PASS_FRACTION = (EXAM.passScaled - EXAM.scaledMin) / (EXAM.scaledMax - EXAM.scaledMin);

export function levelFor(answered: number, accuracy: number | null): Level {
  if (answered === 0 || accuracy === null) return "none";
  if (answered < 3) return "early";
  if (accuracy >= 0.8) return "strong";
  if (accuracy >= 0.6) return "developing";
  return "weak";
}

export const LEVEL_LABEL: Record<Level, string> = {
  none: "Not started",
  early: "Too early to tell",
  weak: "Needs work",
  developing: "Developing",
  strong: "Strong",
};

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}` : `${m}:${String(sec).padStart(2, "0")}`;
}

export const pct = (x: number | null, digits = 0) => (x === null ? "–" : `${(x * 100).toFixed(digits)}%`);

export function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function formatDateTime(ms: number): string {
  return new Date(ms).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}
