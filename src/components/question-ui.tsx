import type { Feedback, ScenarioInfo } from "@/lib/shared";
import { domainById } from "@/data/exam-meta";
import { Icon } from "./icons";
import { Inline, RichText } from "./rich-text";

export const LETTERS = ["A", "B", "C", "D"] as const;

export function ScenarioCard({ scenario }: { scenario: ScenarioInfo }) {
  return (
    <details className="scenario" open key={scenario.id}>
      <summary>
        <span className="scenario__tag">Scenario {scenario.id}</span>
        <span className="scenario__title">{scenario.title}</span>
      </summary>
      <p>{scenario.description}</p>
    </details>
  );
}

export function QuestionMeta({ domainId, taskId }: { domainId: number; taskId?: string }) {
  const d = domainById(domainId);
  return (
    <span className="faint qmeta">
      Domain {d.id}: {d.short}
      {taskId ? ` · Task ${taskId}` : ""}
    </span>
  );
}

interface OptionListProps {
  name: string;
  options: string[];
  selected: number | null;
  onSelect?: (i: number) => void;
  /** Study mode after checking: reveals correct/incorrect and the reason for each option. */
  feedback?: Feedback | null;
  disabled?: boolean;
}

/** Accessible single-choice list. Native radio inputs, so arrow keys and screen readers just work. */
export function OptionList({ name, options, selected, onSelect, feedback, disabled }: OptionListProps) {
  return (
    <fieldset className="options" disabled={disabled}>
      <legend className="sr-only">Choose one answer</legend>
      {options.map((text, i) => {
        const isSel = selected === i;
        const state = feedback ? (i === feedback.correctIndex ? "correct" : isSel ? "wrong" : "idle") : isSel ? "picked" : "idle";
        const why = feedback && i !== feedback.correctIndex ? feedback.whyNot[i] : null;
        return (
          <label key={i} className="option" data-state={state}>
            <input type="radio" name={name} checked={isSel} onChange={() => onSelect?.(i)} />
            <span className="option__letter" aria-hidden="true">
              {state === "correct" ? <Icon name="check" size={16} /> : state === "wrong" ? <Icon name="cross" size={16} /> : LETTERS[i]}
            </span>
            <span className="option__body">
              <span className="option__text">
                <Inline text={text} />
              </span>
              {feedback && state === "correct" ? (
                <span className="option__tag option__tag--good">{isSel ? "Your answer — correct" : "Correct answer"}</span>
              ) : null}
              {feedback && state === "wrong" ? <span className="option__tag option__tag--bad">Your answer — not correct</span> : null}
              {why ? (
                <span className="option__why">
                  <Inline text={why} />
                </span>
              ) : null}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

export function Stem({ text }: { text: string }) {
  return <RichText text={text} className="stem" />;
}
