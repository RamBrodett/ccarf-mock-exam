import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ExamRunner } from "@/components/runner/exam-runner";
import { getRunnerAttempt } from "@/lib/attempts";
import { requireUser } from "@/lib/guard";

export const metadata: Metadata = { title: "Practice exam" };

export default async function ExamRunPage({ params }: PageProps<"/exam/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const attemptId = Number(id);
  if (!Number.isInteger(attemptId)) notFound();

  const attempt = getRunnerAttempt(user.id, attemptId);
  if (!attempt) notFound();
  if (attempt === "submitted") redirect(`/results/${attemptId}`);
  if (attempt.mode !== "exam") redirect(`/study/${attemptId}`);
  return <ExamRunner attempt={attempt} />;
}
