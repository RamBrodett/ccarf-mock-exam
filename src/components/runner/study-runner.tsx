"use client";

import { useEffect, useRef, useState } from "react";
import { answerStudyQuestion, endStudy } from "@/lib/attempt-actions";
import { formatDuration, type Feedback, type RunnerAttempt, type RunnerQuestion } from "@/lib/shared";
import { Dialog } from "../dialog";
import { Icon } from "../icons";
import { Inline, RichText } from "../rich-text";
import { OptionList, QuestionMeta, ScenarioCard, Stem } from "../question-ui";

type Q = RunnerQuestion;

export function StudyRunner({ attempt }: { attempt: RunnerAttempt }) {
  const [qs, setQs] = useState<Q[]>(attempt.questions);
  const firstOpen = qs.findIndex((q) => q.feedback === null);
  const [idx, setIdx] = useState(firstOpen === -1 ? qs.length - 1 : firstOpen);
  const [bankedMs, setBankedMs] = useState(attempt.activeMs);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [ending, setEnding] = useState(false);

  const answered = qs.filter((q) => q.feedback).length;

  function onAnswered(qid: string, picked: number, fb: Feedback, ms: number) {
    setQs((prev) => prev.map((q) => (q.id === qid ? { ...q, selected: picked, feedback: fb, timeMs: ms } : q)));
    setBankedMs((b) => b + ms);
  }

  async function finish() {
    setEnding(true);
    try {
      await endStudy(attempt.id);
    } catch {
      setEnding(false);
    }
  }

  const q = qs[idx];
  return (
    <>
      <QuestionPane
        key={q.id}
        attempt={attempt}
        q={q}
        index={idx}
        all={qs}
        bankedMs={bankedMs}
        onAnswered={onAnswered}
        onPrev={() => setIdx((i) => Math.max(0, i - 1))}
        onNext={() => setIdx((i) => Math.min(qs.length - 1, i + 1))}
        onFinish={finish}
        onEnd={() => setConfirmEnd(true)}
        finishing={ending}
      />
      <Dialog open={confirmEnd} onClose={() => setConfirmEnd(false)} title="End this session?" labelledBy="end-study-title">
        <p className="muted">
          {answered === 0
            ? "You haven't answered anything yet, so this session will be discarded."
            : `You've answered ${answered} of ${qs.length}. Your answers are already saved to your progress — you'll see this session's results next.`}
        </p>
        <div className="row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn" onClick={() => setConfirmEnd(false)}>
            Keep studying
          </button>
          <button type="button" className="btn btn--primary" onClick={finish} disabled={ending} aria-busy={ending}>
            {ending ? "Wrapping up…" : answered === 0 ? "Discard session" : "End and see results"}
          </button>
        </div>
      </Dialog>
    </>
  );
}

