import { msg } from "../../../i18n/translate";
import { AdminError } from "../errors";
import { isUuid } from "../ids";

/** A Part 1 cluster may be used by at most this many sets; the database checks the same number. */
export const PART1_REUSE_LIMIT = 3;

export const ieltsSetLimits = {
  title: 120,
  code: 66,
  question: 300,
  bullet: 150,
  bullets: 6,
  part1Clusters: 6,
  part1Questions: { min: 2, max: 12 },
  part3Topics: 3,
  part3Questions: { min: 2, max: 15 },
} as const;

export type NewPart1Cluster = { topicId: string; questions: string[] };
export type NewPart23Cluster = { topicId: string; cueCard: { prompt: string; bullets: string[] }; part3: { topicId: string; questions: string[] }[] };
export type Part1Entry = { groupId: string } | { new: NewPart1Cluster };
export type Part23Entry = { groupId: string } | { new: NewPart23Cluster };
export type IeltsSetFields = { title: string; part1: Part1Entry[]; part23: Part23Entry };
export type CreateIeltsSetInput = IeltsSetFields & { code: string; status: "DRAFT" | "PUBLISHED" };
export type UpdateIeltsSetInput = IeltsSetFields & { expectedVersion: number };

export const ieltsSetFieldMessages = {
  required: msg("Bắt buộc nhập."),
  tooLong: msg("Nội dung quá dài."),
  reference: msg("Lựa chọn chưa hợp lệ."),
  code: msg("Mã bắt đầu bằng IELTS_, chỉ gồm chữ in hoa, số và dấu gạch dưới, ví dụ IELTS_T06."),
  part1: msg("Cần 1–6 cụm Part 1 khác nhau."),
  part1Questions: msg("Cụm Part 1 mới cần 2–12 câu hỏi, mỗi câu tối đa 300 ký tự."),
  bullets: msg("Tối đa 6 gợi ý, mỗi gợi ý tối đa 150 ký tự."),
  part3: msg("Cần 2–15 câu Part 3 chia trong 1–3 chủ đề, mỗi câu tối đa 300 ký tự."),
  version: msg("Thiếu phiên bản của bộ đề. Hãy tải lại trang."),
};

type Fields = Record<string, string>;
type Body = Record<string, unknown>;

const record = (value: unknown): Body => (value && typeof value === "object" && !Array.isArray(value) ? (value as Body) : {});
const trimmed = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** Non-empty trimmed lines; null when any line is too long or the count is outside the range. */
function lines(value: unknown, max: number, range: { min: number; max: number }): string[] | null {
  const items = (Array.isArray(value) ? value : []).map(trimmed).filter(Boolean);
  return items.length < range.min || items.length > range.max || items.some((item) => item.length > max) ? null : items;
}

function topicId(value: unknown, path: string, fields: Fields): string {
  if (!isUuid(value)) fields[path] = ieltsSetFieldMessages.reference;
  return isUuid(value) ? value.toLowerCase() : "";
}

function readPart1(value: unknown, fields: Fields): Part1Entry[] {
  const entries = Array.isArray(value) ? value.map(record) : [];
  if (!entries.length || entries.length > ieltsSetLimits.part1Clusters) fields.part1 = ieltsSetFieldMessages.part1;
  const result = entries.map((entry, index): Part1Entry => {
    if (!entry.new) {
      if (!isUuid(entry.groupId)) fields[`part1.${index}`] = ieltsSetFieldMessages.reference;
      return { groupId: String(entry.groupId ?? "").toLowerCase() };
    }
    const cluster = record(entry.new);
    const questions = lines(cluster.questions, ieltsSetLimits.question, ieltsSetLimits.part1Questions);
    if (!questions) fields[`part1.${index}.questions`] = ieltsSetFieldMessages.part1Questions;
    return { new: { topicId: topicId(cluster.topicId, `part1.${index}.topicId`, fields), questions: questions ?? [] } };
  });
  const ids = result.flatMap((entry) => ("groupId" in entry ? [entry.groupId] : []));
  if (new Set(ids).size !== ids.length) fields.part1 = ieltsSetFieldMessages.part1;
  return result;
}

