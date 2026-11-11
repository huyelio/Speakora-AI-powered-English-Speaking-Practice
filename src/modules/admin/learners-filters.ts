import { AdminError } from "./errors";

export type LearnerFilters = { q: string | null; status: "LOCKED" | "ADMIN" | null; page: number; pageSize: number };

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

function get(params: Params, key: string): string {
  const value = params instanceof URLSearchParams ? params.get(key) : params[key];
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

export function readLearnerFilters(params: Params): LearnerFilters {
  // The RPC builds an ILIKE pattern, so LIKE wildcards and escapes are dropped.
  const q = get(params, "q").replace(/[%_\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100) || null;
  const status = get(params, "status").toUpperCase() || null;
  const page = Number(get(params, "page") || 1);
  if ((status && status !== "LOCKED" && status !== "ADMIN") || !Number.isInteger(page) || page < 1 || page > 10_000) {
    throw new AdminError("INVALID_INPUT", "Bộ lọc chưa hợp lệ.");
  }
  return { q, status: status as LearnerFilters["status"], page, pageSize: 25 };
}

export function learnerFiltersQuery(filters: LearnerFilters, page = filters.page) {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);
  if (page > 1) params.set("page", String(page));
  return params.toString();
}

export function readLockReason(body: Record<string, unknown>): string {
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 3 || reason.length > 500) {
    throw new AdminError("INVALID_INPUT", "Lý do khóa cần từ 3 đến 500 ký tự.", 400, { fields: { reason: "Lý do khóa cần từ 3 đến 500 ký tự." } });
  }
  return reason;
}
