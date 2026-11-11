import { vocabularyKey, type LineError, type VocabularyRecord } from "../../vocabulary/import-rows";
import type { ImportDiff, ImportPreview, ImportPreviewRow, ImportRowKind } from "../questions/preview";

/** An existing word, keyed by source::source_ref, in the shape a JSONL line would describe it. */
export type ExistingWord = {
  topicSlug: string | null;
  word: string;
  meaningVi: string;
  definitionEn: string | null;
  exampleSentence: string;
  pronunciationIpa: string | null;
  level: string;
  cefrLevel: string | null;
  status: string;
};

const show = (value: string | null | undefined) => value ?? "";

export function diffWord(record: VocabularyRecord, existing: ExistingWord, topicSlug: string | null): ImportDiff[] {
  const pairs: [string, string | null, string | null][] = [
    ["topic", existing.topicSlug, topicSlug],
    ["word", existing.word, record.word],
    ["meaning_vi", existing.meaningVi, record.meaningVi],
    ["definition_en", existing.definitionEn, record.definitionEn],
    ["example_sentence", existing.exampleSentence, record.exampleSentence],
    ["pronunciation_ipa", existing.pronunciationIpa, record.pronunciationIpa],
    ["level", existing.level, record.level],
  ];
  // A missing label keeps the current one when it still fits, so only an explicit label is a change.
  if (record.cefrLevel) pairs.push(["cefr_level", existing.cefrLevel, record.cefrLevel]);
  return pairs
    .map(([field, before, after]) => ({ field, before: show(before), after: show(after) }))
    .filter((pair) => pair.before !== pair.after);
}

/** Same shape as the question import preview, so the admin UI reuses one preview table. code is source::source_ref. */
export function buildVocabularyPreview(input: {
  fileName: string;
  fileHash: string;
  records: VocabularyRecord[];
  errors: LineError[];
  existing: Map<string, ExistingWord>;
  topicSlugById: Map<string, string>;
}): ImportPreview {
  const rows: ImportPreviewRow[] = input.errors.map((error) => ({
    file: input.fileName, row: error.line, code: error.key, kind: "error", prompt: error.word, errors: error.errors, diff: [], currentStatus: null,
  }));
  for (const record of input.records) {
    const key = vocabularyKey(record.source, record.sourceRef);
    const current = input.existing.get(key) ?? null;
    const diff = current ? diffWord(record, current, input.topicSlugById.get(record.topicId) ?? null) : [];
    rows.push({
      file: input.fileName,
      row: record.line,
      code: key,
      kind: !current ? "new" : diff.length ? "changed" : "unchanged",
      prompt: record.word,
      errors: [],
      diff,
      currentStatus: current?.status ?? null,
    });
  }
  rows.sort((left, right) => left.row - right.row);
  const summary: Record<ImportRowKind, number> = { new: 0, changed: 0, unchanged: 0, error: 0 };
  for (const row of rows) summary[row.kind] += 1;
  return { fileName: input.fileName, fileHash: input.fileHash, summary, rows, batchErrors: [], thinTopics: [] };
}

/** The p_rows payload of admin_import_vocabulary. */
export function toVocabularyRows(records: VocabularyRecord[]) {
  return records.map((record) => ({
    source: record.source,
    source_ref: record.sourceRef,
    topic_id: record.topicId,
    word: record.word,
    meaning_vi: record.meaningVi,
    definition_en: record.definitionEn,
    example_sentence: record.exampleSentence,
    pronunciation_ipa: record.pronunciationIpa,
    level: record.level,
    cefr_level: record.cefrLevel,
    status: record.status,
    line: record.line,
  }));
}
