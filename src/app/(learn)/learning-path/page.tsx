import { redirect } from "next/navigation";
import React from "react";
import { ProgressSync } from "../../../components/learning-path/progress-sync";
import { RoadmapOverview } from "../../../components/learning-path/roadmap-overview";
import { RoadmapSetup } from "../../../components/learning-path/roadmap-setup";
import { getT } from "../../../i18n/server";
import { getRequestUser } from "../../../lib/supabase/auth-server";
import { defaultGoalCode } from "../../../modules/learning-path/goals";
import { getLearningPathOverview } from "../../../modules/learning-path/repository";
import { dailyGoalMinutes } from "../../../modules/profile/types";
import { getProfile } from "../../../modules/profile/repository";

export const dynamic = "force-dynamic";

export default async function LearningPathPage() {
  const user = await getRequestUser();
  if (!user) redirect("/auth/sign-in?next=/learning-path");
  const profile = await getProfile(user.id);
  const [overview, t] = await Promise.all([
    getLearningPathOverview(user.id),
    getT(),
  ]);
  const profileMinutes = profile?.dailyGoalMinutes;

  return (
    <div className="lp-page">
      <header className="a5-hub-head">
        <h1>
          {t("Lộ trình")} <i>{t("học")}</i>
        </h1>
        {/* <p>{t("Các bước học theo thứ tự, phù hợp với mục tiêu và thời gian của bạn.")}</p> */}
      </header>
      {overview.pageState === "EMPTY" ? (
        <RoadmapSetup
          initial={{
            goalCode: defaultGoalCode(profile?.learningPurposes),
            contentLevel: profile?.currentLevel ?? "A1",
            minutesPerDay: dailyGoalMinutes.includes(
              profileMinutes as (typeof dailyGoalMinutes)[number],
            )
              ? profileMinutes!
              : 15,
          }}
          levelSource={
            profile?.currentLevel ? (profile.levelSource ?? null) : null
          }
        />
      ) : (
        <>
          <ProgressSync />
          <RoadmapOverview overview={overview} />
        </>
      )}
    </div>
  );
}
