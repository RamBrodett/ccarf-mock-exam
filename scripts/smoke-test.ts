/**
 * npm run test:smoke
 *
 * Headless checks of the rules that matter most, run against a throwaway SQLite file:
 *   usernames are unique · passwords are hashed · exam mode never exposes answers ·
 *   grading and scoring are correct · study mode reveals feedback only after answering ·
 *   expired exams auto-submit · stats reflect answers.
 *
 * Run with the react-server condition so `server-only` imports resolve (see package.json).
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "ccarf-smoke-")), "test.db");
process.env.DATABASE_PATH = tmp;

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "  ✓" : "  ✗"} ${name}${!ok && detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
}

async function main() {
  const { getDb } = await import("../src/lib/db");
  const { hashPassword, verifyPassword } = await import("../src/lib/password");
  const A = await import("../src/lib/attempts");
  const { getDashboardStats } = await import("../src/lib/stats");
  const { estimateScaled, PASS_FRACTION } = await import("../src/lib/shared");
  const { allocateByWeight } = await import("../src/data/exam-meta");

  const db = getDb();
  console.log("\nSeeding");
  check("question bank seeded", (db.prepare("SELECT COUNT(*) n FROM questions").get() as { n: number }).n >= 150);
  check("all 30 task statements have questions", (db.prepare("SELECT COUNT(DISTINCT task_id) n FROM questions").get() as { n: number }).n === 30);

  console.log("\nAccounts");
  const hash = await hashPassword("correct horse battery");
  check("password is not stored in plain text", !hash.includes("correct horse") && hash.startsWith("scrypt$"));
  check("correct password verifies", await verifyPassword("correct horse battery", hash));
  check("wrong password is rejected", !(await verifyPassword("wrong", hash)));
  check("hashing is salted (same password → different hash)", hash !== (await hashPassword("correct horse battery")));
  const ins = db.prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)");
  const uid = Number(ins.run("Ada", hash, Date.now()).lastInsertRowid);
  let dup = "";
  try {
    ins.run("ada", hash, Date.now());
  } catch (e) {
    dup = (e as { code?: string }).code ?? "";
  }
  check("duplicate username rejected, case-insensitively", dup === "SQLITE_CONSTRAINT_UNIQUE", dup);
  const other = Number(ins.run("grace", hash, Date.now()).lastInsertRowid);

  console.log("\nExam mode");
  check("60-question exam splits 16/11/12/12/9 by weight", JSON.stringify(Object.values(allocateByWeight(60))) === "[16,11,12,12,9]");
  const examId = A.createAttempt(uid, "exam", { count: 60 });
  const examRows = db.prepare("SELECT q.domain_id d, COUNT(*) n FROM attempt_questions aq JOIN questions q ON q.id=aq.question_id WHERE aq.attempt_id=? GROUP BY q.domain_id ORDER BY d").all(examId) as { d: number; n: number }[];
  check("exam draws questions in domain proportions", JSON.stringify(examRows.map((r) => r.n)) === "[16,11,12,12,9]", JSON.stringify(examRows));
  const rt = A.getRunnerAttempt(uid, examId);
  if (rt === null || rt === "submitted") throw new Error("exam should be in progress");
  check("exam has a 120-minute deadline", rt.deadline !== null && Math.abs(rt.deadline - rt.serverNow - 120 * 60_000) < 5000);
  const json = JSON.stringify(rt);
  check("exam payload contains no feedback / explanations / answers", rt.questions.every((q) => q.feedback === null) && !/"explanation"|"whyNot"|"correctIndex"|"answer"/.test(json));
  check("another user cannot open this attempt", A.getRunnerAttempt(other, examId) === null);

  // Answer: 40 correct, 10 wrong, 10 unanswered.
  const truth = db.prepare("SELECT aq.question_id id, aq.option_order oo, q.answer a FROM attempt_questions aq JOIN questions q ON q.id=aq.question_id WHERE aq.attempt_id=? ORDER BY aq.position").all(examId) as { id: string; oo: string; a: number }[];
  const answers = truth.map((t, i) => {
    const order = JSON.parse(t.oo) as number[];
    const correctDisplay = order.indexOf(t.a);
    if (i < 40) return { questionId: t.id, displayIndex: correctDisplay, flagged: i % 10 === 0 };
    if (i < 50) return { questionId: t.id, displayIndex: (correctDisplay + 1) % 4, flagged: false };
    return { questionId: t.id, displayIndex: null, flagged: false };
  });
  A.saveExamAnswer(uid, examId, answers[0]);
  A.submitExam(uid, examId, answers);
  A.submitExam(uid, examId, answers); // idempotent
  const res = A.getResults(uid, examId)!;
  check("score counts correct answers (40/60)", res.correct === 40, `got ${res.correct}`);
  check("scaled score is estimated from percent correct", res.scaled === estimateScaled(40, 60) && res.scaled === 700, String(res.scaled));
  check("700 is below the 720 pass mark", res.passed === false && PASS_FRACTION > 0.68 && PASS_FRACTION < 0.7);
  check("10 wrong + 10 unanswered are listed as mistakes", res.questions.filter((q) => !q.isCorrect).length === 20);
  check("unanswered questions are not marked as selected", res.questions.filter((q) => q.selected === null).length === 10);
  check("results include correct answers and reasons", res.questions.every((q) => q.explanation.length > 0 && q.correctIndex >= 0));
  check("submitted exam can't be changed afterwards", (() => { try { A.saveExamAnswer(uid, examId, answers[1]); return false; } catch { return true; } })());
  check("opening a submitted exam reports 'submitted'", A.getRunnerAttempt(uid, examId) === "submitted");

  console.log("\nExam timer expiry");
  const lateId = A.createAttempt(uid, "exam", { count: 20 });
  db.prepare("UPDATE attempts SET started_at = ? WHERE id = ?").run(Date.now() - 41 * 60_000, lateId); // 40-min exam, 41 min ago
  check("expired exam is auto-submitted when opened", A.getRunnerAttempt(uid, lateId) === "submitted");
  const late = A.getResults(uid, lateId)!;
  check("auto-submitted exam scores 0 with everything unanswered", late.correct === 0 && late.answered === 0);

  console.log("\nStudy mode");
  const sid = A.createAttempt(uid, "study", { count: 10, focus: 3 });
  const s0 = A.getRunnerAttempt(uid, sid);
  if (s0 === null || s0 === "submitted") throw new Error("study should be in progress");
  check("study session is domain-focused", s0.questions.every((q) => q.domainId === 3) && s0.deadline === null);
  check("no feedback is sent before answering", s0.questions.every((q) => q.feedback === null) && !/"explanation"|"whyNot"/.test(JSON.stringify(s0)));
  const q0 = s0.questions[0];
  const orderRow = db.prepare("SELECT aq.option_order oo, q.answer a FROM attempt_questions aq JOIN questions q ON q.id=aq.question_id WHERE aq.attempt_id=? AND aq.question_id=?").get(sid, q0.id) as { oo: string; a: number };
  const correctDisplay = (JSON.parse(orderRow.oo) as number[]).indexOf(orderRow.a);
  const fbRight = A.recordStudyAnswer(uid, sid, q0.id, correctDisplay, 8000);
  check("correct answer is recognised and explained", fbRight.isCorrect && fbRight.correctIndex === correctDisplay && fbRight.explanation.length > 50);
  check("each wrong option has its own reason", fbRight.whyNot.filter(Boolean).length === 3 && fbRight.whyNot[correctDisplay] === null);
  const again = A.recordStudyAnswer(uid, sid, q0.id, (correctDisplay + 1) % 4, 1000);
  check("answers are final (a retry can't change them)", again.isCorrect === true);
  const q1 = s0.questions[1];
  const row1 = db.prepare("SELECT aq.option_order oo, q.answer a FROM attempt_questions aq JOIN questions q ON q.id=aq.question_id WHERE aq.attempt_id=? AND aq.question_id=?").get(sid, q1.id) as { oo: string; a: number };
  const c1 = (JSON.parse(row1.oo) as number[]).indexOf(row1.a);
  const fbWrong = A.recordStudyAnswer(uid, sid, q1.id, (c1 + 1) % 4, 4000);
  check("wrong answer is flagged with the right answer revealed", !fbWrong.isCorrect && fbWrong.correctIndex === c1);
  const s1 = A.getRunnerAttempt(uid, sid);
  if (s1 === null || s1 === "submitted") throw new Error("still in progress");
  check("answered questions reload with feedback; others stay hidden", s1.questions[0].feedback !== null && s1.questions[1].feedback !== null && s1.questions[2].feedback === null);
  check("study time accumulates only from answering time (8s + 4s)", s1.activeMs === 12000, String(s1.activeMs));
  A.finishStudy(uid, sid);
  const sres = A.getResults(uid, sid)!;
  check("early-ended study session scores only what was answered", sres.answered === 2 && sres.correct === 1 && sres.domains.reduce((n, d) => n + d.total, 0) === 2);
  const empty = A.createAttempt(uid, "study", { count: 5 });
  check("a study session with no answers is discarded", A.finishStudy(uid, empty).discarded === true && A.getRunnerAttempt(uid, empty) === null);

  console.log("\nProgress statistics");
  const st = getDashboardStats(uid);
  check("answers from exams and study both count", st.totalAnswered === 50 + 2, String(st.totalAnswered));
  check("domain stats sum to total answered", st.domains.reduce((n, d) => n + d.answered, 0) === st.totalAnswered);
  check("exam history records the scaled score", st.history.some((h) => h.mode === "exam" && h.scaled === 700));
  check("another user's stats start empty", getDashboardStats(other).totalAnswered === 0);
  const weak = A.weakestTasks(uid, 6);
  check("weak-spot ranking returns 6 distinct tasks", weak.length === 6 && new Set(weak).size === 6);
  const weakId = A.createAttempt(uid, "study", { count: 10, focus: "weak" });
  check("weak-spot session builds 10 questions", (db.prepare("SELECT COUNT(*) n FROM attempt_questions WHERE attempt_id=?").get(weakId) as { n: number }).n === 10);

  console.log("\nRe-seeding keeps progress");
  const { seedDatabase } = await import("../src/lib/seed");
  const before = (db.prepare("SELECT COUNT(*) n FROM attempt_questions").get() as { n: number }).n;
  seedDatabase(db, { force: true });
  check("forced re-seed leaves user progress intact", (db.prepare("SELECT COUNT(*) n FROM attempt_questions").get() as { n: number }).n === before);

  db.close();
  fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
  console.log(failures ? `\n${failures} check(s) FAILED\n` : "\nAll checks passed\n");
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
