import { msg } from "../../../i18n/translate";
import { CEFR_LEVELS, VOCABULARY_LEVELS, VOCABULARY_STATUSES, cefrMatchesLevel } from "../../vocabulary/import-rows";
import { AdminError } from "../errors";
import { isUuid } from "../ids";

export type WordFields = {
  topicId: string;
  word: string;
  meaningVi: string;
  definitionEn: string | null;
  exampleSentence: string;
  pronunciationIpa: string | null;
  level: string;
  cefrLevel: string | null;
};

export type CreateWordInput = WordFields & { status: string };
export type UpdateWordInput = WordFields & { expectedUpdatedAt: string };

export const wordFieldMessages = {
  required: msg("Bắt buộc nhập."),
  tooLong: msg("Nội dung quá dài."),
  reference: msg("Lựa chọn chưa hợp lệ."),
  cefr: msg("Nhãn CEFR phải nằm trong trình độ đã chọn (Cơ bản: A1–A2, Trung cấp: B1–B2, Nâng cao: C1–C2)."),
  version: msg("Thiếu phiên bản của từ. Hãy tải lại trang."),
};

type Fields = Record<string, string>;

function text(body: Record<string, unknown>, key: string, max: number, fields: Fields, required: boolean): string | null {
  const value = typeof body[key] === "string" ? (body[key] as string).trim() : "";
  if (required && !value) fields[key] = wordFieldMessages.required;
  else if (value.length > max) fields[key] = wordFieldMessages.tooLong;
  return value || null;
}

function readShared(body: Record<string, unknown>, fields: Fields): WordFields {
  if (!isUuid(body.topicId)) fields.topicId = wordFieldMessages.reference;
  const word = text(body, "word", 80, fields, true);
  const meaningVi = text(body, "meaningVi", 300, fields, true);
  const definitionEn = text(body, "definitionEn", 500, fields, false);
  const exampleSentence = text(body, "exampleSentence", 500, fields, true);
  const pronunciationIpa = text(body, "pronunciationIpa", 80, fields, false);
  const level = typeof body.level === "string" ? body.level.toUpperCase() : "";
  if (!(VOCABULARY_LEVELS as readonly string[]).includes(level)) fields.level = wordFieldMessages.reference;
  const cefrLevel = typeof body.cefrLevel === "string" && body.cefrLevel ? body.cefrLevel.toUpperCase() : null;
  if (cefrLevel && !(CEFR_LEVELS as readonly string[]).includes(cefrLevel)) fields.cefrLevel = wordFieldMessages.reference;
  else if (!fields.level && !cefrMatchesLevel(level, cefrLevel)) fields.cefrLevel = wordFieldMessages.cefr;
  return {
    topicId: String(body.topicId ?? ""), word: word ?? "", meaningVi: meaningVi ?? "", definitionEn,
    exampleSentence: exampleSentence ?? "", pronunciationIpa, level, cefrLevel,
  };
}

function fail(fields: Fields): never {
  throw new AdminError("INVALID_INPUT", "Thông tin từ vựng chưa hợp lệ.", 400, { fields });
}

export function readCreateWord(body: Record<string, unknown>): CreateWordInput {
  const fields: Fields = {};
  const shared = readShared(body, fields);
  const status = typeof body.status === "string" ? body.status.toUpperCase() : "DRAFT";
  if (!(VOCABULARY_STATUSES as readonly string[]).includes(status)) fields.status = wordFieldMessages.reference;
  if (Object.keys(fields).length) fail(fields);
  return { ...shared, status };
}

export function readUpdateWord(body: Record<string, unknown>): UpdateWordInput {
  const fields: Fields = {};
  const shared = readShared(body, fields);
  const expected = typeof body.expectedUpdatedAt === "string" ? body.expectedUpdatedAt : "";
  if (!expected || Number.isNaN(Date.parse(expected))) fields.expectedUpdatedAt = wordFieldMessages.version;
  if (Object.keys(fields).length) fail(fields);
  return { ...shared, expectedUpdatedAt: expected };
}

export function readWordStatus(body: Record<string, unknown>): string {
  const status = typeof body.status === "string" ? body.status.toUpperCase() : "";
  if (!(VOCABULARY_STATUSES as readonly string[]).includes(status)) throw new AdminError("INVALID_INPUT", "Trạng thái chưa hợp lệ.");
  return status;
}

export function toWordRpcFields(input: WordFields & { status?: string }) {
  return {
    topic_id: input.topicId,
    word: input.word,
    meaning_vi: input.meaningVi,
    definition_en: input.definitionEn,
    example_sentence: input.exampleSentence,
    pronunciation_ipa: input.pronunciationIpa,
    level: input.level,
    cefr_level: input.cefrLevel,
    ...(input.status ? { status: input.status } : {}),
  };
}
