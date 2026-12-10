import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="stack-s">
        <h1 className="h1">Welcome back</h1>
        <p className="muted">Sign in to pick up where you left off.</p>
      </div>
      <AuthForm mode="login" />
    </div>
  );
}
