"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { abandonAction, autosaveExamAnswer, submitExamAction } from "@/lib/attempt-actions";
import { formatDuration, type RunnerAttempt } from "@/lib/shared";
import { Dialog } from "../dialog";
import { Icon } from "../icons";
import { OptionList, QuestionMeta, ScenarioCard, Stem } from "../question-ui";

interface Ans {
  selected: number | null;
  flagged: boolean;
}

const WARN_MS = 10 * 60_000;
const URGENT_MS = 2 * 60_000;

export function ExamRunner({ attempt }: { attempt: RunnerAttempt }) {
  const { questions } = attempt;
  const [idx, setIdx] = useState(() => {
    const firstOpen = questions.findIndex((q) => q.selected === null);
    return firstOpen === -1 ? 0 : firstOpen;
  });
  const [answers, setAnswers] = useState<Record<string, Ans>>(() =>
    Object.fromEntries(questions.map((q) => [q.id, { selected: q.selected, flagged: q.flagged }])),
  );
  // Latest answers for event handlers and the submit payload. Only ever written from handlers, never during render.
  const answersRef = useRef(answers);

  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"saved" | "saving" | "error">("saved");
  const [mapOpen, setMapOpen] = useState(false);

  /* ---- autosave: one in-flight request at a time, always in order ---- */
  const chain = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);
  const save = useCallback(
    (questionId: string, a: Ans) => {
      pending.current++;
      setSaveState("saving");
      chain.current = chain.current.then(async () => {
        let ok = false;
        try {
          ok = (await autosaveExamAnswer(attempt.id, { questionId, displayIndex: a.selected, flagged: a.flagged })).ok;
        } catch {
          ok = false;
        }
        pending.current--;
        if (!ok) setSaveState("error");
        else if (pending.current === 0) setSaveState((s) => (s === "error" ? s : "saved"));
      });
    },
    [attempt.id],
  );

  const update = useCallback(
    (qid: string, patch: Partial<Ans>) => {
      const next = { ...answersRef.current[qid], ...patch };
      answersRef.current = { ...answersRef.current, [qid]: next };
      setAnswers(answersRef.current);
      save(qid, next);
    },
    [save],
  );

  /* ---- submit ---- */
  const submittedRef = useRef(false);
  const submit = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    const payload = Object.entries(answersRef.current).map(([questionId, a]) => ({
      questionId,
      displayIndex: a.selected,
      flagged: a.flagged,
    }));
    try {
      await submitExamAction(attempt.id, payload); // redirects to results
    } catch (e) {
      // A redirect is thrown as a special error; let Next.js handle it.
      if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
      submittedRef.current = false;
      setSubmitting(false);
      setSubmitError("Couldn't submit — check your connection and try again. Your answers are saved.");
    }
  }, [attempt.id]);

  /* ---- clock: counts down to the server-issued deadline, immune to a wrong local clock ---- */
  const deadline = attempt.deadline as number;
  const [remaining, setRemaining] = useState(() => Math.max(0, deadline - attempt.serverNow));
  useEffect(() => {
    // How far the browser clock is from the server clock, measured once on mount.
    const offset = attempt.serverNow - Date.now();
    const tick = () => {
      const left = Math.max(0, deadline - (Date.now() + offset));
      setRemaining(left);
      if (left <= 0) void submit(); // time's up → submit automatically (idempotent)
    };
    const id = window.setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [deadline, attempt.serverNow, submit]);

  // Warn before the tab is closed or reloaded mid-exam (the clock keeps running regardless).
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (!submittedRef.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, []);

  const q = questions[idx];
  const a = answers[q.id];
  const answeredCount = Object.values(answers).filter((x) => x.selected !== null).length;
  const flaggedCount = Object.values(answers).filter((x) => x.flagged).length;
  const unanswered = questions.length - answeredCount;
  const isLast = idx === questions.length - 1;

  const go = useCallback((i: number) => setIdx(Math.max(0, Math.min(questions.length - 1, i))), [questions.length]);

  // Keyboard: 1-4 / A-D choose · arrows or N/P move · F flags.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      const t = e.target as HTMLElement;
      if (t.closest("textarea, select") || (t.tagName === "INPUT" && (t as HTMLInputElement).type !== "radio")) return;
      const k = e.key.toLowerCase();
      if (k.length === 1 && "1234".includes(k)) update(q.id, { selected: Number(k) - 1 });
      else if (k.length === 1 && "abcd".includes(k)) update(q.id, { selected: k.charCodeAt(0) - 97 });
      else if (k === "f") update(q.id, { flagged: !answersRef.current[q.id].flagged });
      else if (k === "n") go(idx + 1);
      else if (k === "p") go(idx - 1);
      else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [q.id, idx, go, update]);

  const urgency = remaining <= URGENT_MS ? "urgent" : remaining <= WARN_MS ? "warn" : "ok";
  const timeLabel = formatDuration(remaining);

  // Screen readers get a calm announcement at milestones, not every second.
  const [announce, setAnnounce] = useState("");
  const lastMilestone = useRef<number | null>(null);
  useEffect(() => {
    const mins = Math.ceil(remaining / 60_000);
    const hit = [60, 30, 10, 5, 1].find((m) => mins <= m && remaining > 0);
    if (hit !== undefined && lastMilestone.current !== hit) {
      if (lastMilestone.current !== null) setAnnounce(`${hit} ${hit === 1 ? "minute" : "minutes"} remaining`);
      lastMilestone.current = hit;
    }
  }, [remaining]);

  return (
    <div className="runner">
      <div className="runhead">
        <div className="container runhead__inner">
          <div className="runhead__title">
            <span className="chip chip--accent">Exam</span>
            <span className="runhead__name">{attempt.title}</span>
          </div>
          <div className="clock clock--exam" data-urgency={urgency} role="timer" aria-label="Time remaining">
            <Icon name="clock" size={18} />
            <span className="clock__time tnum">{timeLabel}</span>
            <span className="clock__state">left</span>
          </div>
          <button type="button" className="btn btn--sm map-toggle" onClick={() => setMapOpen(true)}>
            <Icon name="list" size={16} />
            Questions
            <span className="tnum faint">
              {answeredCount}/{questions.length}
            </span>
          </button>
          <button type="button" className="btn btn--primary btn--sm" onClick={() => setConfirmSubmit(true)} disabled={submitting}>
            Submit exam
          </button>
        </div>
        <div className="container">
          <div className="progress-line" role="img" aria-label={`${answeredCount} of ${questions.length} answered`}>
            <span style={{ width: `${(answeredCount / questions.length) * 100}%` }} />
          </div>
        </div>
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {announce}
      </p>

      <div className="container runner__grid runner__grid--exam">
        <div className="runner__main stack" style={{ gap: "var(--space-5)" }}>
          <ScenarioCard scenario={attempt.scenarios[q.scenarioId]} />

          <article className="card question" aria-labelledby="q-title">
            <header className="question__head">
              <h1 className="h3" id="q-title">
                Question {idx + 1} of {questions.length}
              </h1>
              <QuestionMeta domainId={q.domainId} />
              <button
                type="button"
                className={`flag-btn${a.flagged ? " is-on" : ""}`}
                aria-pressed={a.flagged}
                onClick={() => update(q.id, { flagged: !a.flagged })}
              >
                <Icon name="flag" size={16} />
                {a.flagged ? "Flagged for review" : "Flag for review"}
              </button>
            </header>
            <Stem text={q.stem} />
            <OptionList name={`q-${q.id}`} options={q.options} selected={a.selected} onSelect={(i) => update(q.id, { selected: i })} />
            <p className="faint kbd-hint">
              Keys: 1–4 or A–D to answer · F to flag · P / N for previous / next
            </p>
          </article>

          <nav className="row row--between runner__nav" aria-label="Question navigation">
            <button type="button" className="btn" onClick={() => go(idx - 1)} disabled={idx === 0}>
              <Icon name="arrow-left" />
              Previous
            </button>
            <span className={`save-state save-state--${saveState}`} role="status" aria-live="polite">
              {saveState === "saving" ? "Saving…" : saveState === "error" ? "Not saved — retrying on your next answer" : "All changes saved"}
            </span>
            {isLast ? (
              <button type="button" className="btn btn--primary btn--lg" onClick={() => setConfirmSubmit(true)}>
                Review and submit
              </button>
            ) : (
              <button type="button" className="btn btn--primary btn--lg" onClick={() => go(idx + 1)}>
                Next
                <Icon name="arrow-right" />
              </button>
            )}
          </nav>
        </div>

        <aside className={`qmap${mapOpen ? " is-open" : ""}`} aria-label="Question map">
          <div className="qmap__inner card card--tight">
            <div className="row row--between">
              <h2 className="h3">Question map</h2>
              <button type="button" className="icon-btn qmap__close" onClick={() => setMapOpen(false)} aria-label="Close question map">
                <Icon name="cross" />
              </button>
            </div>
            <ol className="qmap__grid">
              {questions.map((x, i) => {
                const s = answers[x.id];
                return (
                  <li key={x.id}>
                    <button
                      type="button"
                      className="qmap__btn"
                      data-answered={s.selected !== null ? "true" : undefined}
                      data-flagged={s.flagged ? "true" : undefined}
                      data-current={i === idx ? "true" : undefined}
                      aria-current={i === idx ? "step" : undefined}
                      aria-label={`Question ${i + 1}: ${s.selected !== null ? "answered" : "unanswered"}${s.flagged ? ", flagged" : ""}`}
                      onClick={() => {
                        go(i);
                        setMapOpen(false);
                      }}
                    >
                      {i + 1}
                    </button>
                  </li>
                );
              })}
            </ol>
            <ul className="qmap__legend">
              <li>
                <span className="swatch swatch--answered" /> Answered ({answeredCount})
              </li>
              <li>
                <span className="swatch" /> Unanswered ({unanswered})
              </li>
              <li>
                <span className="swatch swatch--flag" /> Flagged ({flaggedCount})
              </li>
            </ul>
            <button type="button" className="btn btn--block" onClick={() => setConfirmLeave(true)} disabled={submitting}>
              Quit without scoring
            </button>
          </div>
        </aside>
      </div>

      {/* Submit confirmation: states exactly what is left, so there are no surprises. */}
      <Dialog open={confirmSubmit} onClose={() => setConfirmSubmit(false)} title="Submit your exam?" labelledBy="submit-title">
        <div className="stack-s">
          <p className="muted">After you submit you&apos;ll see your score, your mistakes and the correct answers. You can&apos;t change answers afterwards.</p>
          <ul className="submit-sum">
            <li>
              <b className="tnum">{answeredCount}</b> answered
            </li>
            <li className={unanswered ? "is-warn" : undefined}>
              <b className="tnum">{unanswered}</b> unanswered{unanswered ? " — these count as incorrect" : ""}
            </li>
            <li className={flaggedCount ? "is-warn" : undefined}>
              <b className="tnum">{flaggedCount}</b> flagged for review
            </li>
            <li>
              <b className="tnum">{timeLabel}</b> left on the clock
            </li>
          </ul>
          {submitError ? (
            <div className="banner" role="alert">
              <Icon name="info" />
              <p>{submitError}</p>
            </div>
          ) : null}
        </div>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn" onClick={() => setConfirmSubmit(false)} disabled={submitting}>
            Keep working
          </button>
          <button type="button" className="btn btn--primary" onClick={submit} disabled={submitting} aria-busy={submitting}>
            {submitting ? "Scoring…" : "Submit and see results"}
          </button>
        </div>
      </Dialog>

      <Dialog open={confirmLeave} onClose={() => setConfirmLeave(false)} title="Quit without scoring?" labelledBy="leave-title">
        <p className="muted">This deletes the attempt. It won&apos;t be scored or appear in your progress. To get a score, submit instead.</p>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn" onClick={() => setConfirmLeave(false)}>
            Keep working
          </button>
          <form action={abandonAction.bind(null, attempt.id)}>
            <button type="submit" className="btn btn--danger">
              Delete this attempt
            </button>
          </form>
        </div>
      </Dialog>

      {submitting && !confirmSubmit ? (
        <div className="overlay" role="alert" aria-live="assertive">
          <div className="card">
            <p>
              <strong>{remaining <= 0 ? "Time's up." : "Submitting."}</strong> Scoring your exam…
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
