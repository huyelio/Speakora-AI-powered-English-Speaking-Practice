import "server-only";
import { getSupabaseAdminClient } from "../../lib/supabase/server";
import { AdminError, fromRpcError } from "./errors";
import { mapTopicRow, type CreateTopicInput, type TopicFields, type TopicRow } from "./topics-input";

const notFound = { NOT_FOUND: "Không tìm thấy chủ đề." };

export async function listTopics(): Promise<TopicRow[]> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_list_topics");
  if (error) throw new Error("Unable to list topics.");
  return ((data ?? []) as Record<string, unknown>[]).map(mapTopicRow);
}

export async function getTopic(id: string): Promise<TopicRow> {
  const topic = (await listTopics()).find((row) => row.id === id);
  if (!topic) throw new AdminError("NOT_FOUND", notFound.NOT_FOUND, 404);
  return topic;
}

function fields(input: TopicFields) {
  return { name: input.name, description: input.description, difficulty_level: input.difficulty };
}

export async function createTopic(actorId: string, input: CreateTopicInput): Promise<{ id: string }> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_save_topic", {
    p_actor: actorId,
    p_topic_id: null,
    p_fields: { ...fields(input), mode_id: input.modeId, slug: input.slug, is_active: input.isActive },
  });
  if (error) throw fromRpcError(error, "Unable to create topic.", notFound);
  return { id: data.id };
}

export async function updateTopic(actorId: string, id: string, input: TopicFields): Promise<{ id: string }> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_save_topic", { p_actor: actorId, p_topic_id: id, p_fields: fields(input) });
  if (error) throw fromRpcError(error, "Unable to update topic.", notFound);
  return { id: data.id };
}

export async function setTopicActive(actorId: string, id: string, active: boolean): Promise<{ id: string; isActive: boolean }> {
  const { data, error } = await getSupabaseAdminClient().rpc("admin_set_topic_active", { p_actor: actorId, p_topic_id: id, p_active: active });
  if (error) throw fromRpcError(error, "Unable to change topic visibility.", notFound);
  return { id: data.id, isActive: Boolean(data.is_active) };
}
