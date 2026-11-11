import { DIFFICULTIES, MODES, STATUSES } from "../../questions/csv";
import { AdminError } from "../errors";
import { isUuid } from "../ids";

export type QuestionFilters = {
  mode: string | null;
  topicId: string | null;
  difficulty: string | null;
  status: string | null;
  q: string | null;
  page: number;
  pageSize: number;
};

export const DEFAULT_PAGE_SIZE = 25;

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

function get(params: Params, key: string): string {
  const value = params instanceof URLSearchParams ? params.get(key) : params[key];
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

function invalid(): never {
  throw new AdminError("INVALID_INPUT", "Bộ lọc chưa hợp lệ.");
}

/** Shared by the questions page (searchParams) and GET /api/admin/questions. Empty values mean "any". */
export function readQuestionFilters(params: Params): QuestionFilters {
  const mode = get(params, "mode").toUpperCase() || null;
  const topicId = get(params, "topicId").toLowerCase() || null;
  const difficulty = get(params, "difficulty").toUpperCase() || null;
  const status = get(params, "status").toUpperCase() || null;
  // PostgREST's or() filter syntax treats these characters as separators, so they are dropped from search.
  const q = get(params, "q").replace(/[,()%*\\"]/g, " ").replace(/\s+/g, " ").trim().slice(0, 100) || null;
  const page = Number(get(params, "page") || 1);
  const pageSize = Number(get(params, "pageSize") || DEFAULT_PAGE_SIZE);

  if ((mode && !MODES.has(mode)) || (topicId && !isUuid(topicId)) || (difficulty && !DIFFICULTIES.has(difficulty))
    || (status && !STATUSES.has(status)) || !Number.isInteger(page) || page < 1 || page > 10_000
    || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) invalid();

  return { mode, topicId, difficulty, status, q, page, pageSize };
}

export function pageRange(filters: Pick<QuestionFilters, "page" | "pageSize">): [number, number] {
  const from = (filters.page - 1) * filters.pageSize;
  return [from, from + filters.pageSize - 1];
}
