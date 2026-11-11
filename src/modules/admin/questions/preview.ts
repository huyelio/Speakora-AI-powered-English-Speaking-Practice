import { DEFAULT_GENERAL_TOPIC_COVERAGE, type CsvBatch, type QuestionCsvRecord } from "../../questions/csv";

export type ImportRowKind = "new" | "changed" | "unchanged" | "error";
export type ImportDiff = { field: string; before: string; after: string };

export type ImportPreviewRow = {
  file: string;
  row: number;
  code: string | null;
  kind: ImportRowKind;
  prompt: string | null;
  errors: string[];
  diff: ImportDiff[];
  /** Status in the database for existing questions; import never changes it. */
  currentStatus: string | null;
};

export type ImportPreview = {
  fileName: string;
  fileHash: string;
  summary: Record<ImportRowKind, number>;
  rows: ImportPreviewRow[];
  batchErrors: string[];
  /** Active General topics that would still have fewer questions than a General session needs. */
  thinTopics: { topic: string; count: number }[];
};

/** An existing question as the CSV would describe it, so the two can be compared field by field. */
export type ExistingQuestion = {
  code: string;
  mode: string;
  type: string;
  topic: string | null;
  groupCode: string | null;
  prompt: string;
  instruction: string | null;
  prepSeconds: number | null;
  answerSeconds: number | null;
  replayLimit: number | null;
  difficulty: string;
  sequence: number | null;
  status: string;
  bullets: string[];
  itemType: string | null;
};

export type ImportReference = { modes: Set<string>; typesByMode: Map<string, Set<string>> };

function show(value: string | number | null | undefined) {
  return value === null || value === undefined ? "" : String(value);
}

function recordGroupCode(record: QuestionCsvRecord) {
  return record.groupCode ?? (record.context ? `${record.code}_GROUP` : null);
}

export function diffQuestion(record: QuestionCsvRecord, existing: ExistingQuestion): ImportDiff[] {
  const pairs: [string, unknown, unknown][] = [
    ["mode", existing.mode, record.mode],
    ["type", existing.type, record.type],
    ["topic", existing.topic, record.topic],
    ["group_code", existing.groupCode, recordGroupCode(record)],
    ["prompt", existing.prompt, record.prompt],
    ["instruction", existing.instruction, record.instruction],
    ["prep_seconds", existing.prepSeconds, record.prepSeconds],
    ["answer_seconds", existing.answerSeconds, record.answerSeconds],
    ["replay_limit", existing.replayLimit, record.replayLimit],
    ["difficulty", existing.difficulty, record.difficulty],
    ["sequence", existing.sequence, record.sequence],
    ["bullets", existing.bullets.join(" | "), record.bullets.join(" | ")],
  ];
  if (record.bullets.length && existing.bullets.length) pairs.push(["item_type", existing.itemType, record.itemType]);
  return pairs
    .map(([field, before, after]) => ({ field, before: show(before as string), after: show(after as string) }))
    .filter((pair) => pair.before !== pair.after);
}

function referenceErrors(record: QuestionCsvRecord, reference: ImportReference): string[] {
  if (!reference.modes.has(record.mode)) return [`unknown mode ${record.mode}`];
  return reference.typesByMode.get(record.mode)?.has(record.type) ? [] : [`unknown type ${record.type} for mode ${record.mode}`];
}

export function buildImportPreview(input: {
  fileName: string;
  fileHash: string;
  batch: CsvBatch;
  existing: Map<string, ExistingQuestion>;
  reference: ImportReference;
  /** ACTIVE General questions already in the database, by topic slug. */
  activeGeneralByTopic: Map<string, number>;
}): ImportPreview {
  const { batch, existing, reference } = input;
  const rows: ImportPreviewRow[] = batch.rowErrors.map((error) => ({
    file: error.file, row: error.row, code: error.code, kind: "error", prompt: null, errors: error.errors, diff: [], currentStatus: null,
  }));

  const newActiveGeneral = new Map<string, number>();
  for (const record of batch.records) {
    const current = existing.get(record.code) ?? null;
    const errors = referenceErrors(record, reference);
    const diff = current && !errors.length ? diffQuestion(record, current) : [];
    rows.push({
      file: record.file,
      row: record.row,
      code: record.code,
      kind: errors.length ? "error" : !current ? "new" : diff.length ? "changed" : "unchanged",
      prompt: record.prompt,
      errors,
      diff,
      currentStatus: current?.status ?? null,
    });
    if (!current && !errors.length && record.mode === "GENERAL" && record.status === "ACTIVE") {
      newActiveGeneral.set(record.topic, (newActiveGeneral.get(record.topic) ?? 0) + 1);
    }
  }
  rows.sort((left, right) => left.file.localeCompare(right.file) || left.row - right.row);

  const generalTopics = new Set(batch.records.filter((record) => record.mode === "GENERAL").map((record) => record.topic));
  const thinTopics = [...generalTopics]
    .map((topic) => ({ topic, count: (input.activeGeneralByTopic.get(topic) ?? 0) + (newActiveGeneral.get(topic) ?? 0) }))
    .filter(({ count }) => count < DEFAULT_GENERAL_TOPIC_COVERAGE)
    .sort((left, right) => left.topic.localeCompare(right.topic));

  const summary: Record<ImportRowKind, number> = { new: 0, changed: 0, unchanged: 0, error: 0 };
  for (const row of rows) summary[row.kind] += 1;

  return { fileName: input.fileName, fileHash: input.fileHash, summary, rows, batchErrors: batch.batchErrors, thinTopics };
}

/** A preview can be committed only when every row is valid. */
export function canCommit(preview: ImportPreview) {
  return preview.summary.error === 0 && preview.batchErrors.length === 0 && preview.summary.new + preview.summary.changed > 0;
}

/** The p_rows payload of admin_import_questions. */
export function toImportRows(records: QuestionCsvRecord[]) {
  return records.map((record) => ({
    code: record.code,
    mode: record.mode,
    type: record.type,
    topic: record.topic,
    topic_name: record.topicName,
    prompt: record.prompt,
    bullets: record.bullets,
    item_type: record.itemType,
    difficulty: record.difficulty,
    status: record.status,
    instruction: record.instruction,
    context: record.context,
    group_code: record.groupCode,
    group_title: record.groupTitle,
    group_type: record.groupType,
    sequence: record.sequence,
    prep_seconds: record.prepSeconds,
    answer_seconds: record.answerSeconds,
    replay_limit: record.replayLimit,
    source_name: record.sourceName,
    source_url: record.sourceUrl,
    license: record.license,
    source_file: record.file,
    source_row: record.row,
  }));
}
