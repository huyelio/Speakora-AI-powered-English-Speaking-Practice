import "server-only";
import { getSupabaseAdminClient } from "../../../lib/supabase/server";
import { AdminError, fromRpcError } from "../errors";
import type { VocabularyFilters } from "./filters";
import { toWordRpcFields, type CreateWordInput, type UpdateWordInput } from "./input";

export type WordRow = {
  id: string;
  topicId: string;
  word: string;
  meaningVi: string;
  definitionEn: string | null;
  exampleSentence: string;
  pronunciationIpa: string | null;
  level: string;
  cefrLevel: string | null;
  status: string;
  source: string | null;
  sourceRef: string | null;
  updatedAt: string;
};

export type GeneralTopic = { id: string; slug: string; name: string; isActive: boolean };

type Db = Record<string, any>;
const columns = "id, topic_id, word, meaning_vi, definition_en, example_sentence, pronunciation_ipa, level, cefr_level, status, source, source_ref, updated_at";
const messages = {
  NOT_FOUND: "Không tìm thấy từ vựng.",
  VERSION_CONFLICT: "Từ này vừa được người khác sửa. Hãy tải lại trang rồi sửa lại.",
  INVALID_REFERENCE: "Chủ đề phải thuộc chế độ General.",
};

export function mapWordRow(row: Db): WordRow {
  return {
    id: row.id,
    topicId: row.topic_id,
    word: row.word,
    meaningVi: row.meaning_vi,
    definitionEn: row.definition_en ?? null,
    exampleSentence: row.example_sentence,
    pronunciationIpa: row.pronunciation_ipa ?? null,
    level: row.level,
    cefrLevel: row.cefr_level ?? null,
    status: row.status,
    source: row.source ?? null,
    sourceRef: row.source_ref ?? null,
    updatedAt: row.updated_at,
  };
}

/** Words hang off General-mode topics only. */
export async function listGeneralTopics(): Promise<{ modeId: string; topics: GeneralTopic[] }> {
  const db = getSupabaseAdminClient();
  const mode = await db.from("practice_modes").select("id").eq("code", "GENERAL").maybeSingle();
  if (mode.error || !mode.data) throw new Error("General practice mode is unavailable.");
  const topics = await db.from("topics").select("id, slug, name, is_active").eq("mode_id", mode.data.id).order("name");
  if (topics.error) throw new Error("Unable to load topics.");
  return {
    modeId: mode.data.id,
    topics: (topics.data ?? []).map((topic: Db) => ({ id: topic.id, slug: topic.slug, name: topic.name, isActive: topic.is_active })),
  };
}

export async function listWords(filters: VocabularyFilters) {
  let query = getSupabaseAdminClient().from("vocabulary_items").select(columns, { count: "exact" });
  if (filters.topicId) query = query.eq("topic_id", filters.topicId);
  if (filters.level) query = query.eq("level", filters.level);
  if (filters.cefr === "NONE") query = query.is("cefr_level", null);
  else if (filters.cefr) query = query.eq("cefr_level", filters.cefr);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.q) query = query.or(`word.ilike.*${filters.q}*,meaning_vi.ilike.*${filters.q}*`);
  const from = (filters.page - 1) * filters.pageSize;
  const { data, error, count } = await query.order("word").order("id").range(from, from + filters.pageSize - 1);
  if (error) throw new Error("Unable to list vocabulary.");
  return { items: (data ?? []).map(mapWordRow), total: count ?? 0, page: filters.page, pageSize: filters.pageSize };
}

export async function getWord(id: string): Promise<{ word: WordRow; usage: { learners: number; sessions: number } }> {
  const db = getSupabaseAdminClient();
  const [word, usage] = await Promise.all([
    db.from("vocabulary_items").select(columns).eq("id", id).maybeSingle(),
    db.rpc("admin_vocabulary_usage", { p_item_id: id }),
  ]);
  if (word.error || usage.error) throw new Error("Unable to load word.");
  if (!word.data) throw new AdminError("NOT_FOUND", messages.NOT_FOUND, 404);
  return { word: mapWordRow(word.data), usage: { learners: Number(usage.data?.learners ?? 0), sessions: Number(usage.data?.sessions ?? 0) } };
}

export async function createWord(actorId: string, input: CreateWordInput): Promise<WordRow> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_save_vocabulary_item", {
    p_actor: actorId, p_item_id: null, p_expected_updated_at: null, p_fields: toWordRpcFields(input),
  });
  if (error) throw fromRpcError(error, "Unable to create word.", messages);
  return mapWordRow(data);
}

export async function updateWord(actorId: string, id: string, input: UpdateWordInput): Promise<WordRow> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_save_vocabulary_item", {
    p_actor: actorId, p_item_id: id, p_expected_updated_at: input.expectedUpdatedAt, p_fields: toWordRpcFields(input),
  });
  if (error) throw fromRpcError(error, "Unable to update word.", messages);
  return mapWordRow(data);
}

export async function setWordStatus(actorId: string, id: string, status: string): Promise<WordRow> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_set_vocabulary_status", { p_actor: actorId, p_item_id: id, p_status: status });
  if (error) throw fromRpcError(error, "Unable to change word status.", messages);
  return mapWordRow(data);
}