/** One question. Keyed by question id, so its picked answer and timer reset when you move on. */
function QuestionPane({
  attempt,
  q,
  index,
  all,
  bankedMs,
  onAnswered,
  onPrev,
  onNext,
  onFinish,
  onEnd,
  finishing,
}: {
  attempt: RunnerAttempt;
  q: Q;
  index: number;
  all: Q[];
  bankedMs: number;
  onAnswered: (qid: string, picked: number, fb: Feedback, ms: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onFinish: () => void;
  onEnd: () => void;
  finishing: boolean;
}) {
  const fb = q.feedback;
  const isLast = index === all.length - 1;
  const [picked, setPicked] = useState<number | null>(q.selected);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveMs, setLiveMs] = useState(0);
  const startRef = useRef(0);
  const feedbackRef = useRef<HTMLDivElement>(null);

  // The clock only runs while this question is unanswered. Answering stops it; "Next" starts a fresh pane.
  useEffect(() => {
    if (fb) return;
    startRef.current = performance.now();
    const id = window.setInterval(() => setLiveMs(performance.now() - startRef.current), 250);
    return () => window.clearInterval(id);
  }, [fb]);

  const paused = fb !== null;
  const shownMs = paused ? bankedMs : bankedMs + liveMs;

  async function check() {
    if (picked === null || checking || fb) return;
    const ms = Math.round(performance.now() - startRef.current);
    setChecking(true);
    setError(null);
    try {
      const result = await answerStudyQuestion(attempt.id, q.id, picked, ms);
      onAnswered(q.id, picked, result, ms);
      requestAnimationFrame(() => feedbackRef.current?.focus({ preventScroll: false }));
    } catch {
      setError("Couldn't save your answer. Check your connection and try again — your timer is still running.");
    } finally {
      setChecking(false);
    }
  }

  // Keyboard: 1-4 / A-D choose · Enter checks, then moves on.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      const t = e.target as HTMLElement;
      if (t.closest("button, a, summary, textarea")) return;
      const k = e.key.toLowerCase();
      if (!fb) {
        const i = "1234".includes(k) && k.length === 1 ? Number(k) - 1 : "abcd".includes(k) && k.length === 1 ? k.charCodeAt(0) - 97 : -1;
        if (i >= 0 && i < q.options.length) {
          setPicked(i);
          e.preventDefault();
        } else if (e.key === "Enter" && picked !== null) {
          e.preventDefault();
          void check();
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (isLast) onFinish();
        else onNext();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="runner">
      <div className="runhead">
        <div className="container runhead__inner">
          <div className="runhead__title">
            <span className="chip">Study</span>
            <span className="runhead__name">{attempt.title.replace(/^Study · /, "")}</span>
          </div>
          <div className={`clock${paused ? " is-paused" : ""}`} role="timer" aria-label="Session time">
            <Icon name={paused ? "pause" : "clock"} size={17} />
            <span className="clock__time tnum">{formatDuration(shownMs)}</span>
            <span className="clock__state">{paused ? "Paused" : "Running"}</span>
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onEnd}>
            End session
          </button>
        </div>
        <div className="container">
          <div className="steps" role="img" aria-label={`Question ${index + 1} of ${all.length}`}>
            {all.map((x, i) => (
              <span
                key={x.id}
                className="steps__seg"
                data-current={i === index ? "true" : undefined}
                data-result={x.feedback ? (x.feedback.isCorrect ? "good" : "bad") : undefined}
              />
            ))}
          </div>
        </div>
      </div>

      <div className="container runner__grid">
        <div className="runner__main stack" style={{ gap: "var(--space-5)" }}>
          <ScenarioCard scenario={attempt.scenarios[q.scenarioId]} />

          <article className="card question" aria-labelledby="q-title">
            <header className="question__head">
              <h1 className="h3" id="q-title">
                Question {index + 1} of {all.length}
              </h1>
              <QuestionMeta domainId={q.domainId} taskId={q.taskId} />
            </header>
            <Stem text={q.stem} />
            <OptionList name={`q-${q.id}`} options={q.options} selected={picked} onSelect={setPicked} feedback={fb} disabled={paused || checking} />

            {error ? (
              <div className="banner" role="alert">
                <Icon name="info" />
                <p>{error}</p>
              </div>
            ) : null}

            {!fb ? (
              <div className="row question__actions">
                <button type="button" className="btn btn--primary btn--lg" onClick={check} disabled={picked === null || checking} aria-busy={checking}>
                  {checking ? "Checking…" : "Check answer"}
                </button>
                <span className="faint kbd-hint">{picked === null ? "Choose an answer to continue" : "Press Enter to check"}</span>
              </div>
            ) : null}
          </article>

          {fb ? (
            <section
              ref={feedbackRef}
              tabIndex={-1}
              className={`card feedback ${fb.isCorrect ? "feedback--good" : "feedback--bad"}`}
              aria-labelledby="fb-title"
            >
              <h2 className="h3 feedback__title" id="fb-title">
                <Icon name={fb.isCorrect ? "check" : "cross"} size={20} />
                {fb.isCorrect ? "Correct" : "Not quite"}
              </h2>
              <div className="stack-s">
                <p className="feedback__label">Why this is the answer</p>
                <RichText text={fb.explanation} className="prose" />
              </div>
              <p className="faint feedback__basis">
                <Icon name="info" size={15} /> Exam guide: <Inline text={fb.basis} />
              </p>
              <p className="faint" style={{ fontSize: "0.88rem" }}>
                Timer paused — it restarts when you move to the next question.
              </p>
            </section>
          ) : null}

          <nav className="row row--between runner__nav" aria-label="Question navigation">
            <button type="button" className="btn" onClick={onPrev} disabled={index === 0}>
              <Icon name="arrow-left" />
              Previous
            </button>
            {fb ? (
              isLast ? (
                <button type="button" className="btn btn--primary btn--lg" onClick={onFinish} disabled={finishing} aria-busy={finishing}>
                  {finishing ? "Wrapping up…" : "Finish and see results"}
                </button>
              ) : (
                <button type="button" className="btn btn--primary btn--lg" onClick={onNext}>
                  Next question
                  <Icon name="arrow-right" />
                </button>
              )
            ) : (
              <span className="faint" style={{ fontSize: "0.9rem" }}>
                {isLast ? "Last question" : ""}
              </span>
            )}
          </nav>
        </div>
      </div>
    </div>
  );
}
