import "server-only";
import { getSupabaseAdminClient } from "../../lib/supabase/server";
import { fromRpcError } from "./errors";
import type { LearnerFilters } from "./learners-filters";

export type LearnerRow = {
  id: string;
  email: string | null;
  displayName: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  lastActiveAt: string | null;
  onboarded: boolean;
  isAdmin: boolean;
  xp: number;
  lockedAt: string | null;
  lockReason: string | null;
};

export type LearnerSession = { kind: string; id: string; status: string; createdAt: string; topic: string | null };

export type LearnerDetail = {
  id: string;
  email: string | null;
  displayName: string | null;
  level: string | null;
  createdAt: string;
  lastSignInAt: string | null;
  onboarded: boolean;
  isAdmin: boolean;
  lock: { reason: string; lockedAt: string; lockedBy: string | null } | null;
  xp: number;
  currentStreak: number;
  longestStreak: number;
  sessions: Record<"PRACTICE" | "PRONUNCIATION" | "VOCABULARY" | "CONVERSATION", number>;
  recent: LearnerSession[];
};

type Db = Record<string, any>;
const notFound = { NOT_FOUND: "Không tìm thấy người học." };

export function mapLearnerRow(row: Db): LearnerRow {
  return {
    id: row.id,
    email: row.email ?? null,
    displayName: row.display_name ?? null,
    createdAt: row.created_at,
    lastSignInAt: row.last_sign_in_at ?? null,
    lastActiveAt: row.last_active_at ?? null,
    onboarded: Boolean(row.onboarded),
    isAdmin: Boolean(row.is_admin),
    xp: Number(row.xp ?? 0),
    lockedAt: row.locked_at ?? null,
    lockReason: row.lock_reason ?? null,
  };
}

export function mapLearnerDetail(row: Db): LearnerDetail {
  return {
    id: row.id,
    email: row.email ?? null,
    displayName: row.display_name ?? null,
    level: row.level ?? null,
    createdAt: row.created_at,
    lastSignInAt: row.last_sign_in_at ?? null,
    onboarded: Boolean(row.onboarded),
    isAdmin: Boolean(row.is_admin),
    lock: row.lock ? { reason: row.lock.reason, lockedAt: row.lock.locked_at, lockedBy: row.lock.locked_by ?? null } : null,
    xp: Number(row.xp ?? 0),
    currentStreak: Number(row.current_streak ?? 0),
    longestStreak: Number(row.longest_streak ?? 0),
    sessions: {
      PRACTICE: Number(row.sessions?.PRACTICE ?? 0),
      PRONUNCIATION: Number(row.sessions?.PRONUNCIATION ?? 0),
      VOCABULARY: Number(row.sessions?.VOCABULARY ?? 0),
      CONVERSATION: Number(row.sessions?.CONVERSATION ?? 0),
    },
    recent: ((row.recent ?? []) as Db[]).map((session) => ({ kind: session.kind, id: session.id, status: session.status, createdAt: session.created_at, topic: session.topic ?? null })),
  };
}

export async function listLearners(filters: LearnerFilters) {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_list_learners", {
    p_q: filters.q, p_status: filters.status, p_limit: filters.pageSize, p_offset: (filters.page - 1) * filters.pageSize,
  });
  if (error || !data) throw new Error("Unable to list learners.");
  return { items: ((data.items ?? []) as Db[]).map(mapLearnerRow), total: Number(data.total ?? 0), page: filters.page, pageSize: filters.pageSize };
}

export async function getLearner(id: string): Promise<LearnerDetail> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_get_learner", { p_user_id: id });
  if (error) throw fromRpcError(error, "Unable to load learner.", notFound);
  return mapLearnerDetail(data);
}

/** The lock and unlock history, newest first, from the audit log. */
export async function listLockHistory(id: string) {
  const { data, error } = await getSupabaseAdminClient()
    .from("admin_audit_logs")
    .select("id, action, actor_user_id, before, after, created_at")
    .eq("entity_type", "user")
    .eq("entity_id", id)
    .in("action", ["USER_LOCK", "USER_UNLOCK"])
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error("Unable to load lock history.");
  return (data ?? []).map((row: Db) => ({
    id: row.id as string,
    action: row.action as "USER_LOCK" | "USER_UNLOCK",
    actorId: (row.actor_user_id ?? null) as string | null,
    reason: (row.after?.reason ?? row.before?.reason ?? null) as string | null,
    createdAt: row.created_at as string,
  }));
}

export async function lockLearner(actorId: string, id: string, reason: string) {
  const { error } = await getSupabaseAdminClient().rpc("admin_lock_user", { p_actor: actorId, p_user_id: id, p_reason: reason });
  if (error) throw fromRpcError(error, "Unable to lock the account.", notFound);
  return { locked: true };
}

export async function unlockLearner(actorId: string, id: string) {
  const { error } = await getSupabaseAdminClient().rpc("admin_unlock_user", { p_actor: actorId, p_user_id: id });
  if (error) throw fromRpcError(error, "Unable to unlock the account.", notFound);
  return { locked: false };
}
