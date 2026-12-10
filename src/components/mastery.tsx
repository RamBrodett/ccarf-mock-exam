import Link from "next/link";
import { PASS_FRACTION, LEVEL_LABEL, pct, type Level } from "@/lib/shared";
import type { AreaStat, DomainStat, TaskStat } from "@/lib/stats";
import { Icon } from "./icons";

const CHIP: Record<Level, string> = {
  none: "chip",
  early: "chip",
  weak: "chip chip--bad",
  developing: "chip chip--accent",
  strong: "chip chip--good",
};

export function LevelChip({ level }: { level: Level }) {
  return (
    <span className={CHIP[level]}>
      {level === "strong" ? <Icon name="check" size={13} /> : null}
      {LEVEL_LABEL[level]}
    </span>
  );
}

/**
 * Change in accuracy, recent answers vs earlier ones. Needs ~11 answers in the area.
 * `quiet` hides the "not enough data" note so a long list of topics doesn't repeat it on every row.
 */
export function Trend({ area, quiet = false }: { area: Pick<AreaStat, "trend" | "answered">; quiet?: boolean }) {
  if (area.trend === null) return quiet || !area.answered ? null : <span className="trend faint">Trend needs more answers</span>;
  const t = Math.round(area.trend);
  const icon = t >= 5 ? "trend-up" : t <= -5 ? "trend-down" : "trend-flat";
  const cls = t >= 5 ? "trend trend--up" : t <= -5 ? "trend trend--down" : "trend";
  const text = t >= 5 ? `Up ${t} pts` : t <= -5 ? `Down ${Math.abs(t)} pts` : "Steady";
  return (
    <span className={cls} title="Accuracy on your latest answers compared with earlier ones">
      <Icon name={icon} size={15} />
      {text}
    </span>
  );
}

export function Meter({ value, label, showPass = false }: { value: number | null; label: string; showPass?: boolean }) {
  const v = value === null ? 0 : Math.round(value * 100);
  return (
    <div className="meter" role="img" aria-label={value === null ? `${label}: no answers yet` : `${label}: ${v}%`}>
      <span className="meter__fill" style={{ width: `${v}%` }} />
      {showPass ? <span className="meter__pass" style={{ left: `${PASS_FRACTION * 100}%` }} title={`Pass line ≈ ${Math.round(PASS_FRACTION * 100)}%`} /> : null}
    </div>
  );
}

/** One strip, widths proportional to the official domain weights. Each segment links to its detail. */
export function DomainStrip({ domains }: { domains: DomainStat[] }) {
  return (
    <div className="strip">
      {domains.map((d) => (
        <Link key={d.id} href={`/progress#domain-${d.id}`} className="strip__seg" style={{ flexGrow: d.weight }} data-level={d.level}>
          <span className="strip__name">{d.short}</span>
          <span className="strip__val tnum">{d.accuracy === null ? "–" : pct(d.accuracy)}</span>
          <Meter value={d.accuracy} label={d.short} />
          <span className="strip__meta">
            <LevelChip level={d.level} />
            <span className="faint">{d.weight}% of exam</span>
          </span>
        </Link>
      ))}
    </div>
  );
}

function TaskRow({ t }: { t: TaskStat }) {
  return (
    <li className="task" data-level={t.level}>
      <span className="task__id tnum">{t.id}</span>
      <span className="task__title">{t.title}</span>
      <span className="task__meter">
        <Meter value={t.accuracy} label={`Task ${t.id}`} />
      </span>
      <span className="task__acc tnum">{t.accuracy === null ? "–" : pct(t.accuracy)}</span>
      <span className="task__n faint tnum">
        {t.answered === 0 ? "No answers yet" : `${t.correct}/${t.answered} correct`}
      </span>
      <span className="task__level">
        <LevelChip level={t.level} />
      </span>
      <span className="task__trend">
        <Trend area={t} quiet />
      </span>
    </li>
  );
}

export function MasteryMap({ domains }: { domains: DomainStat[] }) {
  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      {domains.map((d) => (
        <section key={d.id} id={`domain-${d.id}`} className="card domain" aria-labelledby={`dh-${d.id}`}>
          <header className="domain__head">
            <div className="stack-s">
              <h3 className="h3" id={`dh-${d.id}`}>
                Domain {d.id}: {d.name}
              </h3>
              <p className="faint" style={{ fontSize: "0.9rem" }}>
                {d.weight}% of the exam · {d.seen} of {d.available} questions seen
              </p>
            </div>
            <div className="domain__summary">
              <span className="domain__acc tnum">{d.accuracy === null ? "–" : pct(d.accuracy)}</span>
              <LevelChip level={d.level} />
              <Trend area={d} />
              <Link className="btn btn--sm" href={`/study?focus=${d.id}`}>
                Study this domain
              </Link>
            </div>
          </header>
          <ul className="tasks">
            {d.tasks.map((t) => (
              <TaskRow key={t.id} t={t} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
