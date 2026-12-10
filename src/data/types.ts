export type DomainId = 1 | 2 | 3 | 4 | 5;
export type ScenarioId = 1 | 2 | 3 | 4 | 5 | 6;
export type Difficulty = 1 | 2 | 3;

export type TaskId =
  | "1.1" | "1.2" | "1.3" | "1.4" | "1.5" | "1.6" | "1.7"
  | "2.1" | "2.2" | "2.3" | "2.4" | "2.5"
  | "3.1" | "3.2" | "3.3" | "3.4" | "3.5" | "3.6"
  | "4.1" | "4.2" | "4.3" | "4.4" | "4.5" | "4.6"
  | "5.1" | "5.2" | "5.3" | "5.4" | "5.5" | "5.6";

export type Tuple4<T> = [T, T, T, T];

/** A question as authored in src/data/questions/*.ts and written to SQLite by the seeder. */
export interface SeedQuestion {
  /** Stable id: `q<task>-<nn>` (e.g. "q1.3-04") or `g-<nn>` for the exam-guide samples. */
  id: string;
  scenario: ScenarioId;
  domain: DomainId;
  task: TaskId;
  /** 1 = recall, 2 = applied judgment, 3 = tradeoff / subtle distractors. */
  difficulty: Difficulty;
  /** The question text. Use `backticks` around identifiers, flags, paths and code. */
  stem: string;
  /** Exactly four options. Never refer to them by letter anywhere (they are shuffled when served). */
  options: Tuple4<string>;
  /** Index (0-3) of the single correct option in `options`. */
  answer: 0 | 1 | 2 | 3;
  /** Why the correct option is correct (2-4 sentences). */
  explanation: string;
  /** One entry per option: why that option is wrong. `null` at the correct option's index. */
  whyNot: Tuple4<string | null>;
  /** Short note naming the exam-guide bullet or concept the question tests (shown as "Exam guide reference"). */
  basis: string;
  /** Where the question comes from. */
  source: "guide" | "original";
}
