import "server-only";
import { createHash } from "node:crypto";
import { getSupabaseAdminClient } from "../../../lib/supabase/server";
import { validateJsonl, vocabularyKey, type VocabularyRecord } from "../../vocabulary/import-rows";
import { AdminError } from "../errors";
import { canCommit, type ImportPreview } from "../questions/preview";
import { buildVocabularyPreview, toVocabularyRows, type ExistingWord } from "./preview";
import { listGeneralTopics } from "./repository";

export const MAX_VOCABULARY_IMPORT_BYTES = 2_000_000;
export type VocabularyFile = { name: string; text: string };

export async function readVocabularyFile(form: FormData): Promise<VocabularyFile> {
  const file = form.get("file");
  if (!(file instanceof File) || !/\.(jsonl|ndjson)$/i.test(file.name)) throw new AdminError("INVALID_INPUT", "Hãy chọn một tệp .jsonl.");
  if (file.size > MAX_VOCABULARY_IMPORT_BYTES) throw new AdminError("FILE_TOO_LARGE", "Tệp lớn hơn 2 MB.", 413);
  return { name: file.name, text: await file.text() };
}

export function hashVocabularyFile(file: VocabularyFile) {
  return createHash("sha256").update(file.text, "utf8").digest("hex");
}

async function loadExisting(records: VocabularyRecord[], slugById: Map<string, string>): Promise<Map<string, ExistingWord>> {
  const existing = new Map<string, ExistingWord>();
  const wanted = new Set(records.map((record) => vocabularyKey(record.source, record.sourceRef)));
  const refs = [...new Set(records.map((record) => record.sourceRef))];
  for (let i = 0; i < refs.length; i += 100) {
    const { data, error } = await getSupabaseAdminClient()
      .from("vocabulary_items")
      .select("source, source_ref, topic_id, word, meaning_vi, definition_en, example_sentence, pronunciation_ipa, level, cefr_level, status")
      .in("source_ref", refs.slice(i, i + 100));
    if (error) throw new Error("Unable to load existing vocabulary.");
    for (const row of data ?? []) {
      const key = vocabularyKey(row.source, row.source_ref);
      if (!wanted.has(key)) continue;
      existing.set(key, {
        topicSlug: slugById.get(row.topic_id) ?? null,
        word: row.word,
        meaningVi: row.meaning_vi,
        definitionEn: row.definition_en ?? null,
        exampleSentence: row.example_sentence,
        pronunciationIpa: row.pronunciation_ipa ?? null,
        level: row.level,
        cefrLevel: row.cefr_level ?? null,
        status: row.status,
      });
    }
  }
  return existing;
}

export async function previewVocabularyImport(file: VocabularyFile): Promise<{ preview: ImportPreview; records: VocabularyRecord[] }> {
  const { modeId, topics } = await listGeneralTopics();
  // The admin import may fill a hidden General topic before it is shown to learners.
  const topicLikes = topics.map((topic) => ({ id: topic.id, slug: topic.slug, is_active: topic.isActive, mode_id: modeId }));
  const { records, errors } = validateJsonl(file.text, topicLikes, modeId, { requireActiveTopic: false });
  const slugById = new Map(topics.map((topic) => [topic.id, topic.slug]));
  const existing = await loadExisting(records, slugById);
  const preview = buildVocabularyPreview({ fileName: file.name, fileHash: hashVocabularyFile(file), records, errors, existing, topicSlugById: slugById });
  if (!records.length && !errors.length) preview.batchErrors.push("The file has no rows.");
  return { preview, records };
}

/** Re-validates the file; the hash proves it is the previewed file; only "changed" rows may be overwritten. */
export async function commitVocabularyImport(actorId: string, file: VocabularyFile, fileHash: string, overwriteKeys: string[]) {
  if (hashVocabularyFile(file) !== fileHash) throw new AdminError("FILE_CHANGED", "Tệp khác với tệp đã xem trước. Hãy xem trước lại.", 409);
  const { preview, records } = await previewVocabularyImport(file);
  if (!canCommit(preview)) throw new AdminError("IMPORT_INVALID", "Tệp còn lỗi hoặc không có dòng nào để nhập.", 422, { summary: preview.summary });
  const changed = new Set(preview.rows.filter((row) => row.kind === "changed").map((row) => row.code));
  if (overwriteKeys.some((key) => !changed.has(key))) throw new AdminError("INVALID_INPUT", "Chỉ có thể ghi đè các từ có thay đổi.");
  const { data, error } = await getSupabaseAdminClient().rpc("admin_import_vocabulary", {
    p_actor: actorId,
    p_rows: toVocabularyRows(records),
    p_overwrite_keys: overwriteKeys,
    p_metadata: { file: file.name, file_hash: fileHash, rows: records.length },
  });
  if (error) throw new Error("Unable to import vocabulary.");
  return { inserted: Number(data.inserted), updated: Number(data.updated), skipped: Number(data.skipped), topics_created: 0 };
}
