import { notFound, redirect } from "next/navigation";
import React from "react";
import { ProgressSync } from "../../../../../components/learning-path/progress-sync";
import { StepDetail } from "../../../../../components/learning-path/step-detail";
import { getT } from "../../../../../i18n/server";
import { getRequestUser } from "../../../../../lib/supabase/auth-server";
import { RoadmapError } from "../../../../../modules/learning-path/errors";
import { getLearningPathStep } from "../../../../../modules/learning-path/repository";

export const dynamic = "force-dynamic";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default async function LearningPathStepPage({ params }: { params: Promise<{ stepId: string }> }) {
  const { stepId } = await params;
  const user = await getRequestUser();
  if (!user) redirect(`/auth/sign-in?next=${encodeURIComponent(`/learning-path/steps/${stepId}`)}`);
  if (!uuidPattern.test(stepId)) notFound();
  const step = await getLearningPathStep(user.id, stepId).catch((error: unknown) => {
    if (error instanceof RoadmapError && error.code === "NOT_FOUND") notFound();
    throw error;
  });
  return (
    <div className="lp-page">
      {step.roadmapActive && <ProgressSync />}
      <StepDetail step={step} t={await getT()} />
    </div>
  );
}
