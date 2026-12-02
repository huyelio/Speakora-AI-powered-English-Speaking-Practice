import "server-only";
import { getSupabaseAdminClient } from "../../../lib/supabase/server";
import { AdminError, fromRpcError } from "../errors";
import type { IeltsSetFilters } from "./filters";
import { toIeltsSetRpcFields, type CreateIeltsSetInput, type UpdateIeltsSetInput } from "./input";

const messages = {
  NOT_FOUND: "Không tìm thấy bộ đề.",
  VERSION_CONFLICT: "Bộ đề vừa được người khác sửa. Hãy tải lại trang rồi sửa lại.",
  DUPLICATE_CODE: "Mã bộ đề đã tồn tại.",
  INVALID_REFERENCE: "Cụm câu hỏi hoặc chủ đề không hợp lệ cho phần này.",
  IN_USE: "Chỉ xóa được bộ đề nháp chưa có phiên luyện nào. Hãy ẩn bộ đề thay vì xóa.",
};

export type IeltsSetStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";
export type IeltsSetListItem = { id: string; code: string; title: string; status: IeltsSetStatus; updatedAt: string; part1Count: number; cueCard: string | null };
export type IeltsClusterQuestion = { id: string; code: string; prompt: string; type: string; status: string; sequence: number | null; topicName: string | null };
export type IeltsSetCluster = { groupId: string; code: string; title: string; part: "PART_1" | "PART_2_3"; questions: IeltsClusterQuestion[] };
export type IeltsSetDetail = { id: string; code: string; title: string; status: IeltsSetStatus; version: number; updatedAt: string; clusters: IeltsSetCluster[]; sessions: number };
export type IeltsClusterOption = {
  groupId: string; code: string; title: string; part: "PART_1" | "PART_2_3"; topicName: string | null; questions: number; usedBy: { setId: string; code: string }[];
};
export type IeltsTopic = { id: string; name: string; slug: string; isActive: boolean };

const one = <T>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? value[0] ?? null : value ?? null);
type Row = Record<string, any>;

export async function listIeltsSets(filters: IeltsSetFilters) {
  let query = getSupabaseAdminClient()
    .from("ielts_test_sets")
    .select("id, code, title, status, updated_at, ielts_test_set_groups(part, question_groups(title))", { count: "exact" });
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.q) query = query.or(`code.ilike.*${filters.q}*,title.ilike.*${filters.q}*`);
  const from = (filters.page - 1) * filters.pageSize;
  const { data, error, count } = await query.order("code").range(from, from + filters.pageSize - 1);
  if (error) throw new Error("Unable to list IELTS test sets.");
  const items = (data ?? []).map((row: Row): IeltsSetListItem => {
    const links = (row.ielts_test_set_groups ?? []) as Row[];
    return {
      id: row.id, code: row.code, title: row.title, status: row.status, updatedAt: row.updated_at,
      part1Count: links.filter((link) => link.part === "PART_1").length,
      cueCard: one<Row>(links.find((link) => link.part === "PART_2_3")?.question_groups)?.title ?? null,
    };
  });
  return { items, total: count ?? 0, page: filters.page, pageSize: filters.pageSize };
}

export async function getIeltsSet(id: string): Promise<IeltsSetDetail> {
  const db = getSupabaseAdminClient();
  const [set, sessions] = await Promise.all([
    db.from("ielts_test_sets")
      .select("id, code, title, status, version, updated_at, ielts_test_set_groups(part, sequence_no, question_groups(id, code, title, questions(id, code, prompt_text, status, sequence_in_group, question_types(code), topics(name))))")
      .eq("id", id).maybeSingle(),
    db.from("practice_sessions").select("id", { count: "exact", head: true }).eq("test_set_id", id),
  ]);
  if (set.error || sessions.error) throw new Error("Unable to load the IELTS test set.");
  if (!set.data) throw new AdminError("NOT_FOUND", messages.NOT_FOUND, 404);
  const row = set.data as Row;
  const clusters = ((row.ielts_test_set_groups ?? []) as Row[])
    .sort((a, b) => a.sequence_no - b.sequence_no)
    .flatMap((link): IeltsSetCluster[] => {
      const group = one<Row>(link.question_groups);
      if (!group) return [];
      const questions = ((group.questions ?? []) as Row[]).map((question): IeltsClusterQuestion => ({
        id: question.id, code: question.code, prompt: question.prompt_text, status: question.status, sequence: question.sequence_in_group ?? null,
        type: one<Row>(question.question_types)?.code ?? "", topicName: one<Row>(question.topics)?.name ?? null,
      })).sort((a, b) => (a.sequence ?? Infinity) - (b.sequence ?? Infinity) || a.code.localeCompare(b.code));
      return [{ groupId: group.id, code: group.code, title: group.title, part: link.part, questions }];
    });
  return { id: row.id, code: row.code, title: row.title, status: row.status, version: row.version, updatedAt: row.updated_at, clusters, sessions: sessions.count ?? 0 };
}

