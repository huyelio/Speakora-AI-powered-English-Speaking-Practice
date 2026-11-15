import "server-only";
import { getSupabaseAdminClient } from "../../../lib/supabase/server";
import { itemFromDb, type GrammarItemRow } from "../../grammar/types";
import { AdminError, fromRpcError } from "../errors";
import type { GrammarFilters } from "./filters";
import { toGrammarRpcFields, type CreateGrammarInput, type UpdateGrammarInput } from "./input";

const columns = "id, slug, topic_id, title, explanation, patterns, common_mistakes, quiz, speaking_prompt, cefr_level, tags, status, version, created_at, updated_at";
const messages = {
  NOT_FOUND: "Không tìm thấy bài ngữ pháp.",
  VERSION_CONFLICT: "Bài này vừa được người khác sửa. Hãy tải lại trang rồi sửa lại.",
  INVALID_REFERENCE: "Chủ đề phải thuộc chế độ General.",
  DUPLICATE_SLUG: "Đường dẫn này đã được bài khác dùng.",
  IN_USE: "Chỉ xóa được bài nháp chưa có người học. Hãy ẩn bài thay vì xóa.",
  // The database refuses to save or publish a lesson learners can see without its required content.
  INVALID_INPUT: "Để xuất bản, bài cần phần giải thích và 1–4 mẫu câu, mỗi mẫu có ít nhất một ví dụ.",
};

export type GrammarUsage = { learners: number };

export async function listGrammar(filters: GrammarFilters) {
  let query = getSupabaseAdminClient().from("grammar_items").select(columns, { count: "exact" });
  if (filters.topicId) query = query.eq("topic_id", filters.topicId);
  if (filters.cefr) query = query.eq("cefr_level", filters.cefr);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.q) query = query.or(`title.ilike.*${filters.q}*,slug.ilike.*${filters.q}*`);
  const from = (filters.page - 1) * filters.pageSize;
  const { data, error, count } = await query.order("cefr_level").order("title").order("id").range(from, from + filters.pageSize - 1);
  if (error) throw new Error("Unable to list grammar lessons.");
  return { items: (data ?? []).map(itemFromDb), total: count ?? 0, page: filters.page, pageSize: filters.pageSize };
}

export async function getGrammar(id: string): Promise<{ item: GrammarItemRow; usage: GrammarUsage }> {
  const db = getSupabaseAdminClient();
  const [item, usage] = await Promise.all([
    db.from("grammar_items").select(columns).eq("id", id).maybeSingle(),
    db.rpc("admin_grammar_usage", { p_item_id: id }),
  ]);
  if (item.error || usage.error) throw new Error("Unable to load the grammar lesson.");
  if (!item.data) throw new AdminError("NOT_FOUND", messages.NOT_FOUND, 404);
  return { item: itemFromDb(item.data), usage: { learners: Number(usage.data?.learners ?? 0) } };
}

export async function createGrammar(actorId: string | null, input: CreateGrammarInput): Promise<GrammarItemRow> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_save_grammar_item", {
    p_actor: actorId, p_item_id: null, p_expected_version: null, p_fields: toGrammarRpcFields(input),
  });
  if (error) throw fromRpcError(error, "Unable to create the grammar lesson.", messages);
  return itemFromDb(data);
}

export async function updateGrammar(actorId: string, id: string, input: UpdateGrammarInput): Promise<GrammarItemRow> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_save_grammar_item", {
    p_actor: actorId, p_item_id: id, p_expected_version: input.expectedVersion, p_fields: toGrammarRpcFields(input),
  });
  if (error) throw fromRpcError(error, "Unable to update the grammar lesson.", messages);
  return itemFromDb(data);
}

export async function setGrammarStatus(actorId: string | null, id: string, status: "PUBLISHED" | "ARCHIVED"): Promise<GrammarItemRow> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_set_grammar_status", { p_actor: actorId, p_item_id: id, p_status: status });
  if (error) throw fromRpcError(error, "Unable to change the grammar lesson status.", messages);
  return itemFromDb(data);
}

export async function deleteGrammar(actorId: string, id: string): Promise<void> {
  const { error } = await getSupabaseAdminClient().rpc("admin_delete_grammar_item", { p_actor: actorId, p_item_id: id });
  if (error) throw fromRpcError(error, "Unable to delete the grammar lesson.", messages);
}
