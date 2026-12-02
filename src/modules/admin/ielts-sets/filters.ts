import { AdminError } from "../errors";

export const ieltsSetStatuses = ["DRAFT", "PUBLISHED", "ARCHIVED"] as const;

export type IeltsSetFilters = { status: string | null; q: string | null; page: number; pageSize: number };

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

function get(params: Params, key: string): string {
  const value = params instanceof URLSearchParams ? params.get(key) : params[key];
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

export function readIeltsSetFilters(params: Params): IeltsSetFilters {
  const status = get(params, "status").toUpperCase() || null;
  // PostgREST's or() filter syntax treats these characters as separators.
  const q = get(params, "q").replace(/[,()%*\\"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100) || null;
  const page = Number(get(params, "page") || 1);
  if ((status && !(ieltsSetStatuses as readonly string[]).includes(status)) || !Number.isInteger(page) || page < 1 || page > 10_000) {
    throw new AdminError("INVALID_INPUT", "Bộ lọc chưa hợp lệ.");
  }
  return { status, q, page, pageSize: 25 };
}

export function ieltsSetFiltersQuery(filters: IeltsSetFilters, page = filters.page) {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.q) params.set("q", filters.q);
  if (page > 1) params.set("page", String(page));
  return params.toString();
}
