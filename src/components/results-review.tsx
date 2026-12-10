"use client";

import { useMemo, useState } from "react";
import type { ResultsData } from "@/lib/shared";
import { formatDuration } from "@/lib/shared";
import { Icon } from "./icons";
import { Inline, RichText } from "./rich-text";
import { LETTERS, QuestionMeta } from "./question-ui";

type Filter = "wrong" | "all" | "flagged";

export function ResultsReview({ data }: { data: ResultsData }) {
  const wrongCount = data.questions.filter((q) => !q.isCorrect).length;
  const flaggedCount = data.questions.filter((q) => q.flagged).length;
  const [filter, setFilter] = useState<Filter>(wrongCount > 0 ? "wrong" : "all");

  const shown = useMemo(
    () =>
      data.questions.filter((q) => {
        // A study session can end early: unanswered questions were never attempted, so don't list them as mistakes.
        if (data.mode === "study" && q.selected === null) return false;
        return filter === "all" ? true : filter === "wrong" ? !q.isCorrect : q.flagged;
      }),
    [data, filter],
  );

  const tabs: { id: Filter; label: string; n: number }[] = [
    { id: "wrong", label: data.mode === "exam" ? "Mistakes" : "Missed", n: wrongCount },
    { id: "all", label: "All questions", n: data.mode === "study" ? data.answered : data.questions.length },
    ...(data.mode === "exam" ? [{ id: "flagged" as const, label: "Flagged", n: flaggedCount }] : []),
  ];

  return (
    <section aria-labelledby="review-h" className="stack">
      <div className="section-head">
        <h2 className="h2" id="review-h">
          Review your answers
        </h2>
      </div>
      <div className="tabs" role="group" aria-label="Filter questions">
        {tabs.map((t) => (
          <button key={t.id} type="button" className="tab" aria-pressed={filter === t.id} onClick={() => setFilter(t.id)}>
            {t.label} <span className="tnum faint">{t.n}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="card empty">
          <Icon name="check" size={28} />
          <p className="muted">{filter === "wrong" ? "No mistakes — every answer was correct." : "Nothing here."}</p>
        </div>
      ) : (
        <ol className="review-list">
          {shown.map((q) => {
            const scenario = data.scenarios[q.scenarioId];
            return (
              <li key={q.id}>
                <details className="card review" open={filter === "wrong" ? true : undefined}>
                  <summary className="review__sum">
                    <span className={`review__mark ${q.isCorrect ? "is-good" : "is-bad"}`} aria-hidden="true">
                      <Icon name={q.isCorrect ? "check" : "cross"} size={16} />
                    </span>
                    <span className="review__sumtext">
                      <span className="review__num">
                        Question {q.position + 1}
                        <span className="sr-only">{q.isCorrect ? " — correct" : q.selected === null ? " — unanswered" : " — incorrect"}</span>
                      </span>
                      <span className="faint review__scn">{scenario.title}</span>
                    </span>
                    {q.flagged ? (
                      <span className="chip">
                        <Icon name="flag" size={13} /> Flagged
                      </span>
                    ) : null}
                    {q.timeMs > 0 ? <span className="faint tnum">{formatDuration(q.timeMs)}</span> : null}
                  </summary>
                  <div className="review__body stack">
                    <QuestionMeta domainId={q.domainId} taskId={q.taskId} />
                    <RichText text={q.stem} className="stem" />
                    <ul className="review-opts">
                      {q.options.map((o, i) => {
                        const isCorrect = i === q.correctIndex;
                        const isMine = i === q.selected;
                        return (
                          <li key={i} className="review-opt" data-state={isCorrect ? "correct" : isMine ? "wrong" : "idle"}>
                            <span className="option__letter" aria-hidden="true">
                              {isCorrect ? <Icon name="check" size={16} /> : isMine ? <Icon name="cross" size={16} /> : LETTERS[i]}
                            </span>
                            <span className="option__body">
                              <span className="option__text">
                                <Inline text={o} />
                              </span>
                              {isCorrect ? (
                                <span className="option__tag option__tag--good">{isMine ? "Your answer — correct" : "Correct answer"}</span>
                              ) : isMine ? (
                                <span className="option__tag option__tag--bad">Your answer</span>
                              ) : null}
                              {!isCorrect && q.whyNot[i] ? (
                                <span className="option__why">
                                  <Inline text={q.whyNot[i] as string} />
                                </span>
                              ) : null}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    {q.selected === null ? <p className="chip chip--bad" style={{ justifySelf: "start" }}>You left this unanswered</p> : null}
                    <div className="stack-s">
                      <p className="feedback__label">Why this is the answer</p>
                      <RichText text={q.explanation} className="prose" />
                    </div>
                    <p className="faint feedback__basis">
                      <Icon name="info" size={15} /> Exam guide: <Inline text={q.basis} />
                    </p>
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
