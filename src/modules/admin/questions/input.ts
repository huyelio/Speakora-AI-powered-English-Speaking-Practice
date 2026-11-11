import { msg } from "../../../i18n/translate";
import { CODE_PATTERN, DIFFICULTIES, STATUSES } from "../../questions/csv";
import { AdminError } from "../errors";
import { isUuid } from "../ids";

export type QuestionStatus = "ACTIVE" | "DRAFT" | "REVIEW" | "ARCHIVED";
export const QUESTION_STATUSES: QuestionStatus[] = ["ACTIVE", "DRAFT", "REVIEW", "ARCHIVED"];
export const ITEM_TYPES = ["BULLET", "PROMPT_POINT", "ROLE_GOAL"] as const;

export type PromptItemInput = { itemType: string; content: string };

export type QuestionInput = {
  questionTypeId: string;
  topicId: string | null;
  promptText: string;
  instructionText: string | null;
  prepSeconds: number | null;
  answerSeconds: number | null;
  replayLimit: number | null;
  difficulty: string;
  promptItems: PromptItemInput[];
};

export type CreateQuestionInput = QuestionInput & { modeId: string; code: string; status: QuestionStatus };
export type UpdateQuestionInput = QuestionInput & { expectedVersion: number };

/** Field messages are Vietnamese copy; the form renders them with t.dynamic. */
export const fieldMessages = {
  required: msg("Bắt buộc nhập."),
  code: msg("Mã gồm chữ in hoa, số và dấu gạch dưới, bắt đầu bằng chữ cái."),
  reference: msg("Lựa chọn chưa hợp lệ."),
  seconds: msg("Nhập số nguyên từ 0 đến 3600 hoặc để trống."),
  promptLength: msg("Tối đa 2000 ký tự."),
  items: msg("Tối đa 10 gợi ý, mỗi gợi ý tối đa 300 ký tự."),
  version: msg("Thiếu phiên bản câu hỏi. Hãy tải lại trang."),
};

type Fields = Record<string, string>;

function optionalSeconds(value: unknown, name: string, fields: Fields): number | null {
  if (value === null || value === undefined || value === "") return null;
  const number = typeof value === "string" ? Number(value) : value;
  if (typeof number !== "number" || !Number.isInteger(number) || number < 0 || number > 3600) {
    fields[name] = fieldMessages.seconds;
    return null;
  }
  return number;
}

function optionalText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function readShared(body: Record<string, unknown>, fields: Fields): QuestionInput {
  const promptText = typeof body.promptText === "string" ? body.promptText.trim() : "";
  if (!promptText) fields.promptText = fieldMessages.required;
  else if (promptText.length > 2000) fields.promptText = fieldMessages.promptLength;

  if (!isUuid(body.questionTypeId)) fields.questionTypeId = fieldMessages.reference;
  if (body.topicId !== null && body.topicId !== undefined && body.topicId !== "" && !isUuid(body.topicId)) fields.topicId = fieldMessages.reference;

  const difficulty = typeof body.difficulty === "string" ? body.difficulty.toUpperCase() : "";
  if (!DIFFICULTIES.has(difficulty)) fields.difficulty = fieldMessages.reference;

  const rawItems = body.promptItems ?? [];
  const promptItems: PromptItemInput[] = [];
  if (!Array.isArray(rawItems) || rawItems.length > 10) {
    fields.promptItems = fieldMessages.items;
  } else {
    for (const item of rawItems) {
      const itemType = typeof item?.itemType === "string" ? item.itemType.toUpperCase() : "";
      const content = typeof item?.content === "string" ? item.content.trim() : "";
      if (!(ITEM_TYPES as readonly string[]).includes(itemType) || content.length > 300) {
        fields.promptItems = fieldMessages.items;
        break;
      }
      if (content) promptItems.push({ itemType, content });
    }
  }

  return {
    questionTypeId: String(body.questionTypeId ?? ""),
    topicId: isUuid(body.topicId) ? body.topicId : null,
    promptText,
    instructionText: optionalText(body.instructionText),
    prepSeconds: optionalSeconds(body.prepSeconds, "prepSeconds", fields),
    answerSeconds: optionalSeconds(body.answerSeconds, "answerSeconds", fields),
    replayLimit: optionalSeconds(body.replayLimit, "replayLimit", fields),
    difficulty,
    promptItems,
  };
}

function fail(fields: Fields): never {
  throw new AdminError("INVALID_INPUT", "Thông tin câu hỏi chưa hợp lệ.", 400, { fields });
}

export function readCreateQuestion(body: Record<string, unknown>): CreateQuestionInput {
  const fields: Fields = {};
  const shared = readShared(body, fields);
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
  if (!CODE_PATTERN.test(code)) fields.code = fieldMessages.code;
  if (!isUuid(body.modeId)) fields.modeId = fieldMessages.reference;
  const status = typeof body.status === "string" ? body.status.toUpperCase() : "DRAFT";
  if (!STATUSES.has(status)) fields.status = fieldMessages.reference;
  if (Object.keys(fields).length) fail(fields);
  return { ...shared, modeId: String(body.modeId), code, status: status as QuestionStatus };
}

export function readUpdateQuestion(body: Record<string, unknown>): UpdateQuestionInput {
  const fields: Fields = {};
  const shared = readShared(body, fields);
  const expectedVersion = body.expectedVersion;
  if (typeof expectedVersion !== "number" || !Number.isInteger(expectedVersion) || expectedVersion < 1) fields.expectedVersion = fieldMessages.version;
  if (Object.keys(fields).length) fail(fields);
  return { ...shared, expectedVersion: expectedVersion as number };
}

export function readStatus(body: Record<string, unknown>): QuestionStatus {
  const status = typeof body.status === "string" ? body.status.toUpperCase() : "";
  if (!STATUSES.has(status)) throw new AdminError("INVALID_INPUT", "Trạng thái chưa hợp lệ.");
  return status as QuestionStatus;
}

/** The p_fields / p_prompt_items payload of admin_save_question. */
export function toRpcFields(input: QuestionInput & Partial<Pick<CreateQuestionInput, "modeId" | "code" | "status">>) {
  return {
    p_fields: {
      ...(input.modeId ? { mode_id: input.modeId, code: input.code, status: input.status } : {}),
      question_type_id: input.questionTypeId,
      topic_id: input.topicId,
      prompt_text: input.promptText,
      instruction_text: input.instructionText,
      prep_seconds: input.prepSeconds,
      answer_seconds: input.answerSeconds,
      replay_limit: input.replayLimit,
      difficulty_level: input.difficulty,
    },
    p_prompt_items: input.promptItems.map((item) => ({ item_type: item.itemType, content: item.content })),
  };
}
