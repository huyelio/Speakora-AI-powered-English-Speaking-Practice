import "server-only";
import { getSupabaseAdminClient } from "../../lib/supabase/server";
import { mapDashboardStats, type DashboardStats, type FailedJob } from "./stats-map";

export async function getDashboardStats(days: number): Promise<DashboardStats> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_dashboard_stats", { p_days: days });
  if (error || !data) throw new Error("Unable to load admin statistics.");
  return mapDashboardStats(data);
}

/** Read-only: the most recently failed STT/assessment jobs for the dashboard. */
export async function listRecentFailedJobs(limit = 8): Promise<FailedJob[]> {
  const { data, error } = await getSupabaseAdminClient()
    .from("processing_jobs")
    .select("id, session_id, job_type, error_message, attempt_count, updated_at")
    .eq("status", "FAILED")
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error("Unable to load failed jobs.");
  return (data ?? []).map((row) => ({
    id: row.id,
    sessionId: row.session_id,
    jobType: row.job_type,
    errorMessage: row.error_message ?? null,
    attempts: row.attempt_count,
    failedAt: row.updated_at,
  }));
}
