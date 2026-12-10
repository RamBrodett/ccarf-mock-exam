"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { logIn, signUp, type AuthState } from "@/lib/auth-actions";
import { Icon } from "./icons";
import { SubmitButton } from "./submit-button";

function PasswordField({
  name,
  label,
  autoComplete,
  hint,
  error,
}: {
  name: string;
  label: string;
  autoComplete: string;
  hint?: string;
  error?: string;
}) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="input-wrap">
        <input
          id={id}
          name={name}
          type={show ? "text" : "password"}
          className="input"
          autoComplete={autoComplete}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
        />
        <button
          type="button"
          className="icon-btn"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? "Hide password" : "Show password"}
          aria-pressed={show}
        >
          <Icon name={show ? "eye-off" : "eye"} />
        </button>
      </div>
      {error ? (
        <p className="err" id={`${id}-err`} role="alert">
          <Icon name="info" size={16} />
          {error}
        </p>
      ) : hint ? (
        <p className="hint" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const isSignup = mode === "signup";
  const [state, action] = useActionState<AuthState, FormData>(isSignup ? signUp : logIn, {});
  const userId = useId();

  return (
    <form action={action} className="stack" noValidate={false}>
      {state.error ? (
        <div className="banner" role="alert">
          <Icon name="info" />
          <p>{state.error}</p>
        </div>
      ) : null}

      <div className="field">
        <label htmlFor={userId}>Username</label>
        <input
          id={userId}
          name="username"
          className="input"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          minLength={isSignup ? 3 : undefined}
          maxLength={24}
          defaultValue={state.username}
          aria-invalid={state.fields?.username ? true : undefined}
          aria-describedby={`${userId}-msg`}
        />
        {state.fields?.username ? (
          <p className="err" id={`${userId}-msg`} role="alert">
            <Icon name="info" size={16} />
            {state.fields.username}
          </p>
        ) : isSignup ? (
          <p className="hint" id={`${userId}-msg`}>
            3–24 characters: letters, numbers, dots, dashes, underscores. Usernames are unique.
          </p>
        ) : (
          <span id={`${userId}-msg`} />
        )}
      </div>

      <PasswordField
        name="password"
        label="Password"
        autoComplete={isSignup ? "new-password" : "current-password"}
        hint={isSignup ? "At least 8 characters." : undefined}
        error={state.fields?.password}
      />
      {isSignup ? <PasswordField name="confirm" label="Confirm password" autoComplete="new-password" error={state.fields?.confirm} /> : null}

      <SubmitButton className="btn btn--primary btn--lg btn--block" pendingLabel={isSignup ? "Creating account…" : "Signing in…"}>
        {isSignup ? "Create account" : "Sign in"}
      </SubmitButton>

      <p className="muted" style={{ textAlign: "center" }}>
        {isSignup ? (
          <>
            Already have an account? <Link href="/login">Sign in</Link>
          </>
        ) : (
          <>
            New here? <Link href="/signup">Create an account</Link>
          </>
        )}
      </p>
    </form>
  );
}
