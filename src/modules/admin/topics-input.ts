import { msg } from "../../i18n/translate";
import { DIFFICULTIES, MODES, SLUG_PATTERN } from "../questions/csv";
import { AdminError } from "./errors";
import { isUuid } from "./ids";

export type TopicRow = {
  id: string;
  modeId: string | null;
  modeCode: string | null;
  name: string;
  slug: string;
  description: string | null;
  difficulty: string | null;
  isActive: boolean;
  updatedAt: string | null;
  questionsActive: number;
  questionsTotal: number;
  wordsActive: number;
  wordsTotal: number;
  sessions: number;
};

export type TopicFields = { name: string; description: string | null; difficulty: string | null };
export type CreateTopicInput = TopicFields & { modeId: string; slug: string; isActive: boolean };

export const topicFieldMessages = {
  name: msg("Tên chủ đề cần từ 2 đến 120 ký tự."),
  slug: msg("Slug gồm chữ thường, số và dấu gạch ngang, ví dụ daily-routine."),
  description: msg("Mô tả tối đa 1000 ký tự."),
  reference: msg("Lựa chọn chưa hợp lệ."),
};

type Fields = Record<string, string>;

function readShared(body: Record<string, unknown>, fields: Fields): TopicFields {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (name.length < 2 || name.length > 120) fields.name = topicFieldMessages.name;
  const description = typeof body.description === "string" && body.description.trim() ? body.description.trim() : null;
  if (description && description.length > 1000) fields.description = topicFieldMessages.description;
  const difficulty = typeof body.difficulty === "string" && body.difficulty ? body.difficulty.toUpperCase() : null;
  if (difficulty && !DIFFICULTIES.has(difficulty)) fields.difficulty = topicFieldMessages.reference;
  return { name, description, difficulty };
}

function fail(fields: Fields): never {
  throw new AdminError("INVALID_INPUT", "Thông tin chủ đề chưa hợp lệ.", 400, { fields });
}

export function readCreateTopic(body: Record<string, unknown>): CreateTopicInput {
  const fields: Fields = {};
  const shared = readShared(body, fields);
  const slug = typeof body.slug === "string" ? body.slug.trim().toLowerCase() : "";
  if (!SLUG_PATTERN.test(slug) || slug.length > 80) fields.slug = topicFieldMessages.slug;
  if (!isUuid(body.modeId)) fields.modeId = topicFieldMessages.reference;
  if (Object.keys(fields).length) fail(fields);
  return { ...shared, modeId: String(body.modeId), slug, isActive: body.isActive === true };
}

export function readUpdateTopic(body: Record<string, unknown>): TopicFields {
  const fields: Fields = {};
  const shared = readShared(body, fields);
  if (Object.keys(fields).length) fail(fields);
  return shared;
}

export function readTopicActive(body: Record<string, unknown>): boolean {
  if (typeof body.active !== "boolean") throw new AdminError("INVALID_INPUT", "Thông tin chưa hợp lệ.");
  return body.active;
}

export type TopicFilters = { mode: string | null; visibility: "ALL" | "VISIBLE" | "HIDDEN"; q: string | null };

type Params = URLSearchParams | Record<string, string | string[] | undefined>;

function get(params: Params, key: string): string {
  const value = params instanceof URLSearchParams ? params.get(key) : params[key];
  return (Array.isArray(value) ? value[0] : value ?? "").trim();
}

export function readTopicFilters(params: Params): TopicFilters {
  const mode = get(params, "mode").toUpperCase() || null;
  const visibility = (get(params, "visibility").toUpperCase() || "ALL") as TopicFilters["visibility"];
  const q = get(params, "q").slice(0, 100) || null;
  if ((mode && !MODES.has(mode)) || !["ALL", "VISIBLE", "HIDDEN"].includes(visibility)) {
    throw new AdminError("INVALID_INPUT", "Bộ lọc chưa hợp lệ.");
  }
  return { mode, visibility, q };
}

/** About 36 topics: filtering happens in memory after one RPC. */
export function filterTopics(rows: TopicRow[], filters: TopicFilters): TopicRow[] {
  const q = filters.q?.toLowerCase();
  return rows.filter((row) => (!filters.mode || row.modeCode === filters.mode)
    && (filters.visibility === "ALL" || row.isActive === (filters.visibility === "VISIBLE"))
    && (!q || row.name.toLowerCase().includes(q) || row.slug.includes(q)));
}

export function mapTopicRow(row: Record<string, any>): TopicRow {
  return {
    id: row.id,
    modeId: row.mode_id ?? null,
    modeCode: row.mode_code ?? null,
    name: row.name,
    slug: row.slug,
    description: row.description ?? null,
    difficulty: row.difficulty_level ?? null,
    isActive: Boolean(row.is_active),
    updatedAt: row.updated_at ?? null,
    questionsActive: Number(row.questions_active ?? 0),
    questionsTotal: Number(row.questions_total ?? 0),
    wordsActive: Number(row.words_active ?? 0),
    wordsTotal: Number(row.words_total ?? 0),
    sessions: Number(row.sessions ?? 0),
  };
}