/** IELTS clusters for the set form, with the sets that use each one. */
export async function listIeltsClusters(): Promise<IeltsClusterOption[]> {
  const { data, error } = await getSupabaseAdminClient()
    .from("question_groups")
    .select("id, code, title, group_type, topics(name), practice_modes!inner(code), questions(id), ielts_test_set_groups(test_set_id, ielts_test_sets(code))")
    .eq("practice_modes.code", "IELTS")
    .in("group_type", ["TOPIC_SET", "CUE_CARD_SET"])
    .order("code");
  if (error) throw new Error("Unable to list IELTS clusters.");
  return (data ?? []).map((row: Row) => ({
    groupId: row.id, code: row.code, title: row.title, part: row.group_type === "TOPIC_SET" ? "PART_1" : "PART_2_3",
    topicName: one<Row>(row.topics)?.name ?? null,
    questions: (row.questions ?? []).length,
    usedBy: ((row.ielts_test_set_groups ?? []) as Row[]).map((link) => ({ setId: link.test_set_id, code: one<Row>(link.ielts_test_sets)?.code ?? "" })),
  }));
}

export async function listIeltsTopics(): Promise<IeltsTopic[]> {
  const { data, error } = await getSupabaseAdminClient()
    .from("topics").select("id, name, slug, is_active, practice_modes!inner(code)").eq("practice_modes.code", "IELTS").order("name");
  if (error) throw new Error("Unable to list IELTS topics.");
  return (data ?? []).map((row: Row) => ({ id: row.id, name: row.name, slug: row.slug, isActive: row.is_active }));
}

type SetState = { id: string; code: string; title: string; status: IeltsSetStatus; version: number };
const stateFromRpc = (data: Row): SetState => ({ id: data.id, code: data.code, title: data.title, status: data.status, version: data.version });

export async function createIeltsSet(actorId: string | null, input: CreateIeltsSetInput): Promise<SetState> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_save_ielts_test_set", {
    p_actor: actorId, p_set_id: null, p_expected_version: null, p_fields: toIeltsSetRpcFields(input),
  });
  if (error) throw fromRpcError(error, "Unable to create the IELTS test set.", messages);
  return stateFromRpc(data);
}

export async function updateIeltsSet(actorId: string, id: string, input: UpdateIeltsSetInput): Promise<SetState> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_save_ielts_test_set", {
    p_actor: actorId, p_set_id: id, p_expected_version: input.expectedVersion, p_fields: toIeltsSetRpcFields(input),
  });
  if (error) throw fromRpcError(error, "Unable to update the IELTS test set.", messages);
  return stateFromRpc(data);
}

export async function setIeltsSetStatus(actorId: string, id: string, status: "PUBLISHED" | "ARCHIVED"): Promise<SetState> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_set_ielts_test_set_status", { p_actor: actorId, p_set_id: id, p_status: status });
  if (error) throw fromRpcError(error, "Unable to change the IELTS test set status.", messages);
  return stateFromRpc(data);
}

export async function deleteIeltsSet(actorId: string, id: string): Promise<void> {
  const { error } = await getSupabaseAdminClient().rpc("admin_delete_ielts_test_set", { p_actor: actorId, p_set_id: id });
  if (error) throw fromRpcError(error, "Unable to delete the IELTS test set.", messages);
}
