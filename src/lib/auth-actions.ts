"use server";

import { redirect } from "next/navigation";
import { getDb } from "./db";
import { hashPassword, verifyAgainstDummy, verifyPassword } from "./password";
import { createSession, destroySession, purgeExpiredSessions } from "./session";

export interface AuthState {
  error?: string;
  /** Per-field messages so the form can show them next to the input. */
  fields?: { username?: string; password?: string; confirm?: string };
  /** Echo the username back so a failed submit doesn't wipe what the user typed. */
  username?: string;
}

const USERNAME_RE = /^[A-Za-z0-9_.-]{3,24}$/;

function readCreds(formData: FormData) {
  return {
    username: String(formData.get("username") ?? "").trim(),
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  };
}

export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const { username, password, confirm } = readCreds(formData);
  const fields: NonNullable<AuthState["fields"]> = {};

  if (!USERNAME_RE.test(username)) fields.username = "Use 3–24 letters, numbers, dots, dashes or underscores.";
  if (password.length < 8) fields.password = "Use at least 8 characters.";
  else if (password.length > 128) fields.password = "Keep it under 128 characters.";
  if (!fields.password && password !== confirm) fields.confirm = "The two passwords don't match.";
  if (Object.keys(fields).length) return { fields, username };

  const db = getDb();
  const taken = db.prepare("SELECT 1 FROM users WHERE username = ? COLLATE NOCASE").get(username);
  if (taken) return { fields: { username: "That username is already taken. Try another one." }, username };

  const passwordHash = await hashPassword(password);
  let userId: number;
  try {
    userId = Number(
      db.prepare("INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)").run(username, passwordHash, Date.now())
        .lastInsertRowid,
    );
  } catch (e) {
    // Lost a race with another sign-up for the same name: the UNIQUE index is the real guarantee.
    if ((e as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE")
      return { fields: { username: "That username is already taken. Try another one." }, username };
    throw e;
  }
  await createSession(userId);
  redirect("/dashboard");
}

export async function logIn(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const { username, password } = readCreds(formData);
  if (!username || !password) return { error: "Enter your username and password.", username };

  const user = getDb()
    .prepare("SELECT id, password_hash FROM users WHERE username = ? COLLATE NOCASE")
    .get(username) as { id: number; password_hash: string } | undefined;

  // Same message and same work for "no such user" and "wrong password".
  const ok = user ? await verifyPassword(password, user.password_hash) : (await verifyAgainstDummy(password), false);
  if (!user || !ok) return { error: "Username or password is incorrect.", username };

  purgeExpiredSessions();
  await createSession(user.id);
  redirect("/dashboard");
}

export async function logOut(): Promise<void> {
  await destroySession();
  redirect("/login");
}
