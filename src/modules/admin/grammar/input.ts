import { randomUUID } from "node:crypto";
import { msg } from "../../../i18n/translate";
import { cefrLevels, type CefrLevel } from "../../profile/types";
import {
  contentToDb, grammarLimits as limits, isPublishable, patternForms,
  type GrammarLessonContent, type GrammarPattern, type PatternForm,
} from "../../grammar/types";
import { AdminError } from "../errors";
import { isUuid } from "../ids";

export type GrammarFields = GrammarLessonContent & { topicId: string | null; tags: string[] };
export type CreateGrammarInput = GrammarFields & { slug: string; status: "DRAFT" | "PUBLISHED" };
export type UpdateGrammarInput = GrammarFields & { expectedVersion: number };

export const grammarFieldMessages = {
  required: msg("Bắt buộc nhập."),
  tooLong: msg("Nội dung quá dài."),
  tooMany: msg("Vượt quá số lượng cho phép."),
  reference: msg("Lựa chọn chưa hợp lệ."),
  slug: msg("Chỉ dùng chữ thường không dấu, số và dấu gạch ngang, ví dụ present-simple."),
  answer: msg("Hãy chọn một đáp án đúng trong các lựa chọn."),
  publish: msg("Để xuất bản, bài cần phần giải thích và 1–4 mẫu câu, mỗi mẫu có ít nhất một ví dụ."),
  version: msg("Thiếu phiên bản của bài. Hãy tải lại trang."),
};

type Fields = Record<string, string>;
type Body = Record<string, unknown>;

const records = (value: unknown): Body[] =>
  Array.isArray(value) ? value.map((entry) => (entry && typeof entry === "object" && !Array.isArray(entry) ? (entry as Body) : {})) : [];

/** Trimmed text; records an error at `path` when required and empty, or longer than `max`. */
function text(value: unknown, path: string, max: number, fields: Fields, required: boolean): string {
  const result = typeof value === "string" ? value.trim() : "";
  if (required && !result) fields[path] = grammarFieldMessages.required;
  else if (result.length > max) fields[path] = grammarFieldMessages.tooLong;
  return result;
}

/** Keeps a sentence id the client sent back, so TTS cache keys and links survive edits; new sentences get one. */
const sentenceId = (value: unknown) => (isUuid(value) ? value.toLowerCase() : randomUUID());

function count(items: unknown[], path: string, max: number, fields: Fields) {
  if (items.length > max) fields[path] = grammarFieldMessages.tooMany;
}

function readPatterns(value: unknown, fields: Fields): GrammarPattern[] {
  const rows = records(value);
  count(rows, "patterns", limits.patterns.max, fields);
  return rows.map((row, index) => {
    const path = `patterns.${index}`;
    const form = typeof row.form === "string" && row.form ? row.form.toUpperCase() : null;
    if (form && !(patternForms as readonly string[]).includes(form)) fields[`${path}.form`] = grammarFieldMessages.reference;
    const examples = records(row.examples);
    count(examples, `${path}.examples`, limits.examples.max, fields);
    return {
      id: sentenceId(row.id),
      form: form as PatternForm | null,
      pattern: text(row.pattern, `${path}.pattern`, limits.pattern, fields, true),
      meaningVi: text(row.meaningVi, `${path}.meaningVi`, limits.meaningVi, fields, true),
      examples: examples.map((example, exampleIndex) => ({
        id: sentenceId(example.id),
        en: text(example.en, `${path}.examples.${exampleIndex}.en`, limits.exampleEn, fields, true),
        vi: text(example.vi, `${path}.examples.${exampleIndex}.vi`, limits.exampleVi, fields, true),
      })),
    };
  });
}

