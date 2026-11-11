import { AdminError } from "./errors";

export const JOB_STATUSES = ["QUEUED", "RUNNING", "SUCCEEDED", "FAILED"] as const;
export const JOB_TYPES = ["STT", "ASSESSMENT"] as const;
export const JOBS_PAGE_SIZE = 25;

export type JobFilters = {
  /** null means every status; the page defaults to FAILED. */
  status: string | null;
  type: string | null;
  from: string | null;
  to: string | null;
  q: string | null;
  page: number;
  pageSize: number;
};

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

function get(params: Params, key: string): string {
  const value = params instanceof URLSearchParams ? params.get(key) : params[key];
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function readJobFilters(params: Params): JobFilters {
  const rawStatus = get(params, "status").toUpperCase();
  const status = rawStatus === "" ? "FAILED" : rawStatus === "ALL" ? null : rawStatus;
  const type = get(params, "type").toUpperCase() || null;
  const from = get(params, "from") || null;
  const to = get(params, "to") || null;
  // The RPC builds an ILIKE pattern, so LIKE wildcards and escapes are dropped.
  const q = get(params, "q").replace(/[%_\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100) || null;
  const page = Number(get(params, "page") || 1);
  if ((status && !(JOB_STATUSES as readonly string[]).includes(status)) || (type && !(JOB_TYPES as readonly string[]).includes(type))
    || (from && (!DAY.test(from) || Number.isNaN(Date.parse(from)))) || (to && (!DAY.test(to) || Number.isNaN(Date.parse(to))))
    || !Number.isInteger(page) || page < 1 || page > 10_000) {
    throw new AdminError("INVALID_INPUT", "Bộ lọc chưa hợp lệ.");
  }
  return { status, type, from, to, q, page, pageSize: JOBS_PAGE_SIZE };
}

/** The query string for a filter set; status "ALL" is kept explicit because empty means FAILED. */
export function jobFiltersQuery(filters: JobFilters, page = filters.page) {
  const params = new URLSearchParams();
  params.set("status", filters.status ?? "ALL");
  for (const key of ["type", "from", "to", "q"] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("page", String(page));
  return params.toString();
}
