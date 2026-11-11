import { CEFR_LEVELS, VOCABULARY_LEVELS, VOCABULARY_STATUSES } from "../../vocabulary/import-rows";
import { AdminError } from "../errors";
import { isUuid } from "../ids";

export type VocabularyFilters = {
  topicId: string | null;
  level: string | null;
  cefr: string | null;
  status: string | null;
  q: string | null;
  page: number;
  pageSize: number;
};

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

function get(params: Params, key: string): string {
  const value = params instanceof URLSearchParams ? params.get(key) : params[key];
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

export function readVocabularyFilters(params: Params): VocabularyFilters {
  const topicId = get(params, "topicId").toLowerCase() || null;
  const level = get(params, "level").toUpperCase() || null;
  const cefr = get(params, "cefr").toUpperCase() || null;
  const status = get(params, "status").toUpperCase() || null;
  // PostgREST's or() filter syntax treats these characters as separators.
  const q = get(params, "q").replace(/[,()%*\\"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100) || null;
  const page = Number(get(params, "page") || 1);
  if ((topicId && !isUuid(topicId)) || (level && !(VOCABULARY_LEVELS as readonly string[]).includes(level))
    || (cefr && cefr !== "NONE" && !(CEFR_LEVELS as readonly string[]).includes(cefr))
    || (status && !(VOCABULARY_STATUSES as readonly string[]).includes(status))
    || !Number.isInteger(page) || page < 1 || page > 10_000) {
    throw new AdminError("INVALID_INPUT", "Bộ lọc chưa hợp lệ.");
  }
  return { topicId, level, cefr, status, q, page, pageSize: 25 };
}

export function vocabularyFiltersQuery(filters: VocabularyFilters, page = filters.page) {
  const params = new URLSearchParams();
  for (const key of ["topicId", "level", "cefr", "status", "q"] as const) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  if (page > 1) params.set("page", String(page));
  return params.toString();
}
