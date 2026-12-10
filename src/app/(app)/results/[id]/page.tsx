import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icon } from "@/components/icons";
import { Meter } from "@/components/mastery";
import { ResultsReview } from "@/components/results-review";
import { SubmitButton } from "@/components/submit-button";
import { domainById, EXAM } from "@/data/exam-meta";
import { startExam, startStudy } from "@/lib/attempt-actions";
import { getResults, getRunnerAttempt } from "@/lib/attempts";
import { requireUser } from "@/lib/guard";
import { formatDateTime, formatDuration, levelFor, LEVEL_LABEL, PASS_FRACTION, pct } from "@/lib/shared";

export const metadata: Metadata = { title: "Results" };

export default async function ResultsPage({ params }: PageProps<"/results/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const attemptId = Number(id);
  if (!Number.isInteger(attemptId)) notFound();

  // Opening results for an exam whose clock ran out grades it first.
  getRunnerAttempt(user.id, attemptId);
  const r = getResults(user.id, attemptId);
  if (!r) {
    const a = getRunnerAttempt(user.id, attemptId);
    if (a && a !== "submitted") redirect(`/${a.mode}/${attemptId}`);
    notFound();
  }

  const isExam = r.mode === "exam";
  const denominator = isExam ? r.total : r.answered;
  const accuracy = denominator ? r.correct / denominator : 0;
  const unanswered = isExam ? r.total - r.answered : 0;
  const delta = r.previousExam ? r.scaled - r.previousExam.scaled : null;

  const rated = r.domains
    .filter((d) => d.total >= 2)
    .map((d) => ({ ...d, acc: d.correct / d.total, domain: domainById(d.domainId) }))
    .sort((a, b) => a.acc - b.acc);
  const weakest = rated.find((d) => d.acc < 0.7);

  return (
    <div className="container page">
      <div className="page-head">
        <p className="faint">{formatDateTime(r.finishedAt ?? r.startedAt)}</p>
        <h1 className="h1">{isExam ? "Exam results" : "Session results"}</h1>
        <p>{r.title}</p>
      </div>

      <section className="card score" aria-labelledby="score-h">
        <h2 className="sr-only" id="score-h">
          Score
        </h2>
        {isExam ? (
          <div className={`score__verdict ${r.passed ? "is-pass" : "is-fail"}`}>
            <div className="score__num tnum">{r.scaled}</div>
            <div className="stack-s">
              <p className="score__label">Estimated score out of {EXAM.scaledMax}</p>
              <p className="score__outcome">
                <Icon name={r.passed ? "check" : "info"} size={18} />
                {r.passed ? `Above the ${EXAM.passScaled} pass mark` : `${EXAM.passScaled - r.scaled} points below the ${EXAM.passScaled} pass mark`}
              </p>
              {delta !== null ? (
                <p className="faint">
                  {delta === 0 ? "Same as" : delta > 0 ? `Up ${delta} from` : `Down ${Math.abs(delta)} from`} your previous {r.total}-question exam
                  ({r.previousExam!.scaled}).
                </p>
              ) : null}
            </div>
          </div>
        ) : (
          <div className="score__verdict">
            <div className="score__num tnum">{pct(accuracy)}</div>
            <div className="stack-s">
              <p className="score__label">Correct in this session</p>
              <p className="score__outcome">
                {LEVEL_LABEL[levelFor(r.answered, accuracy)]} · {r.correct} of {r.answered} answered
              </p>
            </div>
          </div>
        )}

        <dl className="score__facts">
          <div>
            <dt>Correct</dt>
            <dd className="tnum">
              {r.correct} / {denominator}
            </dd>
          </div>
          <div>
            <dt>Accuracy</dt>
            <dd className="tnum">{pct(accuracy)}</dd>
          </div>
          {isExam ? (
            <div>
              <dt>Unanswered</dt>
              <dd className="tnum">{unanswered}</dd>
            </div>
          ) : null}
          <div>
            <dt>{isExam ? "Time used" : "Time answering"}</dt>
            <dd className="tnum">
              {formatDuration(r.durationMs)}
              {isExam && r.timeLimitMs ? <span className="faint"> / {formatDuration(r.timeLimitMs)}</span> : null}
            </dd>
          </div>
        </dl>
        {isExam ? (
          <p className="faint" style={{ fontSize: "0.88rem" }}>
            The real exam reports pass or fail from a scaled score. This estimate maps percent correct onto {EXAM.scaledMin}–{EXAM.scaledMax}, so treat it as
            a guide, not a prediction.
          </p>
        ) : null}
      </section>

      <section aria-labelledby="dom-h" className="stack">
        <div className="section-head">
          <h2 className="h2" id="dom-h">
            By domain
          </h2>
          <p>Where this {isExam ? "exam" : "session"} went well and where it didn&apos;t.</p>
        </div>
        <div className="card stack" style={{ gap: "var(--space-4)" }}>
          {r.domains.map((d) => {
            const dom = domainById(d.domainId);
            const acc = d.total ? d.correct / d.total : 0;
            return (
              <div key={d.domainId} className="dres">
                <div className="dres__name">
                  <span>
                    Domain {dom.id}: {dom.short}
                  </span>
                  <span className="faint">{dom.weight}% of exam</span>
                </div>
                <Meter value={acc} label={dom.short} showPass />
                <div className="dres__val tnum">
                  {d.correct}/{d.total} <span className="faint">· {pct(acc)}</span>
                </div>
              </div>
            );
          })}
          <p className="faint" style={{ fontSize: "0.85rem" }}>
            The marker is the ≈{Math.round(PASS_FRACTION * 100)}% accuracy that would reach the {EXAM.passScaled} pass mark.
          </p>
        </div>
      </section>

      <section className="card stack" aria-labelledby="next-h">
        <h2 className="h3" id="next-h">
          What to do next
        </h2>
        {weakest ? (
          <p className="muted">
            Your lowest area here was <strong>Domain {weakest.domain.id}: {weakest.domain.short}</strong> ({pct(weakest.acc)}). A focused study session
            on it will help the most.
          </p>
        ) : (
          <p className="muted">Nothing stood out as weak. Keep going with new questions to cover more of the exam guide.</p>
        )}
        <div className="row">
          {weakest ? (
            <form action={startStudy}>
              <input type="hidden" name="focus" value={weakest.domain.id} />
              <input type="hidden" name="count" value="10" />
              <SubmitButton pendingLabel="Preparing questions…">Study {weakest.domain.short}</SubmitButton>
            </form>
          ) : null}
          {isExam ? (
            <form action={startExam}>
              <input type="hidden" name="count" value={r.total} />
              <SubmitButton className="btn" pendingLabel="Building your exam…">
                Take another {r.total}-question exam
              </SubmitButton>
            </form>
          ) : (
            <Link className="btn" href="/study">
              New study session
            </Link>
          )}
          <Link className="btn btn--ghost" href="/progress">
            See my progress
          </Link>
        </div>
      </section>

      <ResultsReview data={r} />
    </div>
  );
}
