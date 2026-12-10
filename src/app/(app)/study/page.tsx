import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { LevelChip } from "@/components/mastery";
import { SubmitButton } from "@/components/submit-button";
import { DOMAINS } from "@/data/exam-meta";
import { startStudy } from "@/lib/attempt-actions";
import { requireUser } from "@/lib/guard";
import { pct } from "@/lib/shared";
import { getDashboardStats } from "@/lib/stats";

export const metadata: Metadata = { title: "Study mode" };

export default async function StudySetupPage({ searchParams }: PageProps<"/study">) {
  const user = await requireUser();
  const sp = await searchParams;
  const raw = Array.isArray(sp.focus) ? sp.focus[0] : sp.focus;
  const focus = raw === "weak" || (raw && /^[1-5]$/.test(raw)) ? raw : "all";
  const s = getDashboardStats(user.id);
  const openStudy = s.resumable?.mode === "study" ? s.resumable : null;

  return (
    <div className="container page">
      <div className="page-head">
        <h1 className="h1">Study mode</h1>
        <p>Pick what to practise. Questions come in random order, and the ones you haven&apos;t seen or have missed come up first.</p>
      </div>

      {openStudy ? (
        <div className="banner banner--accent" role="status">
          <Icon name="study" />
          <div className="stack-s">
            <p>
              You have an unfinished session: <strong>{openStudy.title}</strong> ({openStudy.answered} of {openStudy.total} answered).
            </p>
            <div>
              <Link className="btn btn--primary btn--sm" href={`/study/${openStudy.id}`}>
                Resume it
              </Link>
            </div>
          </div>
        </div>
      ) : null}

      <form action={startStudy} className="stack" style={{ gap: "var(--space-6)" }}>
        <fieldset className="fieldset">
          <legend className="h2">What do you want to study?</legend>
          <div className="choices">
            <label className="choice">
              <input type="radio" name="focus" value="all" defaultChecked={focus === "all"} />
              <span className="choice__body">
                <span className="choice__title">All domains</span>
                <span className="choice__text">A mix that follows the exam&apos;s domain weights.</span>
              </span>
            </label>
            <label className="choice">
              <input type="radio" name="focus" value="weak" defaultChecked={focus === "weak"} />
              <span className="choice__body">
                <span className="choice__title">My weak spots</span>
                <span className="choice__text">
                  {s.totalAnswered ? "The six topics where you score lowest." : "Available once you've answered some questions — until then it covers all topics."}
                </span>
              </span>
            </label>
            {DOMAINS.map((d) => {
              const stat = s.domains.find((x) => x.id === d.id)!;
              return (
                <label className="choice" key={d.id}>
                  <input type="radio" name="focus" value={d.id} defaultChecked={focus === String(d.id)} />
                  <span className="choice__body">
                    <span className="choice__title">
                      Domain {d.id}: {d.name}
                    </span>
                    <span className="choice__text">{d.blurb}</span>
                    <span className="choice__meta">
                      <span className="faint">{d.weight}% of exam</span>
                      <LevelChip level={stat.level} />
                      {stat.accuracy !== null ? <span className="faint tnum">{pct(stat.accuracy)} so far</span> : null}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="fieldset">
          <legend className="h2">How many questions?</legend>
          <div className="segmented">
            {[5, 10, 20, 30].map((n) => (
              <label key={n} className="segmented__opt">
                <input type="radio" name="count" value={n} defaultChecked={n === 10} />
                <span>{n}</span>
              </label>
            ))}
          </div>
          <p className="faint" style={{ marginTop: "var(--space-3)" }}>
            About 1–2 minutes each. You can end a session early and still keep your progress.
          </p>
        </fieldset>

        <section className="card card--flat how">
          <h2 className="h3">How study mode works</h2>
          <ul className="ticks">
            <li>
              <Icon name="check" size={16} />
              Choose an answer, then check it. You&apos;ll see the correct answer and why every option is right or wrong.
            </li>
            <li>
              <Icon name="pause" size={16} />
              Your timer pauses as soon as you check, and restarts only when you go to the next question.
            </li>
            <li>
              <Icon name="chart" size={16} />
              Every answer is saved to your progress, so the topic map keeps up with you.
            </li>
          </ul>
        </section>

        <div>
          <SubmitButton className="btn btn--primary btn--lg" pendingLabel="Preparing questions…">
            Start session
          </SubmitButton>
        </div>
      </form>
    </div>
  );
}
