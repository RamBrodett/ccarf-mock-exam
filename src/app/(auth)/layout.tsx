import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { DOMAINS, EXAM } from "@/data/exam-meta";
import { getSessionUser } from "@/lib/session";

export default async function AuthLayout({ children }: LayoutProps<"/">) {
  if (await getSessionUser()) redirect("/dashboard");
  return (
    <div className="auth">
      <aside className="auth__aside" aria-label="About this app">
        <Logo />
        <div className="auth__pitch">
          <h2 className="auth__headline">Practice the way the exam asks.</h2>
          <p>
            {EXAM.questions} scenario-based questions, {EXAM.minutes} minutes, five weighted domains. Learn from every answer in study mode, then test
            yourself under exam conditions.
          </p>
          <div className="weights" role="img" aria-label={DOMAINS.map((d) => `${d.short} ${d.weight}%`).join(", ")}>
            {DOMAINS.map((d) => (
              <div key={d.id} className="weights__seg" style={{ flexGrow: d.weight }}>
                <span className="weights__bar" />
                <span className="weights__label">
                  <b>{d.weight}%</b> {d.short}
                </span>
              </div>
            ))}
          </div>
          <p className="faint" style={{ fontSize: "0.85rem" }}>
            Share of the scored exam content, from the official exam guide.
          </p>
        </div>
      </aside>
      <main id="main" className="auth__main">
        <div className="auth__top">
          <ThemeToggle />
        </div>
        <div className="auth__panel">{children}</div>
      </main>
    </div>
  );
}
