import type { Metadata } from "next";
import Link from "next/link";
import { DomainStrip, Meter } from "@/components/mastery";
import { Icon } from "@/components/icons";
import { SubmitButton } from "@/components/submit-button";
import { EXAM } from "@/data/exam-meta";
import { settleExpiredExams } from "@/lib/attempts";
import { startStudy } from "@/lib/attempt-actions";
import { requireUser } from "@/lib/guard";
import { formatDate, formatDuration, PASS_FRACTION, pct } from "@/lib/shared";
import { getDashboardStats } from "@/lib/stats";

export const metadata: Metadata = { title: "Home" };

export default async function DashboardPage() {
  const user = await requireUser();
  settleExpiredExams(user.id);
  const s = getDashboardStats(user.id);
  const fresh = s.totalAnswered === 0;
  const recent = s.history.filter((h) => h.status === "submitted").slice(0, 5);

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="h1">Hi, {user.username}</h1>
        <p>
          {fresh
            ? "Start in study mode to learn the patterns the exam tests, then sit a full practice exam when you feel ready."
            : `You've answered ${s.totalAnswered} questions across ${s.sessions} ${s.sessions === 1 ? "session" : "sessions"}. Here's where you stand.`}
        </p>
      </div>

      {s.resumable ? (
        <div className="banner banner--accent" role="status">
          <Icon name={s.resumable.mode === "exam" ? "exam" : "study"} />
          <div className="stack-s" style={{ flex: 1 }}>
            <p>
              <strong>{s.resumable.title}</strong> is still open — {s.resumable.answered} of {s.resumable.total} answered.
            </p>
            <div>
              <Link className="btn btn--primary btn--sm" href={`/${s.resumable.mode}/${s.resumable.id}`}>
                Resume {s.resumable.mode === "exam" ? "exam" : "session"}
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      <section aria-label="Start practising" className="grid-2">
        <article className="card mode mode--study">
          <div className="mode__icon">
            <Icon name="study" size={26} />
          </div>
          <h2 className="h2">Study mode</h2>
          <p className="muted">
            Answer at your own pace. After every question you see the correct answer and why each option is right or wrong. The timer pauses until you
            move on.
          </p>
          <Link className="btn btn--primary btn--lg" href="/study">
            Start studying
            <Icon name="arrow-right" />
          </Link>
        </article>
        <article className="card mode mode--exam">
          <div className="mode__icon">
            <Icon name="exam" size={26} />
          </div>
          <h2 className="h2">Practice exam</h2>
          <p className="muted">
            {EXAM.questions} questions in {EXAM.minutes} minutes with one running clock and no hints. Your score, mistakes and correct answers appear
            only after you submit.
          </p>
          <Link className="btn btn--lg" href="/exam">
            Set up an exam
            <Icon name="arrow-right" />
          </Link>
        </article>
      </section>

      <section aria-labelledby="snap" className="stack">
        <div className="section-head">
          <h2 className="h2" id="snap">
            Your progress
          </h2>
          <Link href="/progress">See full breakdown</Link>
        </div>

        <div className="stats">
          <div className="card card--tight stat">
            <p className="stat__label">Readiness</p>
            <p className="stat__value tnum">{s.readiness === null ? "–" : pct(s.readiness)}</p>
            <Meter value={s.readiness} label="Readiness" showPass />
            <p className="stat__sub">
              {s.readiness === null
                ? "Answer a few questions to see this."
                : `Weighted by exam domain weights. Pass line ≈ ${Math.round(PASS_FRACTION * 100)}%.${s.readinessCoverage < 5 ? ` Based on ${s.readinessCoverage} of 5 domains so far.` : ""}`}
            </p>
          </div>
          <div className="card card--tight stat">
            <p className="stat__label">Questions answered</p>
            <p className="stat__value tnum">{s.totalAnswered}</p>
            <p className="stat__sub">
              {s.accuracy === null ? "No answers yet." : `${pct(s.accuracy)} correct · ${s.seenQuestions} of ${s.bankSize} questions seen`}
            </p>
          </div>
          <div className="card card--tight stat">
            <p className="stat__label">Practice exams</p>
            <p className="stat__value tnum">{s.examsTaken}</p>
            <p className="stat__sub">
              {s.examsTaken === 0
                ? "None taken yet."
                : `Best estimate ${s.bestExamScaled} · latest ${s.lastExamScaled} (pass is ${EXAM.passScaled})`}
            </p>
          </div>
        </div>

        {fresh ? (
          <div className="card empty">
            <Icon name="chart" size={28} />
            <div className="stack-s">
              <h3 className="h3">Your strengths and weak spots will appear here</h3>
              <p className="muted">Finish a short study session and each exam domain starts to show how well you know it.</p>
            </div>
          </div>
        ) : (
          <DomainStrip domains={s.domains} />
        )}
      </section>

      {!fresh ? (
        <section aria-labelledby="focus" className="grid-2">
          <div className="card stack">
            <h2 className="h3" id="focus">
              Where to focus next
            </h2>
            {s.focus.length ? (
              <>
                <ul className="focus-list">
                  {s.focus.map((t) => (
                    <li key={t.id}>
                      <span className="task__id tnum">{t.id}</span>
                      <span>{t.title}</span>
                      <span className="tnum faint">{pct(t.accuracy)}</span>
                    </li>
                  ))}
                </ul>
                <form action={startStudy}>
                  <input type="hidden" name="focus" value="weak" />
                  <input type="hidden" name="count" value="10" />
                  <SubmitButton pendingLabel="Preparing questions…">Study my weak spots</SubmitButton>
                </form>
              </>
            ) : (
              <p className="muted">
                Nothing is below 70% yet. Keep covering new topics — a topic needs at least 2 answers before it can be called a weak spot.
              </p>
            )}
          </div>

          <div className="card stack">
            <h2 className="h3">Recent sessions</h2>
            {recent.length ? (
              <ul className="history">
                {recent.map((h) => (
                  <li key={h.id}>
                    <Link href={`/results/${h.id}`} className="history__row">
                      <span className={h.mode === "exam" ? "chip chip--accent" : "chip"}>{h.mode === "exam" ? "Exam" : "Study"}</span>
                      <span className="history__title">
                        {h.title}
                        <span className="faint"> · {formatDate(h.finishedAt ?? h.startedAt)}</span>
                      </span>
                      <span className="tnum history__score">
                        {h.mode === "exam" ? `${h.scaled}` : pct(h.accuracy)}
                        <span className="faint"> · {formatDuration(h.durationMs)}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Finished sessions appear here.</p>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
}
