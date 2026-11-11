// Question-bank CSV parsing and validation, shared by `npm run questions:check|import` and the admin
// import preview. Pure: no database access. Errors are collected per row (every bad row is reported,
// with its row number) instead of stopping at the first one. Messages stay in English because they
// name CSV columns and values.

export const REQUIRED_COLUMNS = ["code", "mode", "type", "topic", "prompt"] as const;
export const MODES = new Set(["IELTS", "TOEIC", "GENERAL"]);
export const DIFFICULTIES = new Set(["BEGINNER", "INTERMEDIATE", "ADVANCED"]);
export const STATUSES = new Set(["ACTIVE", "DRAFT", "REVIEW", "ARCHIVED"]);
export const CODE_PATTERN = /^[A-Z][A-Z0-9_]{1,79}$/;
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const DEFAULT_GENERAL_TOPIC_COVERAGE = 5;

export type RawCsvRow = { __row: number; [column: string]: string | number };

export type QuestionCsvRecord = {
  file: string;
  row: number;
  code: string;
  mode: string;
  type: string;
  topic: string;
  topicName: string;
  prompt: string;
  bullets: string[];
  itemType: string;
  difficulty: string;
  status: string;
  instruction: string | null;
  context: string | null;
  groupCode: string | null;
  groupTitle: string | null;
  groupType: string;
  sequence: number | null;
  prepSeconds: number | null;
  answerSeconds: number | null;
  replayLimit: number | null;
  sourceName: string;
  sourceUrl: string | null;
  license: string;
};

export type CsvRowError = { file: string; row: number; code: string | null; errors: string[] };

export type CsvBatch = {
  records: QuestionCsvRecord[];
  rowErrors: CsvRowError[];
  /** Problems that belong to the whole batch, such as a missing required column. */
  batchErrors: string[];
  /** Active General topics in this batch with fewer than the minimum questions. The CLI treats these as
   * errors; the admin import adds the questions already in the database and only warns. */
  thinGeneralTopics: { topic: string; count: number }[];
};

function normalizeHeader(value: string) {
  return value.trim().replace(/^﻿/, "").toLowerCase();
}

export function parseCsv(text: string): RawCsvRow[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        value += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === "," && !inQuotes) {
      row.push(value);
      value = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !inQuotes) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(value);
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
      value = "";
      continue;
    }

    value += char;
  }

  if (value.length || row.length) {
    row.push(value);
    if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  }

  if (!rows.length) return [];

  const headers = rows[0].map(normalizeHeader);
  return rows.slice(1).map((cells, index) => {
    const record: RawCsvRow = { __row: index + 2 };
    headers.forEach((header, columnIndex) => {
      record[header] = (cells[columnIndex] ?? "").trim();
    });
    return record;
  });
}

function titleFromSlug(slug: string) {
  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

function text(raw: RawCsvRow, column: string): string {
  const value = raw[column];
  return typeof value === "string" ? value : "";
}

function optionalInteger(raw: RawCsvRow, column: string, errors: string[]): number | null {
  const value = text(raw, column);
  if (!value) return null;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 32767) {
    errors.push(`${column} must be a non-negative integer`);
    return null;
  }
  return parsed;
}

