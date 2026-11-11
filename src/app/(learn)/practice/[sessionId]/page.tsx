import { notFound, redirect } from "next/navigation";
import { PracticeSession } from "../../../../components/practice/practice-session";
import { getRequestUser } from "../../../../lib/supabase/auth-server";
import { findLaunchStepForSession } from "../../../../modules/learning-path/repository";
import {
  authorizeSession,
  getClientPracticeSession,
} from "../../../../modules/practice/repository";

export default async function PracticePage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = await params;
  const user = await getRequestUser();
  if (!user) redirect(`/auth/sign-in?next=${encodeURIComponent(`/practice/${sessionId}`)}`);

  const session = await authorizeSession(sessionId, { kind: "user", userId: user.id });
  if (!session) notFound();

  const [safeSession, roadmapStepId] = await Promise.all([
    getClientPracticeSession(session),
    // Only sessions launched from the learning path have a step; free practice is unchanged.
    findLaunchStepForSession(user.id, sessionId),
  ]);
  return (
    <PracticeSession
      initialSession={safeSession}
      principalKind="user"
      returnHref={roadmapStepId ? `/learning-path/steps/${roadmapStepId}` : undefined}
    />
  );
}
