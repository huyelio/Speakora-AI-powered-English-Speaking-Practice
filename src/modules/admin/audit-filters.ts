import { AdminError } from "./errors";
import { isUuid } from "./ids";

export type AuditFilters = {
  action: string | null;
  entityType: string | null;
  entityId: string | null;
  actor: string | null;
  /** Calendar days (YYYY-MM-DD) in Vietnam time, inclusive. */
  from: string | null;
  to: string | null;
  page: number;
  pageSize: number;
};

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

function get(params: Params, key: string): string {
  const value = params instanceof URLSearchParams ? params.get(key) : params[key];
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function readAuditFilters(params: Params): AuditFilters {
  const action = get(params, "action").toUpperCase() || null;
  const entityType = get(params, "entityType").toLowerCase() || null;
  const entityId = get(params, "entityId") || null;
  const actor = get(params, "actor").toLowerCase() || null;
  const from = get(params, "from") || null;
  const to = get(params, "to") || null;
  const page = Number(get(params, "page") || 1);
  if ((action && !/^[A-Z][A-Z_]{1,63}$/.test(action)) || (entityType && !/^[a-z_]{1,40}$/.test(entityType))
    || (entityId && entityId.length > 100) || (actor && !isUuid(actor))
    || (from && (!DAY.test(from) || Number.isNaN(Date.parse(from)))) || (to && (!DAY.test(to) || Number.isNaN(Date.parse(to))))
    || !Number.isInteger(page) || page < 1 || page > 10_000) {
    throw new AdminError("INVALID_INPUT", "Bộ lọc chưa hợp lệ.");
  }
  return { action, entityType, entityId, actor, from, to, page, pageSize: 50 };
}

/** Turns the inclusive Vietnam-time day range into created_at bounds ([from, to)). */
export function auditRange(filters: Pick<AuditFilters, "from" | "to">) {
  const nextDay = (day: string) => {
    const date = new Date(`${day}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + 1);
    return date.toISOString().slice(0, 10);
  };
  return {
    fromInstant: filters.from ? `${filters.from}T00:00:00+07:00` : null,
    toInstant: filters.to ? `${nextDay(filters.to)}T00:00:00+07:00` : null,
  };
}
