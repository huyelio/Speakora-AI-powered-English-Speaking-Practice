import "server-only";
import { getSupabaseAdminClient } from "../../lib/supabase/server";
import { AdminError, fromRpcError } from "./errors";
import type { JobFilters } from "./jobs-filters";

export type JobRow = {
  id: string;
  sessionId: string;
  jobType: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
  sessionStatus: string;
  sessionMode: string;
  isGuest: boolean;
  ownerEmail: string | null;
};

type Db = Record<string, any>;

export function mapJobRow(row: Db): JobRow {
  return {
    id: row.id,
    sessionId: row.session_id,
    jobType: row.job_type,
    status: row.status,
    attempts: row.attempt_count,
    maxAttempts: row.max_attempts,
    errorMessage: row.error_message ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    sessionStatus: row.session_status,
    sessionMode: row.session_mode,
    isGuest: Boolean(row.is_guest),
    ownerEmail: row.owner_email ?? null,
  };
}

export async function listJobs(filters: JobFilters) {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_list_jobs", {
    p_status: filters.status,
    p_job_type: filters.type,
    p_from: filters.from,
    p_to: filters.to,
    p_q: filters.q,
    p_limit: filters.pageSize,
    p_offset: (filters.page - 1) * filters.pageSize,
  });
  if (error || !data) throw new Error("Unable to list processing jobs.");
  return { items: ((data.items ?? []) as Db[]).map(mapJobRow), total: Number(data.total ?? 0), page: filters.page, pageSize: filters.pageSize };
}

/** Restarts every failed job of a FAILED session. Nothing to retry is a 409, not a silent success. */
export async function retrySessionJobs(actorId: string, sessionId: string): Promise<{ retried: number }> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_retry_session_jobs", { p_actor: actorId, p_session_id: sessionId });
  if (error) {
    const mapped = fromRpcError(error, "Unable to retry jobs.");
    if (mapped instanceof AdminError && mapped.code === "NOT_FOUND") throw new AdminError("NOT_FOUND", "Không tìm thấy phiên luyện.", 404);
    throw mapped;
  }
  const retried = Number(data?.retried ?? 0);
  if (retried === 0) throw new AdminError("NOT_RETRYABLE", "Phiên này không còn job lỗi để chạy lại (có thể đã được thử lại).", 409);
  return { retried };
}
