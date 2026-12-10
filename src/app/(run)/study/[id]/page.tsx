import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { StudyRunner } from "@/components/runner/study-runner";
import { getRunnerAttempt } from "@/lib/attempts";
import { requireUser } from "@/lib/guard";

export const metadata: Metadata = { title: "Study session" };

export default async function StudyRunPage({ params }: PageProps<"/study/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const attemptId = Number(id);
  if (!Number.isInteger(attemptId)) notFound();

  const attempt = getRunnerAttempt(user.id, attemptId);
  if (!attempt) notFound();
  if (attempt === "submitted") redirect(`/results/${attemptId}`);
  if (attempt.mode !== "study") redirect(`/exam/${attemptId}`);
  return <StudyRunner attempt={attempt} />;
}
