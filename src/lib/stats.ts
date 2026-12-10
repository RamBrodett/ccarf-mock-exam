import "server-only";
import { DOMAINS, TASKS } from "@/data/exam-meta";
import { getDb } from "./db";
import { estimateScaled, levelFor, type Level, type Mode } from "./shared";

export interface AreaStat {
  answered: number;
  correct: number;
  accuracy: number | null;
  /** Accuracy over the most recent answers vs. the ones before them (null if not enough data). */
  recent: number | null;
  earlier: number | null;
  /** recent − earlier, in percentage points (positive = improving). */
  trend: number | null;
  level: Level;
  /** Unique questions seen vs. available — "how much of the bank have I covered". */
  seen: number;
  available: number;
}

export interface TaskStat extends AreaStat {
  id: string;
  title: string;
  domainId: number;
}

export interface DomainStat extends AreaStat {
  id: number;
  name: string;
  short: string;
  weight: number;
  tasks: TaskStat[];
}

export interface HistoryItem {
  id: number;
  mode: Mode;
  title: string;
  status: "in_progress" | "submitted";
  startedAt: number;
  finishedAt: number | null;
  total: number;
  answered: number;
  correct: number;
  accuracy: number | null;
  scaled: number | null;
  durationMs: number;
}

export interface DashboardStats {
  totalAnswered: number;
  totalCorrect: number;
  accuracy: number | null;
  sessions: number;
  examsTaken: number;
  bestExamScaled: number | null;
  lastExamScaled: number | null;
  /** Weighted by the official domain weights; domains with no data are left out of the weighting. */
  readiness: number | null;
  readinessCoverage: number; // how many of the 5 domains have data
  domains: DomainStat[];
  history: HistoryItem[];
  resumable: { id: number; mode: Mode; title: string; answered: number; total: number } | null;
  /** Accuracy per day over recent activity, for the trend sparkline. */
  trend: { label: string; accuracy: number; answered: number }[];
  focus: TaskStat[];
  bankSize: number;
  seenQuestions: number;
}

interface AnswerRow {
  task_id: string;
  domain_id: number;
  question_id: string;
  is_correct: number;
  at: number;
}

const RECENT_N = 8;

function areaFrom(rows: AnswerRow[], available: number): AreaStat {
  // rows are oldest → newest
  const answered = rows.length;
  const correct = rows.reduce((s, r) => s + r.is_correct, 0);
  const accuracy = answered ? correct / answered : null;
  let recent: number | null = null;
  let earlier: number | null = null;
  let trend: number | null = null;
  if (answered >= RECENT_N + 3) {
    const recentRows = rows.slice(-RECENT_N);
    const earlierRows = rows.slice(0, -RECENT_N);
    recent = recentRows.reduce((s, r) => s + r.is_correct, 0) / recentRows.length;
    earlier = earlierRows.reduce((s, r) => s + r.is_correct, 0) / earlierRows.length;
    trend = (recent - earlier) * 100;
  }
  return {
    answered,
    correct,
    accuracy,
    recent,
    earlier,
    trend,
    level: levelFor(answered, accuracy),
    seen: new Set(rows.map((r) => r.question_id)).size,
    available,
  };
}

