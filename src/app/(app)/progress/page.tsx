import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { DomainStrip, MasteryMap } from "@/components/mastery";
import { TrendChart } from "@/components/trend-chart";
import { EXAM } from "@/data/exam-meta";
import { settleExpiredExams } from "@/lib/attempts";
import { requireUser } from "@/lib/guard";
import { formatDateTime, formatDuration, pct } from "@/lib/shared";
import { getDashboardStats } from "@/lib/stats";

export const metadata: Metadata = { title: "Progress" };

export default async function ProgressPage() {
  const user = await requireUser();
  settleExpiredExams(user.id);
  const s = getDashboardStats(user.id);
  const exams = s.history.filter((h) => h.mode === "exam" && h.status === "submitted").slice().reverse();
  const finished = s.history.filter((h) => h.status === "submitted");

  if (s.totalAnswered === 0) {
    return (
      <div className="container page">
        <div className="page-head">
          <h1 className="h1">Progress</h1>
          <p>See which exam areas are strong, which need work, and whether you&apos;re improving.</p>
        </div>
        <div className="card empty">
          <Icon name="chart" size={28} />
          <div className="stack-s">
            <h2 className="h3">Nothing to show yet</h2>
            <p className="muted">Answer a few questions and your results appear here, grouped by exam domain and task statement.</p>
            <div>
              <Link className="btn btn--primary" href="/study">
                Start a study session
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const strong = s.domains.filter((d) => d.level === "strong");
  const weak = s.domains.filter((d) => d.level === "weak");

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="h1">Progress</h1>
        <p>
          {weak.length
            ? `Weakest domain right now: ${weak.sort((a, b) => (a.accuracy ?? 0) - (b.accuracy ?? 0))[0].short}. `
            : ""}
          {strong.length ? `Strongest: ${strong.sort((a, b) => (b.accuracy ?? 0) - (a.accuracy ?? 0))[0].short}.` : "Keep practising to build a strong domain."}
        </p>
      </div>

      <section aria-labelledby="domains-h" className="stack">
        <div className="section-head">
          <h2 className="h2" id="domains-h">
            By exam domain
          </h2>
          <p>Block width shows how much of the exam each domain is worth.</p>
        </div>
        <DomainStrip domains={s.domains} />
        <p className="legend faint">
          <span className="chip chip--good">Strong</span> 80%+ <span className="chip chip--accent">Developing</span> 60–79%{" "}
          <span className="chip chip--bad">Needs work</span> under 60% · needs at least 3 answers to be rated.
        </p>
      </section>

      {s.trend.length >= 2 ? (
        <section aria-labelledby="trend-h" className="card stack">
          <h2 className="h3" id="trend-h">
            Accuracy over time
          </h2>
          <TrendChart points={s.trend} />
        </section>
      ) : null}

      {exams.length ? (
        <section aria-labelledby="exams-h" className="card stack">
          <h2 className="h3" id="exams-h">
            Practice exam scores
          </h2>
          <ol className="exam-bars">
            {exams.map((e, i) => (
              <li key={e.id}>
                <Link href={`/results/${e.id}`} className="exam-bars__row">
                  <span className="faint tnum">#{i + 1}</span>
                  <span className="exam-bars__track" role="img" aria-label={`Estimated score ${e.scaled} of ${EXAM.scaledMax}`}>
                    <span
                      className={`exam-bars__fill${(e.scaled ?? 0) >= EXAM.passScaled ? " is-pass" : ""}`}
                      style={{ width: `${(((e.scaled ?? 0) - EXAM.scaledMin) / (EXAM.scaledMax - EXAM.scaledMin)) * 100}%` }}
                    />
                    <span className="exam-bars__pass" style={{ left: `${((EXAM.passScaled - EXAM.scaledMin) / (EXAM.scaledMax - EXAM.scaledMin)) * 100}%` }} />
                  </span>
                  <span className="tnum exam-bars__val">{e.scaled}</span>
                  <span className="faint exam-bars__date">{formatDateTime(e.finishedAt ?? e.startedAt)}</span>
                </Link>
              </li>
            ))}
          </ol>
          <p className="faint" style={{ fontSize: "0.88rem" }}>
            Estimated scaled scores out of {EXAM.scaledMax}; the marker is the {EXAM.passScaled} pass mark. {EXAM.questions}-question and shorter exams are scored the same way.
          </p>
        </section>
      ) : null}

      <section aria-labelledby="map-h" className="stack">
        <div className="section-head">
          <h2 className="h2" id="map-h">
            Topic map
          </h2>
          <p>Every task statement from the exam guide, with your accuracy and trend.</p>
        </div>
        <MasteryMap domains={s.domains} />
      </section>

      <section aria-labelledby="hist-h" className="card stack">
        <h2 className="h3" id="hist-h">
          Session history
        </h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">When</th>
                <th scope="col">Session</th>
                <th scope="col" className="num">
                  Answered
                </th>
                <th scope="col" className="num">
                  Result
                </th>
                <th scope="col" className="num">
                  Time
                </th>
                <th scope="col">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {finished.map((h) => (
                <tr key={h.id}>
                  <td className="tnum">{formatDateTime(h.finishedAt ?? h.startedAt)}</td>
                  <td>
                    <span className={h.mode === "exam" ? "chip chip--accent" : "chip"}>{h.mode === "exam" ? "Exam" : "Study"}</span> {h.title}
                  </td>
                  <td className="num tnum">
                    {h.answered}/{h.total}
                  </td>
                  <td className="num tnum">{h.mode === "exam" ? `${h.scaled} · ${pct(h.accuracy)}` : pct(h.accuracy)}</td>
                  <td className="num tnum">{formatDuration(h.durationMs)}</td>
                  <td>
                    <Link href={`/results/${h.id}`}>Review</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
