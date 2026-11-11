import "server-only";
import { createHash } from "node:crypto";
import { getSupabaseAdminClient } from "../../../lib/supabase/server";
import { validateCsvBatch, type QuestionCsvRecord } from "../../questions/csv";
import { AdminError } from "../errors";
import { buildImportPreview, canCommit, toImportRows, type ExistingQuestion, type ImportPreview } from "./preview";
import { getQuestionReference, type QuestionReference } from "./repository";

export const MAX_IMPORT_BYTES = 1_000_000;

type Db = Record<string, any>;
export type ImportFile = { name: string; text: string };

/** Reads the multipart `file` field: a .csv of at most 1 MB. */
export async function readImportFile(form: FormData): Promise<ImportFile> {
  const file = form.get("file");
  if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".csv")) {
    throw new AdminError("INVALID_INPUT", "Hãy chọn một tệp .csv.");
  }
  if (file.size > MAX_IMPORT_BYTES) throw new AdminError("FILE_TOO_LARGE", "Tệp lớn hơn 1 MB.", 413);
  return { name: file.name, text: await file.text() };
}

export function hashImportFile(file: ImportFile) {
  return createHash("sha256").update(file.text, "utf8").digest("hex");
}

function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));
}

async function loadExisting(records: QuestionCsvRecord[], reference: QuestionReference): Promise<Map<string, ExistingQuestion>> {
  const db = getSupabaseAdminClient();
  const rows: Db[] = [];
  for (const codes of chunk(records.map((record) => record.code), 100)) {
    const { data, error } = await db
      .from("questions")
      .select("code, mode_id, question_type_id, topic_id, group_id, prompt_text, instruction_text, prep_seconds, answer_seconds, replay_limit, difficulty_level, sequence_in_group, status, question_prompt_items(item_type, content, sequence_no)")
      .in("code", codes);
    if (error) throw new Error("Unable to load existing questions.");
    rows.push(...(data ?? []));
  }

  const groupIds = [...new Set(rows.map((row) => row.group_id).filter(Boolean))];
  const groupCodes = new Map<string, string>();
  if (groupIds.length) {
    const { data, error } = await db.from("question_groups").select("id, code").in("id", groupIds);
    if (error) throw new Error("Unable to load question groups.");
    for (const group of data ?? []) groupCodes.set(group.id, group.code);
  }

  const modes = new Map(reference.modes.map((mode) => [mode.id, mode.code]));
  const types = new Map(reference.questionTypes.map((type) => [type.id, type.code]));
  const topics = new Map(reference.topics.map((topic) => [topic.id, topic.slug]));
  return new Map(rows.map((row) => {
    const items = [...(row.question_prompt_items ?? [])].sort((left: Db, right: Db) => left.sequence_no - right.sequence_no);
    return [row.code, {
      code: row.code,
      mode: modes.get(row.mode_id) ?? "",
      type: types.get(row.question_type_id) ?? "",
      topic: row.topic_id ? topics.get(row.topic_id) ?? null : null,
      groupCode: row.group_id ? groupCodes.get(row.group_id) ?? null : null,
      prompt: row.prompt_text,
      instruction: row.instruction_text ?? null,
      prepSeconds: row.prep_seconds ?? null,
      answerSeconds: row.answer_seconds ?? null,
      replayLimit: row.replay_limit ?? null,
      difficulty: row.difficulty_level,
      sequence: row.sequence_in_group ?? null,
      status: row.status,
      bullets: items.map((item: Db) => item.content),
      itemType: items[0]?.item_type ?? null,
    }];
  }));
}

async function loadActiveGeneral(records: QuestionCsvRecord[], reference: QuestionReference): Promise<Map<string, number>> {
  const general = reference.modes.find((mode) => mode.code === "GENERAL");
  const slugs = new Set(records.filter((record) => record.mode === "GENERAL").map((record) => record.topic));
  const topics = reference.topics.filter((topic) => topic.modeId === general?.id && slugs.has(topic.slug));
  const counts = new Map<string, number>();
  if (!general || !topics.length) return counts;
  const { data, error } = await getSupabaseAdminClient()
    .from("questions")
    .select("topic_id")
    .eq("mode_id", general.id)
    .eq("status", "ACTIVE")
    .in("topic_id", topics.map((topic) => topic.id));
  if (error) throw new Error("Unable to count General questions.");
  const slugById = new Map(topics.map((topic) => [topic.id, topic.slug]));
  for (const row of data ?? []) {
    const slug = slugById.get(row.topic_id);
    if (slug) counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }
  return counts;
}

export async function previewImport(file: ImportFile): Promise<{ preview: ImportPreview; records: QuestionCsvRecord[] }> {
  const batch = validateCsvBatch([file]);
  const reference = await getQuestionReference();
  const [existing, activeGeneralByTopic] = await Promise.all([
    loadExisting(batch.records, reference),
    loadActiveGeneral(batch.records, reference),
  ]);
  const typesByMode = new Map<string, Set<string>>();
  for (const mode of reference.modes) {
    typesByMode.set(mode.code, new Set(reference.questionTypes.filter((type) => type.modeId === mode.id).map((type) => type.code)));
  }
  const preview = buildImportPreview({
    fileName: file.name,
    fileHash: hashImportFile(file),
    batch,
    existing,
    reference: { modes: new Set(reference.modes.map((mode) => mode.code)), typesByMode },
    activeGeneralByTopic,
  });
  return { preview, records: batch.records };
}

/**
 * Re-validates the uploaded file instead of trusting the client's preview. The hash proves the admin
 * confirms the file they previewed; only codes the preview marked "changed" may be overwritten.
 */
export async function commitImport(actorId: string, file: ImportFile, fileHash: string, overwriteCodes: string[]) {
  if (hashImportFile(file) !== fileHash) {
    throw new AdminError("FILE_CHANGED", "Tệp khác với tệp đã xem trước. Hãy xem trước lại.", 409);
  }
  const { preview, records } = await previewImport(file);
  if (!canCommit(preview)) {
    throw new AdminError("IMPORT_INVALID", "Tệp còn lỗi hoặc không có dòng nào để nhập.", 422, { summary: preview.summary });
  }
  const changed = new Set(preview.rows.filter((row) => row.kind === "changed").map((row) => row.code));
  if (overwriteCodes.some((code) => !changed.has(code))) {
    throw new AdminError("INVALID_INPUT", "Chỉ có thể ghi đè các câu hỏi có thay đổi.");
  }

  const { data, error } = await getSupabaseAdminClient().rpc("admin_import_questions", {
    p_actor: actorId,
    p_rows: toImportRows(records),
    p_overwrite_codes: overwriteCodes,
    p_metadata: { file: file.name, file_hash: fileHash, rows: records.length },
  });
  if (error) throw new Error("Unable to import questions.");
  return data as { inserted: number; updated: number; skipped: number; topics_created: number };
}
