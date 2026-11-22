import { redirect } from "next/navigation";
import { HomeView } from "../../../components/dashboard/home-view";
import type { RoadmapCardModel } from "../../../components/dashboard/roadmap-today-card";
import { getRequestUser } from "../../../lib/supabase/auth-server";
import { formatLearnerDate } from "../../../modules/dashboard/format-date";
import { chooseNextLesson } from "../../../modules/dashboard/next-lesson";
import { getDashboard } from "../../../modules/dashboard/repository";
import { getWeeklyLeaderboard } from "../../../modules/leaderboard/repository";
import { getLearningResumeSummary } from "../../../modules/vocabulary-learning/repository";
import { getLearningPathOverview } from "../../../modules/learning-path/repository";
import { getLocale } from "../../../i18n/server";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getRequestUser();
  if (!user) redirect("/auth/sign-in?next=/dashboard");
  const [dashboard, resume, board, roadmap] = await Promise.all([
    getDashboard(user.id),
    // The card falls back to a topic recommendation if the resume lookup fails.
    getLearningResumeSummary(user.id).catch(() => null),
    // The leaderboard card is optional; the home page never fails because of it.
    getWeeklyLeaderboard(user.id).catch(() => null),
    // Read-only roadmap card; on failure the usual next-lesson card shows instead.
    getLearningPathOverview(user.id)
      .then((overview): RoadmapCardModel => overview.roadmap ? {
        step: overview.steps.find((step) => step.id === overview.currentStepId) ?? null,
        review: overview.review,
        today: overview.today,
        completedSteps: overview.progress.completedSteps,
        totalSteps: overview.progress.totalSteps,
      } : null)
      .catch(() => undefined),
  ]);
  const top = dashboard.recommendations[0];
  const lesson = chooseNextLesson({
    resume,
    recommendation: top ? { slug: top.slug, name: top.name, level: top.level } : null,
  });
  const todayLabel = formatLearnerDate(new Date(), { weekday: "long", day: "numeric", month: "long" }, dashboard.profile.timezone, await getLocale());

  return <HomeView board={board} dashboard={dashboard} lesson={lesson} roadmap={roadmap} todayLabel={todayLabel} />;
}