export function cleanRecord(raw: RawCsvRow, file: string): { record: QuestionCsvRecord | null; errors: string[] } {
  const code = text(raw, "code").toUpperCase();
  const mode = text(raw, "mode").toUpperCase();
  const type = text(raw, "type").toUpperCase();
  const topic = text(raw, "topic").toLowerCase();
  const prompt = text(raw, "prompt");
  const difficulty = (text(raw, "difficulty") || "INTERMEDIATE").toUpperCase();
  const status = (text(raw, "status") || "DRAFT").toUpperCase();
  const groupCode = text(raw, "group_code").toUpperCase();
  const sequenceText = text(raw, "sequence");
  const sequence = sequenceText ? Number(sequenceText) : null;

  const errors: string[] = [];
  if (!code || !CODE_PATTERN.test(code)) errors.push("code must be uppercase letters/numbers/underscore and start with a letter");
  if (!mode || !MODES.has(mode)) errors.push("mode must be IELTS, TOEIC, or GENERAL");
  if (!type || !CODE_PATTERN.test(type)) errors.push("type is invalid");
  if (!topic || !SLUG_PATTERN.test(topic)) errors.push("topic must be a lowercase slug, for example daily-routine");
  if (!prompt) errors.push("prompt is required");
  if (!DIFFICULTIES.has(difficulty)) errors.push("difficulty must be BEGINNER, INTERMEDIATE, or ADVANCED");
  if (!STATUSES.has(status)) errors.push("status must be ACTIVE, DRAFT, REVIEW, or ARCHIVED");
  if (groupCode && !CODE_PATTERN.test(groupCode)) errors.push("group_code is invalid");
  if (sequenceText && (!Number.isInteger(sequence) || sequence! < 1)) errors.push("sequence must be a positive integer");
  const prepSeconds = optionalInteger(raw, "prep_seconds", errors);
  const answerSeconds = optionalInteger(raw, "answer_seconds", errors);
  const replayLimit = optionalInteger(raw, "replay_limit", errors);

  if (errors.length) return { record: null, errors };

  return {
    errors,
    record: {
      file,
      row: raw.__row,
      code,
      mode,
      type,
      topic,
      topicName: text(raw, "topic_name") || titleFromSlug(topic),
      prompt,
      bullets: text(raw, "bullets")
        .split("|")
        .map((item) => item.trim())
        .filter(Boolean),
      itemType: (text(raw, "item_type") || (type === "IELTS_PART_2_CUE_CARD" ? "BULLET" : "PROMPT_POINT")).toUpperCase(),
      difficulty,
      status,
      instruction: text(raw, "instruction") || (type === "IELTS_PART_2_CUE_CARD" ? "You should say:" : null),
      context: text(raw, "context") || null,
      groupCode: groupCode || null,
      groupTitle: text(raw, "group_title") || (groupCode ? titleFromSlug(groupCode.toLowerCase().replaceAll("_", "-")) : null),
      groupType: (text(raw, "group_type") || (type === "IELTS_PART_2_CUE_CARD" ? "CUE_CARD_SET" : "TOPIC_SET")).toUpperCase(),
      sequence,
      prepSeconds,
      answerSeconds,
      replayLimit,
      sourceName: text(raw, "source_name") || "manual-csv-import",
      sourceUrl: text(raw, "source_url") || null,
      license: text(raw, "license") || "ORIGINAL",
    },
  };
}

/** Active General topics below the minimum, which would break General session creation. */
export function thinGeneralTopics(records: Pick<QuestionCsvRecord, "mode" | "status" | "topic">[], minimumCount = DEFAULT_GENERAL_TOPIC_COVERAGE) {
  const coverage = new Map<string, number>();
  for (const record of records) {
    if (record.mode !== "GENERAL" || record.status !== "ACTIVE") continue;
    coverage.set(record.topic, (coverage.get(record.topic) ?? 0) + 1);
  }
  const summaries = [...coverage.entries()]
    .map(([topic, count]) => ({ topic, count }))
    .sort((left, right) => left.topic.localeCompare(right.topic));
  return { summaries, thin: summaries.filter(({ count }) => count < minimumCount) };
}

export function coverageMessage({ topic, count }: { topic: string; count: number }, minimumCount = DEFAULT_GENERAL_TOPIC_COVERAGE) {
  return `${topic} has ${count} active question${count === 1 ? "" : "s"}; minimum is ${minimumCount}`;
}

/** Throws on the first thin topic; kept for callers that want the old fail-fast behaviour. */
export function validateGeneralCoverage(records: Pick<QuestionCsvRecord, "mode" | "status" | "topic">[], minimumCount = DEFAULT_GENERAL_TOPIC_COVERAGE) {
  const { summaries, thin } = thinGeneralTopics(records, minimumCount);
  if (thin.length) throw new Error(coverageMessage(thin[0], minimumCount));
  return summaries;
}

/** Validates one or more CSV files as a single import batch (codes must be unique across files). */
export function validateCsvBatch(files: { name: string; text: string }[]): CsvBatch {
  const records: QuestionCsvRecord[] = [];
  const rowErrors: CsvRowError[] = [];
  const batchErrors: string[] = [];

  for (const file of files) {
    const rawRows = parseCsv(file.text);
    if (!rawRows.length) continue;
    const headers = Object.keys(rawRows[0]).filter((key) => key !== "__row");
    const missing = REQUIRED_COLUMNS.filter((column) => !headers.includes(column));
    if (missing.length) {
      batchErrors.push(`${file.name}: missing required column(s): ${missing.join(", ")}`);
      continue;
    }
    for (const raw of rawRows) {
      const { record, errors } = cleanRecord(raw, file.name);
      if (record) records.push(record);
      else rowErrors.push({ file: file.name, row: raw.__row, code: text(raw, "code").toUpperCase() || null, errors });
    }
  }

  const seen = new Map<string, QuestionCsvRecord>();
  const unique: QuestionCsvRecord[] = [];
  for (const record of records) {
    const first = seen.get(record.code);
    if (first) {
      rowErrors.push({ file: record.file, row: record.row, code: record.code, errors: [`duplicate code in import batch (first seen at ${first.file}:${first.row})`] });
    } else {
      seen.set(record.code, record);
      unique.push(record);
    }
  }

  rowErrors.sort((left, right) => left.file.localeCompare(right.file) || left.row - right.row);
  return { records: unique, rowErrors, batchErrors, thinGeneralTopics: thinGeneralTopics(unique).thin };
}