export function getDashboardStats(userId: number): DashboardStats {
  const db = getDb();

  const rows = db
    .prepare(
      `SELECT q.task_id, q.domain_id, aq.question_id, aq.is_correct,
              COALESCE(aq.answered_at, a.finished_at, a.started_at) AS at
         FROM attempt_questions aq
         JOIN attempts a ON a.id = aq.attempt_id
         JOIN questions q ON q.id = aq.question_id
        WHERE a.user_id = ? AND aq.selected IS NOT NULL AND aq.is_correct IS NOT NULL
        ORDER BY at, aq.attempt_id, aq.position`,
    )
    .all(userId) as AnswerRow[];

  const avail = db.prepare("SELECT task_id, domain_id, COUNT(*) AS n FROM questions GROUP BY task_id, domain_id").all() as {
    task_id: string;
    domain_id: number;
    n: number;
  }[];
  const availByTask = new Map(avail.map((r) => [r.task_id, r.n]));
  const availByDomain = new Map<number, number>();
  for (const r of avail) availByDomain.set(r.domain_id, (availByDomain.get(r.domain_id) ?? 0) + r.n);

  const domains: DomainStat[] = DOMAINS.map((d) => {
    const dRows = rows.filter((r) => r.domain_id === d.id);
    const tasks: TaskStat[] = TASKS.filter((t) => t.domain === d.id).map((t) => ({
      id: t.id,
      title: t.title,
      domainId: d.id,
      ...areaFrom(
        dRows.filter((r) => r.task_id === t.id),
        availByTask.get(t.id) ?? 0,
      ),
    }));
    return { id: d.id, name: d.name, short: d.short, weight: d.weight, ...areaFrom(dRows, availByDomain.get(d.id) ?? 0), tasks };
  });

  // Weighted readiness: sum(weight × accuracy) / sum(weight) over domains that have any answers.
  const withData = domains.filter((d) => d.accuracy !== null);
  const wSum = withData.reduce((s, d) => s + d.weight, 0);
  const readiness = wSum ? withData.reduce((s, d) => s + d.weight * (d.accuracy as number), 0) / wSum : null;

  // History
  const attempts = db
    .prepare(
      `SELECT a.id, a.mode, a.title, a.status, a.started_at, a.finished_at, a.total, a.correct, a.active_ms,
              (SELECT COUNT(*) FROM attempt_questions x WHERE x.attempt_id = a.id AND x.selected IS NOT NULL) AS answered
         FROM attempts a WHERE a.user_id = ? ORDER BY a.started_at DESC`,
    )
    .all(userId) as {
    id: number;
    mode: Mode;
    title: string;
    status: "in_progress" | "submitted";
    started_at: number;
    finished_at: number | null;
    total: number;
    correct: number | null;
    active_ms: number;
    answered: number;
  }[];

  const history: HistoryItem[] = attempts.map((a) => {
    const denom = a.mode === "exam" ? a.total : a.answered;
    return {
      id: a.id,
      mode: a.mode,
      title: a.title,
      status: a.status,
      startedAt: a.started_at,
      finishedAt: a.finished_at,
      total: a.total,
      answered: a.answered,
      correct: a.correct ?? 0,
      accuracy: a.status === "submitted" && denom > 0 ? (a.correct ?? 0) / denom : null,
      scaled: a.mode === "exam" && a.status === "submitted" ? estimateScaled(a.correct ?? 0, a.total) : null,
      durationMs: a.mode === "study" ? a.active_ms : (a.finished_at ?? a.started_at) - a.started_at,
    };
  });

  const submittedExams = history.filter((h) => h.mode === "exam" && h.status === "submitted");
  const open = attempts.find((a) => a.status === "in_progress");

  // Daily accuracy for the trend line (last 14 active days).
  const byDay = new Map<string, { c: number; n: number }>();
  for (const r of rows) {
    const key = new Date(r.at).toISOString().slice(0, 10);
    const e = byDay.get(key) ?? { c: 0, n: 0 };
    e.c += r.is_correct;
    e.n += 1;
    byDay.set(key, e);
  }
  const trend = [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([day, e]) => ({
      label: new Date(day + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
      accuracy: e.c / e.n,
      answered: e.n,
    }));

  const allTasks = domains.flatMap((d) => d.tasks);
  const focus = allTasks
    .filter((t) => t.answered >= 2 && (t.accuracy ?? 1) < 0.7)
    .sort((a, b) => (a.accuracy ?? 1) - (b.accuracy ?? 1))
    .slice(0, 4);

  const bank = (db.prepare("SELECT COUNT(*) AS n FROM questions").get() as { n: number }).n;
  const totalCorrect = rows.reduce((s, r) => s + r.is_correct, 0);

  return {
    totalAnswered: rows.length,
    totalCorrect,
    accuracy: rows.length ? totalCorrect / rows.length : null,
    sessions: attempts.filter((a) => a.status === "submitted").length,
    examsTaken: submittedExams.length,
    bestExamScaled: submittedExams.length ? Math.max(...submittedExams.map((e) => e.scaled as number)) : null,
    lastExamScaled: submittedExams.length ? (submittedExams[0].scaled as number) : null,
    readiness,
    readinessCoverage: withData.length,
    domains,
    history,
    resumable: open ? { id: open.id, mode: open.mode, title: open.title, answered: open.answered, total: open.total } : null,
    trend,
    focus,
    bankSize: bank,
    seenQuestions: new Set(rows.map((r) => r.question_id)).size,
  };
}
