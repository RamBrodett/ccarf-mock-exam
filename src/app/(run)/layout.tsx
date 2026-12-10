import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireUser } from "@/lib/guard";

/** Distraction-free shell for study and exam runs: no main navigation to wander off with. */
export default async function RunLayout({ children }: LayoutProps<"/">) {
  await requireUser();
  return (
    <>
      <header className="runbar">
        <div className="container runbar__inner">
          <Logo />
          <div className="runbar__right" id="runbar-slot" />
          <ThemeToggle />
        </div>
      </header>
      <main id="main">{children}</main>
    </>
  );
}
