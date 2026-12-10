import { TabBar, TopNav } from "@/components/app-nav";
import { Icon } from "@/components/icons";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { logOut } from "@/lib/auth-actions";
import { requireUser } from "@/lib/guard";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  return (
    <>
      <header className="topbar">
        <div className="container topbar__inner">
          <Logo href="/dashboard" />
          <TopNav />
          <div className="topbar__right">
            <ThemeToggle />
            <form action={logOut}>
              <span className="user-chip">
                <span className="name">{user.username}</span>
                <span className="avatar" aria-hidden="true">
                  {user.username.slice(0, 1).toUpperCase()}
                </span>
                <button type="submit" className="icon-btn" aria-label={`Sign out ${user.username}`} title="Sign out">
                  <Icon name="logout" size={17} />
                </button>
              </span>
            </form>
          </div>
        </div>
      </header>
      <main id="main" className="app-main">
        {children}
      </main>
      <TabBar />
    </>
  );
}
