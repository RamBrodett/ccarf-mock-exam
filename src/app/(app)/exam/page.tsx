import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { allocateByWeight, DOMAINS, EXAM } from "@/data/exam-meta";
import { startExam } from "@/lib/attempt-actions";
import { settleExpiredExams } from "@/lib/attempts";
import { requireUser } from "@/lib/guard";
import { getDashboardStats } from "@/lib/stats";

export const metadata: Metadata = { title: "Practice exam" };

const LENGTHS = [
  { n: 60, label: "Full exam", note: `${EXAM.minutes} minutes — matches the real exam` },
  { n: 40, label: "Half-length", note: "80 minutes" },
  { n: 20, label: "Quick check", note: "40 minutes" },
];

export default async function ExamSetupPage() {
  const user = await requireUser();
  settleExpiredExams(user.id);
  const s = getDashboardStats(user.id);
  const open = s.resumable?.mode === "exam" ? s.resumable : null;
  const alloc = allocateByWeight(EXAM.questions);

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="h1">Practice exam</h1>
        <p>
          A timed run under exam conditions. You get no feedback until you submit, then you see your score, every mistake and the correct answers.
        </p>
      </div>

      {open ? (
        <div className="banner banner--accent" role="status">
          <Icon name="exam" />
          <div className="stack-s">
            <p>
              You have an exam in progress ({open.answered} of {open.total} answered). Its clock is still running.
            </p>
            <div>
              <Link className="btn btn--primary btn--sm" href={`/exam/${open.id}`}>
                Return to exam
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid-2" style={{ alignItems: "start" }}>
        <form action={startExam} className="card stack" style={{ gap: "var(--space-5)" }}>
          <fieldset className="fieldset">
            <legend className="h2">Choose a length</legend>
            <div className="choices choices--one">
              {LENGTHS.map((l) => (
                <label className="choice" key={l.n}>
                  <input type="radio" name="count" value={l.n} defaultChecked={l.n === 60} />
                  <span className="choice__body">
                    <span className="choice__title">
                      {l.label} · {l.n} questions
                    </span>
                    <span className="choice__text">{l.note}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <SubmitButton className="btn btn--primary btn--lg" pendingLabel="Building your exam…">
              Start exam
            </SubmitButton>
          </div>
          <p className="faint" style={{ fontSize: "0.9rem" }}>
            The clock starts the moment the exam opens and does not stop. If you leave, it keeps running.
          </p>
        </form>

        <div className="stack">
          <section className="card card--flat stack">
            <h2 className="h3">What to expect</h2>
            <ul className="ticks">
              <li>
                <Icon name="clock" size={16} />
                One continuous countdown. It auto-submits at zero.
              </li>
              <li>
                <Icon name="lock" size={16} />
                No correct answers or explanations while you work.
              </li>
              <li>
                <Icon name="flag" size={16} />
                Flag questions and jump between them with the question map. Answers save as you go.
              </li>
              <li>
                <Icon name="list" size={16} />
                Questions are drawn at random, split by the official domain weights.
              </li>
            </ul>
          </section>
          <section className="card card--flat stack">
            <h2 className="h3">Full exam by domain</h2>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Domain</th>
                  <th scope="col" className="num">
                    Weight
                  </th>
                  <th scope="col" className="num">
                    Questions
                  </th>
                </tr>
              </thead>
              <tbody>
                {DOMAINS.map((d) => (
                  <tr key={d.id}>
                    <td>{d.short}</td>
                    <td className="num tnum">{d.weight}%</td>
                    <td className="num tnum">{alloc[d.id]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="faint" style={{ fontSize: "0.88rem" }}>
              The real exam is passed at a scaled score of {EXAM.passScaled} out of {EXAM.scaledMax}. Your score here is an estimate from percent correct.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
