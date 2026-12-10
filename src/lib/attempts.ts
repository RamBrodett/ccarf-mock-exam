import "server-only";
import { randomInt } from "node:crypto";
import { allocateByWeight, DOMAINS, EXAM, TASKS } from "@/data/exam-meta";
import { getDb } from "./db";
import {
  estimateScaled,
  isPassing,
  type DomainResult,
  type Feedback,
  type Mode,
  type ResultsData,
  type ReviewQuestion,
  type RunnerAttempt,
  type RunnerQuestion,
  type ScenarioInfo,
} from "./shared";

/* ------------------------------------------------------------------ helpers */

export const shuffle = <T,>(arr: readonly T[]): T[] => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const rand01 = () => randomInt(1_000_000) / 1_000_000;

interface AttemptRow {
  id: number;
  user_id: number;
  mode: Mode;
  status: "in_progress" | "submitted";
  title: string;
  started_at: number;
  finished_at: number | null;
  time_limit_ms: number | null;
  active_ms: number;
  total: number;
  correct: number | null;
}

interface JoinedRow {
  question_id: string;
  position: number;
  option_order: string;
  selected: number | null;
  is_correct: number | null;
  flagged: number;
  time_ms: number;
  scenario_id: number;
  domain_id: number;
  task_id: string;
  stem: string;
  options: string;
  answer: number;
  explanation: string;
  why_not: string;
  basis: string;
}

/** Grace period for answers that reach the server just after the exam clock hit zero. */
const GRACE_MS = 15_000;

function loadAttempt(userId: number, attemptId: number): AttemptRow | undefined {
  return getDb().prepare("SELECT * FROM attempts WHERE id = ? AND user_id = ?").get(attemptId, userId) as AttemptRow | undefined;
}

const deadlineOf = (a: AttemptRow) => (a.time_limit_ms ? a.started_at + a.time_limit_ms : null);

function loadRows(attemptId: number): JoinedRow[] {
  return getDb()
    .prepare(
      `SELECT aq.question_id, aq.position, aq.option_order, aq.selected, aq.is_correct, aq.flagged, aq.time_ms,
              q.scenario_id, q.domain_id, q.task_id, q.stem, q.options, q.answer, q.explanation, q.why_not, q.basis
         FROM attempt_questions aq JOIN questions q ON q.id = aq.question_id
        WHERE aq.attempt_id = ? ORDER BY aq.position`,
    )
    .all(attemptId) as JoinedRow[];
}

function scenariosFor(ids: number[]): Record<number, ScenarioInfo> {
  const out: Record<number, ScenarioInfo> = {};
  if (!ids.length) return out;
  const rows = getDb()
    .prepare(`SELECT id, title, description FROM scenarios WHERE id IN (${[...new Set(ids)].map(() => "?").join(",")})`)
    .all(...new Set(ids)) as ScenarioInfo[];
  for (const r of rows) out[r.id] = r;
  return out;
}

function feedbackFor(r: JoinedRow): Feedback {
  const order = JSON.parse(r.option_order) as number[];
  const whyNot = JSON.parse(r.why_not) as (string | null)[];
  return {
    correctIndex: order.indexOf(r.answer),
    isCorrect: r.selected !== null && order[r.selected] === r.answer,
    explanation: r.explanation,
    whyNot: order.map((orig) => whyNot[orig] ?? null),
    basis: r.basis,
  };
}

/* ------------------------------------------------------- question selection */

interface Candidate {
  id: string;
  domain_id: number;
  task_id: string;
}

/** Lower sorts first: never-seen questions, then ones you missed, then ones you already got right. */
function priorityMap(userId: number, favourMissed: boolean): Map<string, number> {
  const rows = getDb()
    .prepare(
      `SELECT aq.question_id AS id, COUNT(*) AS seen,
              SUM(CASE WHEN aq.is_correct = 0 THEN 1 ELSE 0 END) AS wrong
         FROM attempt_questions aq JOIN attempts a ON a.id = aq.attempt_id
        WHERE a.user_id = ? AND aq.selected IS NOT NULL
        GROUP BY aq.question_id`,
    )
    .all(userId) as { id: string; seen: number; wrong: number }[];
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.id, r.seen - (favourMissed && r.wrong > 0 ? 0.5 : 0));
  return m;
}

