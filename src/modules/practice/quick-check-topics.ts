import "server-only";
import { getSupabaseAdminClient } from "../../lib/supabase/server";
import { opinionSlots } from "./quick-check-selection";

export type QuickCheckTopic = { id: string; slug: string; name: string };

/**
 * Active General topics that have a Quick Check set (their warmup question `GENERAL_<PREFIX>_B_001` is ACTIVE and the
 * prefix has an opinion slot). Offered to guests on /quick-check; session creation still checks all three questions.
 */
export async function listQuickCheckTopics(): Promise<QuickCheckTopic[]> {
  const { data, error } = await getSupabaseAdminClient()
    .from("questions")
    .select("code,topics!inner(id,slug,name,is_active),practice_modes!inner(code)")
    .like("code", "GENERAL\\_%\\_B\\_001")
    .eq("status", "ACTIVE")
    .eq("topics.is_active", true)
    .eq("practice_modes.code", "GENERAL");
  if (error) throw new Error("Unable to load Quick Check topics.");
  const topics = new Map<string, QuickCheckTopic>();
  for (const row of (data ?? []) as { code: string; topics: QuickCheckTopic | QuickCheckTopic[] }[]) {
    const prefix = row.code.match(/^GENERAL_(.+)_B_001$/)?.[1];
    const topic = Array.isArray(row.topics) ? row.topics[0] : row.topics;
    if (prefix && opinionSlots[prefix] && topic) topics.set(topic.id, { id: topic.id, slug: topic.slug, name: topic.name });
  }
  return [...topics.values()].sort((left, right) => left.name.localeCompare(right.name));
}
