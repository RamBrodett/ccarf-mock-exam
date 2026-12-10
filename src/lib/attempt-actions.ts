"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  abandonAttempt,
  createAttempt,
  finishStudy,
  recordStudyAnswer,
  saveExamAnswer,
  settleExpiredExams,
  submitExam,
  type ExamAnswerInput,
  type StudyFocus,
} from "./attempts";
import { getSessionUser } from "./session";
import type { Feedback } from "./shared";

async function requireUserId(): Promise<number> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user.id;
}

/** Start a study session (form action). */
export async function startStudy(formData: FormData): Promise<void> {
  const userId = await requireUserId();
  const rawFocus = String(formData.get("focus") ?? "all");
  const focus: StudyFocus = rawFocus === "all" || rawFocus === "weak" ? rawFocus : Number(rawFocus);
  if (typeof focus === "number" && !(focus >= 1 && focus <= 5)) throw new Error("Invalid focus.");
  const count = Number(formData.get("count") ?? 10);
  const id = createAttempt(userId, "study", { count: [5, 10, 20, 30].includes(count) ? count : 10, focus });
  redirect(`/study/${id}`);
}

/** Start a practice exam (form action). */
export async function startExam(formData: FormData): Promise<void> {
  const userId = await requireUserId();
  const count = Number(formData.get("count") ?? 60);
  const id = createAttempt(userId, "exam", { count: [20, 40, 60].includes(count) ? count : 60 });
  redirect(`/exam/${id}`);
}

export async function answerStudyQuestion(
  attemptId: number,
  questionId: string,
  displayIndex: number,
  timeMs: number,
): Promise<Feedback> {
  const userId = await requireUserId();
  return recordStudyAnswer(userId, attemptId, questionId, displayIndex, timeMs);
}

/** Study: leave the session (finishes it, or discards it if nothing was answered). */
export async function endStudy(attemptId: number): Promise<void> {
  const userId = await requireUserId();
  const { discarded } = finishStudy(userId, attemptId);
  revalidatePath("/dashboard");
  redirect(discarded ? "/dashboard" : `/results/${attemptId}`);
}

export async function autosaveExamAnswer(attemptId: number, input: ExamAnswerInput): Promise<{ ok: boolean }> {
  const userId = await requireUserId();
  try {
    saveExamAnswer(userId, attemptId, input);
    return { ok: true };
  } catch {
    return { ok: false };
  }
}

/** Exam: grade and show results. Sends the full answer set so nothing depends on autosave timing. */
export async function submitExamAction(attemptId: number, answers: ExamAnswerInput[]): Promise<void> {
  const userId = await requireUserId();
  submitExam(userId, attemptId, answers);
  revalidatePath("/dashboard");
  redirect(`/results/${attemptId}`);
}

export async function abandonAction(attemptId: number): Promise<void> {
  const userId = await requireUserId();
  abandonAttempt(userId, attemptId);
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function settleAction(): Promise<void> {
  const userId = await requireUserId();
  settleExpiredExams(userId);
}
