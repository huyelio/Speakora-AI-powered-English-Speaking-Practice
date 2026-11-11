import { redirect } from "next/navigation";
import React from "react";
import { RoadmapSetup } from "../../../../components/learning-path/roadmap-setup";
import { getT } from "../../../../i18n/server";
import { getRequestUser } from "../../../../lib/supabase/auth-server";
import { getActiveRoadmap } from "../../../../modules/learning-path/repository";
import { getProfile } from "../../../../modules/profile/repository";

export const dynamic = "force-dynamic";

export default async function LearningPathSettingsPage() {
  const user = await getRequestUser();
  if (!user) redirect("/auth/sign-in?next=/learning-path/settings");
  const [roadmap, profile, t] = await Promise.all([getActiveRoadmap(user.id), getProfile(user.id), getT()]);
  if (!roadmap) redirect("/learning-path");
  const settings = { goalCode: roadmap.goalCode, contentLevel: roadmap.contentLevel, minutesPerDay: roadmap.minutesPerDay };

  return (
    <div className="lp-page">
      <header className="a5-hub-head">
        <h1>{t("Điều chỉnh")} <i>{t("lộ trình")}</i></h1>
        <p>{t("Đổi thời gian giữ nguyên các bước. Đổi mục tiêu hoặc mức nội dung tạo lộ trình mới và giữ lịch sử đã học.")}</p>
      </header>
      <RoadmapSetup initial={settings} current={{ settings, revision: roadmap.revision }} levelSource={profile?.levelSource ?? null} />
    </div>
  );
}
