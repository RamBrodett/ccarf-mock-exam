import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <div className="stack" style={{ gap: "var(--space-5)" }}>
      <div className="stack-s">
        <h1 className="h1">Create your account</h1>
        <p className="muted">Your progress is saved to your username, so you can see how each domain improves over time.</p>
      </div>
      <AuthForm mode="signup" />
    </div>
  );
}
