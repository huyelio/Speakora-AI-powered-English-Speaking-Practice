import "server-only";
import { getSupabaseAdminClient } from "../../lib/supabase/server";
import type { CefrLevel } from "../profile/types";
import { findSentence, itemFromDb, toSnapshot, type GrammarItemRow, type GrammarLessonSnapshot } from "./types";

const db = () => getSupabaseAdminClient();
const columns = "id, slug, topic_id, title, explanation, patterns, common_mistakes, quiz, speaking_prompt, cefr_level, tags, status, version, created_at, updated_at";

export type GrammarCard = { itemId: string; slug: string; title: string; cefrLevel: CefrLevel; summary: string; learned: boolean };

/** PUBLISHED lessons for the library list, with the learner's "Đã học" marks. Ordered by level, then title. */
export async function listPublishedGrammar(userId: string): Promise<GrammarCard[]> {
  const [items, progress] = await Promise.all([
    db().from("grammar_items").select("id, slug, title, explanation, cefr_level").eq("status", "PUBLISHED").order("cefr_level").order("title"),
    db().from("grammar_progress").select("grammar_item_id").eq("user_id", userId),
  ]);
  if (items.error || progress.error) throw new Error("Unable to load grammar lessons.");
  const learned = new Set(((progress.data ?? []) as { grammar_item_id: string }[]).map((row) => row.grammar_item_id));
  return ((items.data ?? []) as { id: string; slug: string; title: string; explanation: string; cefr_level: CefrLevel }[]).map((row) => ({
    itemId: row.id, slug: row.slug, title: row.title, cefrLevel: row.cefr_level, summary: row.explanation, learned: learned.has(row.id),
  }));
}

/** One PUBLISHED lesson by slug, or null for unknown, draft and hidden lessons. */
export async function getPublishedGrammar(slug: string): Promise<GrammarItemRow | null> {
  const { data, error } = await db().from("grammar_items").select(columns).eq("slug", slug).eq("status", "PUBLISHED").maybeSingle();
  if (error) throw new Error("Unable to load the grammar lesson.");
  return data ? itemFromDb(data) : null;
}

async function getPublishedById(itemId: string): Promise<GrammarItemRow | null> {
  const { data, error } = await db().from("grammar_items").select(columns).eq("id", itemId).eq("status", "PUBLISHED").maybeSingle();
  if (error) throw new Error("Unable to load the grammar lesson.");
  return data ? itemFromDb(data) : null;
}

/** PUBLISHED lessons for the given slugs, as snapshots keyed by slug. The roadmap reads its lessons through here. */
export async function loadPublishedLessons(slugs: readonly string[]): Promise<Map<string, GrammarLessonSnapshot>> {
  if (!slugs.length) return new Map();
  const { data, error } = await db().from("grammar_items").select(columns).in("slug", [...new Set(slugs)]).eq("status", "PUBLISHED");
  if (error) throw new Error("Unable to load grammar lessons.");
  return new Map((data ?? []).map((row: Record<string, unknown>) => {
    const lesson = toSnapshot(itemFromDb(row));
    return [lesson.slug, lesson];
  }));
}

/** Every PUBLISHED lesson as a snapshot with its topic id, for the roadmap step generator. */
export async function loadAllPublishedLessons(): Promise<{ lesson: GrammarLessonSnapshot; topicId: string | null }[]> {
  const { data, error } = await db().from("grammar_items").select(columns).eq("status", "PUBLISHED");
  if (error) throw new Error("Unable to load grammar lessons.");
  return (data ?? []).map((row: Record<string, unknown>) => {
    const item = itemFromDb(row);
    return { lesson: toSnapshot(item), topicId: item.topicId };
  });
}

export async function getLearnedAt(userId: string, itemId: string): Promise<string | null> {
  const { data, error } = await db().from("grammar_progress").select("learned_at").eq("user_id", userId).eq("grammar_item_id", itemId).maybeSingle();
  if (error) throw new Error("Unable to load grammar progress.");
  return (data as { learned_at: string } | null)?.learned_at ?? null;
}

/** Idempotent: the first mark wins, a replay returns it. */
export async function recordLearned(userId: string, itemId: string, itemVersion: number): Promise<string> {
  const { error } = await db().from("grammar_progress").upsert(
    { user_id: userId, grammar_item_id: itemId, item_version: itemVersion },
    { onConflict: "user_id,grammar_item_id", ignoreDuplicates: true },
  );
  if (error) throw new Error("Unable to save grammar progress.");
  const learnedAt = await getLearnedAt(userId, itemId);
  if (!learnedAt) throw new Error("Grammar progress was not saved.");
  return learnedAt;
}

/** "Đã học" from the library: only a PUBLISHED lesson. No XP, streak or roadmap change. Null when not available. */
export async function markLearned(userId: string, itemId: string): Promise<{ learnedAt: string } | null> {
  const item = await getPublishedById(itemId);
  if (!item) return null;
  return { learnedAt: await recordLearned(userId, item.itemId, item.version) };
}

/** The sentence text for TTS, from a PUBLISHED lesson only. */
export async function publishedSentence(itemId: string, sentenceId: string): Promise<string | null> {
  const item = await getPublishedById(itemId);
  return item ? findSentence(item, sentenceId) : null;
}
