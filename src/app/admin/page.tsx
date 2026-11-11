import { DashboardView } from "../../components/admin/dashboard-view";
import { getDashboardStats, listRecentFailedJobs } from "../../modules/admin/stats";
import { readStatWindow } from "../../modules/admin/stats-map";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  let days: number;
  try {
    days = readStatWindow((await searchParams).days);
  } catch {
    days = 30;
  }
  const [stats, failedJobs] = await Promise.all([getDashboardStats(days), listRecentFailedJobs()]);
  return <DashboardView stats={stats} failedJobs={failedJobs} days={days} />;
}
