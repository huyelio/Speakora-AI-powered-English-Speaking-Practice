import "server-only";
import { getSupabaseAdminClient } from "../../lib/supabase/server";
import { auditRange, type AuditFilters } from "./audit-filters";

export type AuditEntry = {
  id: string;
  actorId: string | null;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  metadata: Record<string, unknown>;
  createdAt: string;
};

export async function listAuditEntries(filters: AuditFilters) {
  const db = getSupabaseAdminClient();
  let query = db.from("admin_audit_logs").select("*", { count: "exact" });
  if (filters.action) query = query.eq("action", filters.action);
  if (filters.entityType) query = query.eq("entity_type", filters.entityType);
  if (filters.entityId) query = query.eq("entity_id", filters.entityId);
  if (filters.actor) query = query.eq("actor_user_id", filters.actor);
  const { fromInstant, toInstant } = auditRange(filters);
  if (fromInstant) query = query.gte("created_at", fromInstant);
  if (toInstant) query = query.lt("created_at", toInstant);
  const start = (filters.page - 1) * filters.pageSize;
  const { data, error, count } = await query.order("created_at", { ascending: false }).range(start, start + filters.pageSize - 1);
  if (error) throw new Error("Unable to load the audit log.");

  const actorIds = [...new Set((data ?? []).map((row) => row.actor_user_id).filter(Boolean))];
  const names = new Map<string, string>();
  if (actorIds.length) {
    const profiles = await db.from("profiles").select("user_id, display_name").in("user_id", actorIds);
    if (profiles.error) throw new Error("Unable to load audit actors.");
    for (const profile of profiles.data ?? []) if (profile.display_name) names.set(profile.user_id, profile.display_name);
  }

  const items: AuditEntry[] = (data ?? []).map((row) => ({
    id: row.id,
    actorId: row.actor_user_id,
    actorName: row.actor_user_id ? names.get(row.actor_user_id) ?? null : null,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    before: row.before,
    after: row.after,
    metadata: row.metadata ?? {},
    createdAt: row.created_at,
  }));
  return { items, total: count ?? 0, page: filters.page, pageSize: filters.pageSize };
}