/** Random order, but biased towards questions this learner has seen least. */
function rankCandidates(cands: Candidate[], prio: Map<string, number>): Candidate[] {
  return cands
    .map((c) => ({ c, key: (prio.get(c.id) ?? 0) + rand01() * 0.9 }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.c);
}

function pickWeighted(userId: number, total: number, favourMissed: boolean): string[] {
  const all = getDb().prepare("SELECT id, domain_id, task_id FROM questions").all() as Candidate[];
  const prio = priorityMap(userId, favourMissed);
  const quota = allocateByWeight(total);
  const chosen: Candidate[] = [];
  const leftovers: Candidate[] = [];
  for (const d of DOMAINS) {
    const ranked = rankCandidates(all.filter((q) => q.domain_id === d.id), prio);
    chosen.push(...ranked.slice(0, quota[d.id]));
    leftovers.push(...ranked.slice(quota[d.id]));
  }
  if (chosen.length < total) chosen.push(...rankCandidates(leftovers, prio).slice(0, total - chosen.length));
  return shuffle(chosen).map((c) => c.id);
}

/** Rank task statements by smoothed accuracy so "weak spots" practice targets real gaps. */
export function weakestTasks(userId: number, n: number): string[] {
  const rows = getDb()
    .prepare(
      `SELECT q.task_id AS task, COUNT(*) AS answered, SUM(aq.is_correct) AS correct
         FROM attempt_questions aq
         JOIN attempts a ON a.id = aq.attempt_id
         JOIN questions q ON q.id = aq.question_id
        WHERE a.user_id = ? AND aq.selected IS NOT NULL
        GROUP BY q.task_id`,
    )
    .all(userId) as { task: string; answered: number; correct: number }[];
  const by = new Map(rows.map((r) => [r.task, r]));
  const PRIOR = 0.6;
  const W = 2;
  return TASKS.map((t) => {
    const r = by.get(t.id);
    const smoothed = ((r?.correct ?? 0) + PRIOR * W) / ((r?.answered ?? 0) + W);
    return { id: t.id, smoothed };
  })
    .sort((a, b) => a.smoothed - b.smoothed)
    .slice(0, n)
    .map((x) => x.id);
}

function pickFromPool(userId: number, pool: Candidate[], total: number, favourMissed: boolean): string[] {
  const prio = priorityMap(userId, favourMissed);
  return shuffle(rankCandidates(pool, prio).slice(0, total)).map((c) => c.id);
}

/* ------------------------------------------------------------------ creating */

export type StudyFocus = "all" | "weak" | number;

export function createAttempt(
  userId: number,
  mode: Mode,
  opts: { count: number; focus?: StudyFocus },
): number {
  const db = getDb();
  const count = Math.max(1, Math.min(EXAM.questions, Math.floor(opts.count)));
  let ids: string[];
  let title: string;
  const scope: Record<string, unknown> = { count };

  if (mode === "exam") {
    ids = pickWeighted(userId, count, false);
    title = count === EXAM.questions ? "Full practice exam" : `Practice exam · ${count} questions`;
    scope.weighted = true;
  } else {
    const focus = opts.focus ?? "all";
    const all = db.prepare("SELECT id, domain_id, task_id FROM questions").all() as Candidate[];
    if (focus === "all") {
      ids = pickWeighted(userId, count, true);
      title = `Study · All domains`;
    } else if (focus === "weak") {
      const tasks = new Set(weakestTasks(userId, 6));
      const pool = all.filter((q) => tasks.has(q.task_id));
      ids = pickFromPool(userId, pool, count, true);
      if (ids.length < count) {
        const have = new Set(ids);
        ids = shuffle([...ids, ...pickFromPool(userId, all.filter((q) => !have.has(q.id)), count - ids.length, true)]);
      }
      title = "Study · Weak spots";
      scope.tasks = [...tasks];
    } else {
      const d = DOMAINS.find((x) => x.id === focus);
      if (!d) throw new Error("Unknown domain");
      ids = pickFromPool(userId, all.filter((q) => q.domain_id === focus), count, true);
      title = `Study · Domain ${d.id}: ${d.short}`;
    }
    scope.focus = focus;
  }
  if (ids.length === 0) throw new Error("The question bank is empty — run `npm run seed`.");

  const now = Date.now();
  return db.transaction(() => {
    const attemptId = Number(
      db
        .prepare(
          `INSERT INTO attempts (user_id, mode, status, title, started_at, time_limit_ms, total, scope)
           VALUES (?, ?, 'in_progress', ?, ?, ?, ?, ?)`,
        )
        .run(userId, mode, title, now, mode === "exam" ? ids.length * 2 * 60_000 : null, ids.length, JSON.stringify(scope)).lastInsertRowid,
    );
    const ins = db.prepare(
      "INSERT INTO attempt_questions (attempt_id, question_id, position, option_order) VALUES (?, ?, ?, ?)",
    );
    ids.forEach((qid, i) => ins.run(attemptId, qid, i, JSON.stringify(shuffle([0, 1, 2, 3]))));
    return attemptId;
  })();
}

/* ------------------------------------------------------------------- runner */

/**
 * Everything the question runner needs. Correct answers and explanations are included ONLY for
 * study-mode questions the learner has already answered — never for an exam in progress.
 */
export function getRunnerAttempt(userId: number, attemptId: number): RunnerAttempt | "submitted" | null {
  let a = loadAttempt(userId, attemptId);
  if (!a) return null;
  if (a.status === "in_progress" && a.mode === "exam") {
    const dl = deadlineOf(a)!;
    if (Date.now() >= dl + GRACE_MS) {
      gradeAndClose(a, null);
      a = loadAttempt(userId, attemptId)!;
    }
  }
  if (a.status === "submitted") return "submitted";

  const rows = loadRows(attemptId);
  const reveal = a.mode === "study";
  const questions: RunnerQuestion[] = rows.map((r) => {
    const order = JSON.parse(r.option_order) as number[];
    const opts = JSON.parse(r.options) as string[];
    return {
      id: r.question_id,
      position: r.position,
      scenarioId: r.scenario_id,
      domainId: r.domain_id,
      taskId: r.task_id,
      stem: r.stem,
      options: order.map((orig) => opts[orig]),
      selected: r.selected === null ? null : r.selected, // stored as display index
      flagged: r.flagged === 1,
      timeMs: r.time_ms,
      feedback: reveal && r.selected !== null ? feedbackFor(r) : null,
    };
  });
  return {
    id: a.id,
    mode: a.mode,
    title: a.title,
    total: a.total,
    serverNow: Date.now(),
    deadline: deadlineOf(a),
    activeMs: a.active_ms,
    questions,
    scenarios: scenariosFor(rows.map((r) => r.scenario_id)),
  };
}

/* ------------------------------------------------------------------- study */

export function recordStudyAnswer(
  userId: number,
  attemptId: number,
  questionId: string,
  displayIndex: number,
  timeMs: number,
): Feedback {
  const a = loadAttempt(userId, attemptId);
  if (!a || a.mode !== "study") throw new Error("Study session not found.");
  if (a.status !== "in_progress") throw new Error("This session has already finished.");
  if (!Number.isInteger(displayIndex) || displayIndex < 0 || displayIndex > 3) throw new Error("Invalid option.");

  const db = getDb();
  const row = loadRows(attemptId).find((r) => r.question_id === questionId);
  if (!row) throw new Error("Question not part of this session.");
  // Idempotent: a retried request must not change a recorded answer.
  if (row.selected !== null) return feedbackFor(row);

  const order = JSON.parse(row.option_order) as number[];
  const isCorrect = order[displayIndex] === row.answer ? 1 : 0;
  const t = Math.max(0, Math.min(Math.round(timeMs) || 0, 60 * 60_000));
  db.transaction(() => {
    db.prepare(
      `UPDATE attempt_questions SET selected = ?, is_correct = ?, time_ms = ?, answered_at = ?
        WHERE attempt_id = ? AND question_id = ?`,
    ).run(displayIndex, isCorrect, t, Date.now(), attemptId, questionId);
    db.prepare("UPDATE attempts SET active_ms = active_ms + ? WHERE id = ?").run(t, attemptId);
  })();
  return feedbackFor({ ...row, selected: displayIndex, is_correct: isCorrect });
}

/** Ends a study session. A session with no answers is discarded instead of cluttering history. */
export function finishStudy(userId: number, attemptId: number): { discarded: boolean } {
  const a = loadAttempt(userId, attemptId);
  if (!a || a.mode !== "study") throw new Error("Study session not found.");
  if (a.status === "submitted") return { discarded: false };
  const db = getDb();
  const answered = (db.prepare("SELECT COUNT(*) AS n FROM attempt_questions WHERE attempt_id = ? AND selected IS NOT NULL").get(attemptId) as { n: number }).n;
  if (answered === 0) {
    db.prepare("DELETE FROM attempts WHERE id = ?").run(attemptId);
    return { discarded: true };
  }
  const correct = (db.prepare("SELECT COALESCE(SUM(is_correct),0) AS n FROM attempt_questions WHERE attempt_id = ?").get(attemptId) as { n: number }).n;
  db.prepare("UPDATE attempts SET status = 'submitted', finished_at = ?, correct = ? WHERE id = ?").run(Date.now(), correct, attemptId);
  return { discarded: false };
}

/* -------------------------------------------------------------------- exam */

export interface ExamAnswerInput {
  questionId: string;
  displayIndex: number | null;
  flagged: boolean;
}

function writeExamAnswers(attemptId: number, answers: ExamAnswerInput[]) {
  const db = getDb();
  const upd = db.prepare("UPDATE attempt_questions SET selected = ?, flagged = ? WHERE attempt_id = ? AND question_id = ?");
  for (const x of answers) {
    const sel = x.displayIndex === null ? null : Number.isInteger(x.displayIndex) && x.displayIndex >= 0 && x.displayIndex <= 3 ? x.displayIndex : null;
    upd.run(sel, x.flagged ? 1 : 0, attemptId, x.questionId);
  }
}

/** Autosave one answer / flag change while the exam is running. */
export function saveExamAnswer(userId: number, attemptId: number, input: ExamAnswerInput): void {
  const a = loadAttempt(userId, attemptId);
  if (!a || a.mode !== "exam") throw new Error("Exam not found.");
  if (a.status !== "in_progress") throw new Error("This exam has already been submitted.");
  if (Date.now() > deadlineOf(a)! + GRACE_MS) throw new Error("Time is up.");
  writeExamAnswers(attemptId, [input]);
}

function gradeAndClose(a: AttemptRow, answers: ExamAnswerInput[] | null) {
  const db = getDb();
  const now = Date.now();
  const dl = deadlineOf(a);
  db.transaction(() => {
    if (answers && (dl === null || now <= dl + GRACE_MS)) writeExamAnswers(a.id, answers);
    const rows = loadRows(a.id);
    const upd = db.prepare("UPDATE attempt_questions SET is_correct = ?, answered_at = ? WHERE attempt_id = ? AND question_id = ?");
    const finishedAt = dl === null ? now : Math.min(now, dl);
    let correct = 0;
    for (const r of rows) {
      const order = JSON.parse(r.option_order) as number[];
      const ok = r.selected !== null && order[r.selected] === r.answer ? 1 : 0;
      correct += ok;
      upd.run(ok, r.selected === null ? null : finishedAt, a.id, r.question_id);
    }
    db.prepare("UPDATE attempts SET status = 'submitted', finished_at = ?, correct = ? WHERE id = ?").run(finishedAt, correct, a.id);
  })();
}

/** Grades an exam. Idempotent — a second call (e.g. timer + button) is a no-op. */
export function submitExam(userId: number, attemptId: number, answers?: ExamAnswerInput[]): void {
  const a = loadAttempt(userId, attemptId);
  if (!a || a.mode !== "exam") throw new Error("Exam not found.");
  if (a.status === "submitted") return;
  gradeAndClose(a, answers ?? null);
}

/** Auto-submit any of this learner's exams whose clock has run out (e.g. they closed the tab). */
export function settleExpiredExams(userId: number): void {
  const rows = getDb()
    .prepare("SELECT * FROM attempts WHERE user_id = ? AND mode = 'exam' AND status = 'in_progress'")
    .all(userId) as AttemptRow[];
  for (const a of rows) if (Date.now() >= deadlineOf(a)! + GRACE_MS) gradeAndClose(a, null);
}

export function abandonAttempt(userId: number, attemptId: number): void {
  const a = loadAttempt(userId, attemptId);
  if (a && a.status === "in_progress") getDb().prepare("DELETE FROM attempts WHERE id = ?").run(attemptId);
}

/* ------------------------------------------------------------------ results */

export function getResults(userId: number, attemptId: number): ResultsData | null {
  const a = loadAttempt(userId, attemptId);
  if (!a || a.status !== "submitted") return null;
  const rows = loadRows(attemptId);

  const questions: ReviewQuestion[] = rows.map((r) => {
    const fb = feedbackFor(r);
    const order = JSON.parse(r.option_order) as number[];
    const opts = JSON.parse(r.options) as string[];
    return {
      id: r.question_id,
      position: r.position,
      scenarioId: r.scenario_id,
      domainId: r.domain_id,
      taskId: r.task_id,
      stem: r.stem,
      options: order.map((o) => opts[o]),
      selected: r.selected,
      correctIndex: fb.correctIndex,
      isCorrect: fb.isCorrect,
      flagged: r.flagged === 1,
      timeMs: r.time_ms,
      explanation: r.explanation,
      whyNot: fb.whyNot,
      basis: r.basis,
    };
  });

  const byDomain = new Map<number, DomainResult>();
  for (const q of questions) {
    // Study sessions can end early: only score what was actually attempted.
    if (a.mode === "study" && q.selected === null) continue;
    const d = byDomain.get(q.domainId) ?? { domainId: q.domainId, correct: 0, total: 0 };
    d.total++;
    if (q.isCorrect) d.correct++;
    byDomain.set(q.domainId, d);
  }

  const answered = questions.filter((q) => q.selected !== null).length;
  const correct = a.correct ?? questions.filter((q) => q.isCorrect).length;
  const denominator = a.mode === "exam" ? a.total : answered;
  const scaled = estimateScaled(correct, denominator);

  let previousExam: ResultsData["previousExam"] = null;
  if (a.mode === "exam") {
    const prev = getDb()
      .prepare(
        `SELECT id, correct, total FROM attempts
          WHERE user_id = ? AND mode = 'exam' AND status = 'submitted' AND id < ? AND total = ?
          ORDER BY id DESC LIMIT 1`,
      )
      .get(userId, a.id, a.total) as { id: number; correct: number; total: number } | undefined;
    if (prev) previousExam = { id: prev.id, scaled: estimateScaled(prev.correct, prev.total) };
  }

  const finished = a.finished_at ?? a.started_at;
  return {
    id: a.id,
    mode: a.mode,
    title: a.title,
    status: a.status,
    startedAt: a.started_at,
    finishedAt: a.finished_at,
    durationMs: a.mode === "study" ? a.active_ms : finished - a.started_at,
    timeLimitMs: a.time_limit_ms,
    total: a.total,
    answered,
    correct,
    scaled,
    passed: isPassing(scaled),
    domains: DOMAINS.map((d) => byDomain.get(d.id)).filter((x): x is DomainResult => !!x),
    questions,
    scenarios: scenariosFor(rows.map((r) => r.scenario_id)),
    previousExam,
  };
}
