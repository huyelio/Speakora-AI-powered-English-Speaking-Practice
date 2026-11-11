import "server-only";
import { getSupabaseAdminClient } from "../../../lib/supabase/server";
import { AdminError, fromRpcError } from "../errors";
import { pageRange, type QuestionFilters } from "./filters";
import { toRpcFields, type CreateQuestionInput, type QuestionStatus, type UpdateQuestionInput } from "./input";

export type ModeRef = { id: string; code: string; name: string };
export type QuestionTypeRef = { id: string; modeId: string; code: string; name: string };
export type TopicRef = { id: string; modeId: string | null; slug: string; name: string; isActive: boolean };
export type QuestionReference = { modes: ModeRef[]; questionTypes: QuestionTypeRef[]; topics: TopicRef[] };

export type QuestionRow = {
  id: string;
  code: string;
  modeId: string;
  questionTypeId: string;
  topicId: string | null;
  promptText: string;
  difficulty: string;
  status: QuestionStatus;
  version: number;
  updatedAt: string;
};

export type PromptItem = { itemType: string; content: string; sequenceNo: number };

export type QuestionDetail = QuestionRow & {
  instructionText: string | null;
  prepSeconds: number | null;
  answerSeconds: number | null;
  replayLimit: number | null;
  groupId: string | null;
  promptItems: PromptItem[];
};

type Db = Record<string, any>;

const rowColumns = "id, code, mode_id, question_type_id, topic_id, prompt_text, difficulty_level, status, version, updated_at";
const detailColumns = `${rowColumns}, instruction_text, prep_seconds, answer_seconds, replay_limit, group_id, question_prompt_items(item_type, content, sequence_no)`;

export function mapQuestionRow(row: Db): QuestionRow {
  return {
    id: row.id,
    code: row.code,
    modeId: row.mode_id,
    questionTypeId: row.question_type_id,
    topicId: row.topic_id ?? null,
    promptText: row.prompt_text,
    difficulty: row.difficulty_level,
    status: row.status,
    version: row.version,
    updatedAt: row.updated_at,
  };
}

/** Accepts both the table row (with embedded question_prompt_items) and the RPC state (prompt_items). */
export function mapQuestionDetail(row: Db): QuestionDetail {
  const items: Db[] = row.question_prompt_items ?? row.prompt_items ?? [];
  return {
    ...mapQuestionRow(row),
    instructionText: row.instruction_text ?? null,
    prepSeconds: row.prep_seconds ?? null,
    answerSeconds: row.answer_seconds ?? null,
    replayLimit: row.replay_limit ?? null,
    groupId: row.group_id ?? null,
    promptItems: items
      .map((item) => ({ itemType: item.item_type, content: item.content, sequenceNo: item.sequence_no }))
      .sort((left, right) => left.sequenceNo - right.sequenceNo),
  };
}

export async function getQuestionReference(): Promise<QuestionReference> {
  const db = getSupabaseAdminClient();
  const [modes, types, topics] = await Promise.all([
    db.from("practice_modes").select("id, code, name").order("code"),
    db.from("question_types").select("id, mode_id, code, name, sort_order").order("sort_order"),
    db.from("topics").select("id, mode_id, slug, name, is_active").order("name"),
  ]);
  if (modes.error || types.error || topics.error) throw new Error("Unable to load question reference data.");
  return {
    modes: (modes.data ?? []).map((row: Db) => ({ id: row.id, code: row.code, name: row.name })),
    questionTypes: (types.data ?? []).map((row: Db) => ({ id: row.id, modeId: row.mode_id, code: row.code, name: row.name })),
    topics: (topics.data ?? []).map((row: Db) => ({ id: row.id, modeId: row.mode_id, slug: row.slug, name: row.name, isActive: row.is_active })),
  };
}

export async function listQuestions(filters: QuestionFilters, reference: QuestionReference) {
  let query = getSupabaseAdminClient().from("questions").select(rowColumns, { count: "exact" });
  if (filters.mode) {
    const mode = reference.modes.find((item) => item.code === filters.mode);
    if (!mode) return { items: [], total: 0, page: filters.page, pageSize: filters.pageSize };
    query = query.eq("mode_id", mode.id);
  }
  if (filters.topicId) query = query.eq("topic_id", filters.topicId);
  if (filters.difficulty) query = query.eq("difficulty_level", filters.difficulty);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.q) query = query.or(`code.ilike.*${filters.q}*,prompt_text.ilike.*${filters.q}*`);
  const [from, to] = pageRange(filters);
  const { data, error, count } = await query.order("code").range(from, to);
  if (error) throw new Error("Unable to list questions.");
  return { items: (data ?? []).map(mapQuestionRow), total: count ?? 0, page: filters.page, pageSize: filters.pageSize };
}

export async function getQuestion(id: string): Promise<{ question: QuestionDetail; usage: { sessionCount: number } }> {
  const db = getSupabaseAdminClient();
  const [question, usage] = await Promise.all([
    db.from("questions").select(detailColumns).eq("id", id).maybeSingle(),
    db.from("session_questions").select("id", { count: "exact", head: true }).eq("question_id", id),
  ]);
  if (question.error || usage.error) throw new Error("Unable to load question.");
  if (!question.data) throw new AdminError("NOT_FOUND", "Không tìm thấy câu hỏi.", 404);
  return { question: mapQuestionDetail(question.data), usage: { sessionCount: usage.count ?? 0 } };
}

export async function createQuestion(actorId: string, input: CreateQuestionInput): Promise<QuestionDetail> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_save_question", {
    p_actor: actorId,
    p_question_id: null,
    p_expected_version: null,
    ...toRpcFields(input),
  });
  if (error) throw fromRpcError(error, "Unable to create question.");
  return mapQuestionDetail(data);
}

export async function updateQuestion(actorId: string, id: string, input: UpdateQuestionInput): Promise<QuestionDetail> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_save_question", {
    p_actor: actorId,
    p_question_id: id,
    p_expected_version: input.expectedVersion,
    ...toRpcFields(input),
  });
  if (error) throw fromRpcError(error, "Unable to update question.");
  return mapQuestionDetail(data);
}

export async function setQuestionStatus(actorId: string, id: string, status: QuestionStatus): Promise<QuestionDetail> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_set_question_status", { p_actor: actorId, p_question_id: id, p_status: status });
  if (error) throw fromRpcError(error, "Unable to change question status.");
  return mapQuestionDetail(data);
}