function readShared(body: Body, fields: Fields): GrammarFields {
  const topicId = body.topicId === null || body.topicId === undefined || body.topicId === "" ? null : String(body.topicId);
  if (topicId !== null && !isUuid(topicId)) fields.topicId = grammarFieldMessages.reference;
  const cefrLevel = typeof body.cefrLevel === "string" ? body.cefrLevel.toUpperCase() : "";
  if (!(cefrLevels as readonly string[]).includes(cefrLevel)) fields.cefrLevel = grammarFieldMessages.reference;

  const rawTags = Array.isArray(body.tags) ? body.tags : [];
  const tags = [...new Set(rawTags.map((tag) => (typeof tag === "string" ? tag.trim() : "")).filter(Boolean))];
  count(tags, "tags", limits.tags, fields);
  if (tags.some((tag) => tag.length > limits.tag)) fields.tags = grammarFieldMessages.tooLong;

  const mistakes = records(body.commonMistakes);
  count(mistakes, "commonMistakes", limits.mistakes, fields);
  const quiz = records(body.quiz);
  count(quiz, "quiz", limits.quiz, fields);

  const speaking = body.speakingPrompt && typeof body.speakingPrompt === "object" ? (body.speakingPrompt as Body) : null;
  const sample = speaking?.sample && typeof speaking.sample === "object" ? (speaking.sample as Body) : {};
  // A form with both speaking fields left empty means "no speaking prompt".
  const hasSpeaking = !!speaking && [speaking.question, sample.en, sample.vi].some((value) => typeof value === "string" && value.trim());

  return {
    title: text(body.title, "title", limits.title, fields, true),
    cefrLevel: cefrLevel as CefrLevel,
    explanation: text(body.explanation, "explanation", limits.explanation, fields, false),
    patterns: readPatterns(body.patterns, fields),
    commonMistakes: mistakes.map((row, index) => ({
      wrong: text(row.wrong, `commonMistakes.${index}.wrong`, limits.mistakeText, fields, true),
      correct: text(row.correct, `commonMistakes.${index}.correct`, limits.mistakeText, fields, true),
      noteVi: text(row.noteVi, `commonMistakes.${index}.noteVi`, limits.mistakeText, fields, false) || null,
    })),
    quiz: quiz.map((row, index) => {
      const path = `quiz.${index}`;
      const options = Array.isArray(row.options) ? row.options : [];
      if (options.length < limits.quizOptions.min || options.length > limits.quizOptions.max) fields[`${path}.options`] = grammarFieldMessages.tooMany;
      const answerIndex = typeof row.answerIndex === "number" ? row.answerIndex : -1;
      if (!Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length) fields[`${path}.answerIndex`] = grammarFieldMessages.answer;
      return {
        prompt: text(row.prompt, `${path}.prompt`, limits.quizPrompt, fields, true),
        options: options.map((option, optionIndex) => text(option, `${path}.options.${optionIndex}`, limits.quizOption, fields, true)),
        answerIndex,
        explainVi: text(row.explainVi, `${path}.explainVi`, limits.quizExplain, fields, false) || null,
      };
    }),
    speakingPrompt: hasSpeaking
      ? {
        question: text(speaking!.question, "speakingPrompt.question", limits.speakingQuestion, fields, true),
        sample: {
          id: sentenceId(sample.id),
          en: text(sample.en, "speakingPrompt.sample.en", limits.speakingSample, fields, true),
          vi: text(sample.vi, "speakingPrompt.sample.vi", limits.speakingSample, fields, false) || null,
        },
      }
      : null,
    topicId,
    tags,
  };
}

function fail(fields: Fields): never {
  throw new AdminError("INVALID_INPUT", "Thông tin bài ngữ pháp chưa hợp lệ.", 400, { fields });
}

export function readCreateGrammar(body: Body): CreateGrammarInput {
  const fields: Fields = {};
  const shared = readShared(body, fields);
  const slug = text(body.slug, "slug", limits.slug, fields, true).toLowerCase();
  if (slug && !fields.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) fields.slug = grammarFieldMessages.slug;
  const status = typeof body.status === "string" ? body.status.toUpperCase() : "DRAFT";
  if (status !== "DRAFT" && status !== "PUBLISHED") fields.status = grammarFieldMessages.reference;
  if (status === "PUBLISHED" && !isPublishable(shared)) fields.patterns ??= grammarFieldMessages.publish;
  if (Object.keys(fields).length) fail(fields);
  return { ...shared, slug, status: status as "DRAFT" | "PUBLISHED" };
}

export function readUpdateGrammar(body: Body): UpdateGrammarInput {
  const fields: Fields = {};
  const shared = readShared(body, fields);
  const expectedVersion = typeof body.expectedVersion === "number" ? body.expectedVersion : NaN;
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) fields.expectedVersion = grammarFieldMessages.version;
  if (Object.keys(fields).length) fail(fields);
  return { ...shared, expectedVersion };
}

export function readGrammarStatus(body: Body): "PUBLISHED" | "ARCHIVED" {
  const status = typeof body.status === "string" ? body.status.toUpperCase() : "";
  if (status !== "PUBLISHED" && status !== "ARCHIVED") throw new AdminError("INVALID_INPUT", "Trạng thái chưa hợp lệ.");
  return status;
}

export function toGrammarRpcFields(input: GrammarFields & { slug?: string; status?: string }) {
  return {
    ...(input.slug ? { slug: input.slug } : {}),
    ...(input.status ? { status: input.status } : {}),
    topic_id: input.topicId,
    title: input.title,
    explanation: input.explanation,
    cefr_level: input.cefrLevel,
    tags: input.tags,
    ...contentToDb(input),
  };
}