function readPart23(value: unknown, fields: Fields): Part23Entry {
  const entry = record(value);
  if (!entry.new) {
    if (!isUuid(entry.groupId)) fields.part23 = ieltsSetFieldMessages.reference;
    return { groupId: String(entry.groupId ?? "").toLowerCase() };
  }
  const cluster = record(entry.new);
  const cueCard = record(cluster.cueCard);
  const prompt = trimmed(cueCard.prompt);
  if (!prompt) fields["part23.prompt"] = ieltsSetFieldMessages.required;
  else if (prompt.length > ieltsSetLimits.question) fields["part23.prompt"] = ieltsSetFieldMessages.tooLong;
  const bullets = lines(cueCard.bullets, ieltsSetLimits.bullet, { min: 0, max: ieltsSetLimits.bullets });
  if (!bullets) fields["part23.bullets"] = ieltsSetFieldMessages.bullets;

  const topics = (Array.isArray(cluster.part3) ? cluster.part3 : []).map(record);
  const part3 = topics.map((topic, index) => ({
    topicId: topicId(topic.topicId, `part23.part3.${index}.topicId`, fields),
    questions: lines(topic.questions, ieltsSetLimits.question, { min: 1, max: ieltsSetLimits.part3Questions.max }),
  }));
  const total = part3.reduce((sum, topic) => sum + (topic.questions?.length ?? 0), 0);
  if (!part3.length || part3.length > ieltsSetLimits.part3Topics || part3.some((topic) => !topic.questions)
    || total < ieltsSetLimits.part3Questions.min || total > ieltsSetLimits.part3Questions.max) {
    fields["part23.part3"] = ieltsSetFieldMessages.part3;
  }
  return {
    new: {
      topicId: topicId(cluster.topicId, "part23.topicId", fields),
      cueCard: { prompt, bullets: bullets ?? [] },
      part3: part3.map((topic) => ({ topicId: topic.topicId, questions: topic.questions ?? [] })),
    },
  };
}

function readShared(body: Body, fields: Fields): IeltsSetFields {
  const title = trimmed(body.title);
  if (!title) fields.title = ieltsSetFieldMessages.required;
  else if (title.length > ieltsSetLimits.title) fields.title = ieltsSetFieldMessages.tooLong;
  return { title, part1: readPart1(body.part1, fields), part23: readPart23(body.part23, fields) };
}

function fail(fields: Fields): never {
  throw new AdminError("INVALID_INPUT", "Thông tin bộ đề chưa hợp lệ.", 400, { fields });
}

export function readCreateIeltsSet(body: Body): CreateIeltsSetInput {
  const fields: Fields = {};
  const shared = readShared(body, fields);
  const code = trimmed(body.code).toUpperCase();
  if (!/^IELTS_[A-Z0-9_]{1,60}$/.test(code)) fields.code = ieltsSetFieldMessages.code;
  const status = trimmed(body.status).toUpperCase() || "DRAFT";
  if (status !== "DRAFT" && status !== "PUBLISHED") fields.status = ieltsSetFieldMessages.reference;
  if (Object.keys(fields).length) fail(fields);
  return { ...shared, code, status: status as "DRAFT" | "PUBLISHED" };
}

export function readUpdateIeltsSet(body: Body): UpdateIeltsSetInput {
  const fields: Fields = {};
  const shared = readShared(body, fields);
  const expectedVersion = body.expectedVersion;
  if (typeof expectedVersion !== "number" || !Number.isInteger(expectedVersion) || expectedVersion < 1) fields.expectedVersion = ieltsSetFieldMessages.version;
  if (Object.keys(fields).length) fail(fields);
  return { ...shared, expectedVersion: expectedVersion as number };
}

export function readIeltsSetStatus(body: Body): "PUBLISHED" | "ARCHIVED" {
  const status = trimmed(body.status).toUpperCase();
  if (status !== "PUBLISHED" && status !== "ARCHIVED") throw new AdminError("INVALID_INPUT", "Trạng thái chưa hợp lệ.");
  return status;
}

/** The p_fields payload of admin_save_ielts_test_set. */
export function toIeltsSetRpcFields(input: IeltsSetFields & Partial<Pick<CreateIeltsSetInput, "code" | "status">>) {
  return {
    ...(input.code ? { code: input.code, status: input.status } : {}),
    title: input.title,
    part1: input.part1.map((entry) => ("groupId" in entry
      ? { group_id: entry.groupId }
      : { new: { topic_id: entry.new.topicId, questions: entry.new.questions } })),
    part23: "groupId" in input.part23
      ? { group_id: input.part23.groupId }
      : {
        new: {
          topic_id: input.part23.new.topicId,
          cue_card: input.part23.new.cueCard,
          part3: input.part23.new.part3.map((topic) => ({ topic_id: topic.topicId, questions: topic.questions })),
        },
      },
  };
}

export type ChecklistQuestion = { type: string; status: string };
export type ChecklistCluster = { part: "PART_1" | "PART_2_3"; questions: ChecklistQuestion[] };

/** The publish rule of ielts_test_set_publishable, for the set page. Archived questions do not count. */
export function ieltsSetChecklist(clusters: ChecklistCluster[]) {
  const live = (cluster: ChecklistCluster, type: string) => cluster.questions.filter((q) => q.type === type && q.status !== "ARCHIVED").length;
  const cueCards = clusters.filter((cluster) => cluster.part === "PART_2_3");
  return {
    part1: clusters.some((cluster) => cluster.part === "PART_1" && live(cluster, "IELTS_PART_1") >= 2),
    cueCard: cueCards.length === 1 && live(cueCards[0], "IELTS_PART_2_CUE_CARD") === 1,
    part3: cueCards.length === 1 && live(cueCards[0], "IELTS_PART_3") >= 2,
  };
}
