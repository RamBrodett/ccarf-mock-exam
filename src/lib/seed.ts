import { createHash } from "node:crypto";
import type Database from "better-sqlite3";
import { DOMAINS, SCENARIOS, TASKS } from "../data/exam-meta";
import { allQuestions } from "../data/questions";

/** Hash of everything we seed, so we only re-seed when the bank actually changed. */
export function bankHash(): string {
  return createHash("sha256")
    .update(JSON.stringify({ DOMAINS, SCENARIOS, TASKS, allQuestions }))
    .digest("hex");
}

export interface SeedResult {
  seeded: boolean;
  questions: number;
  removed: number;
}

/**
 * Idempotent seeding of reference data (domains, scenarios, tasks) and the question bank.
 * Existing rows are updated in place so user progress (which references question ids) is kept.
 */
export function seedDatabase(db: Database.Database, opts: { force?: boolean } = {}): SeedResult {
  const hash = bankHash();
  const current = db.prepare("SELECT value FROM meta WHERE key = 'bank_hash'").get() as { value: string } | undefined;
  if (!opts.force && current?.value === hash) {
    const n = (db.prepare("SELECT COUNT(*) AS n FROM questions").get() as { n: number }).n;
    return { seeded: false, questions: n, removed: 0 };
  }

  const upsertDomain = db.prepare(
    `INSERT INTO domains (id, name, short_name, weight, blurb) VALUES (@id, @name, @short, @weight, @blurb)
     ON CONFLICT(id) DO UPDATE SET name=excluded.name, short_name=excluded.short_name, weight=excluded.weight, blurb=excluded.blurb`,
  );
  const upsertScenario = db.prepare(
    `INSERT INTO scenarios (id, title, description) VALUES (@id, @title, @description)
     ON CONFLICT(id) DO UPDATE SET title=excluded.title, description=excluded.description`,
  );
  const upsertTask = db.prepare(
    `INSERT INTO tasks (id, domain_id, title) VALUES (@id, @domain, @title)
     ON CONFLICT(id) DO UPDATE SET domain_id=excluded.domain_id, title=excluded.title`,
  );
  const upsertQuestion = db.prepare(
    `INSERT INTO questions (id, scenario_id, domain_id, task_id, difficulty, stem, options, answer, explanation, why_not, basis, source)
     VALUES (@id, @scenario, @domain, @task, @difficulty, @stem, @options, @answer, @explanation, @whyNot, @basis, @source)
     ON CONFLICT(id) DO UPDATE SET
       scenario_id=excluded.scenario_id, domain_id=excluded.domain_id, task_id=excluded.task_id,
       difficulty=excluded.difficulty, stem=excluded.stem, options=excluded.options, answer=excluded.answer,
       explanation=excluded.explanation, why_not=excluded.why_not, basis=excluded.basis, source=excluded.source`,
  );

  let removed = 0;
  db.transaction(() => {
    for (const d of DOMAINS) upsertDomain.run({ id: d.id, name: d.name, short: d.short, weight: d.weight, blurb: d.blurb });
    for (const s of SCENARIOS) upsertScenario.run({ id: s.id, title: s.title, description: s.description });
    for (const t of TASKS) upsertTask.run({ id: t.id, domain: t.domain, title: t.title });
    for (const q of allQuestions) {
      upsertQuestion.run({
        id: q.id,
        scenario: q.scenario,
        domain: q.domain,
        task: q.task,
        difficulty: q.difficulty,
        stem: q.stem,
        options: JSON.stringify(q.options),
        answer: q.answer,
        explanation: q.explanation,
        whyNot: JSON.stringify(q.whyNot),
        basis: q.basis,
        source: q.source,
      });
    }
    // Drop questions that left the bank, but never ones a user has already answered.
    const ids = new Set(allQuestions.map((q) => q.id));
    const stale = (db.prepare("SELECT id FROM questions").all() as { id: string }[])
      .map((r) => r.id)
      .filter((id) => !ids.has(id));
    const del = db.prepare(
      "DELETE FROM questions WHERE id = ? AND NOT EXISTS (SELECT 1 FROM attempt_questions WHERE question_id = ?)",
    );
    for (const id of stale) removed += del.run(id, id).changes;
    db.prepare("INSERT INTO meta (key, value) VALUES ('bank_hash', ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(hash);
  })();

  return { seeded: true, questions: allQuestions.length, removed };
}
