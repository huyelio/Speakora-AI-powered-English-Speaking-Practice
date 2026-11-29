import type { SupabaseClient } from "@supabase/supabase-js";
import type { CefrLevel, LearnerLevel } from "../profile/types";
import type { PronunciationAnalysisResult } from "../pronunciation-analysis/types";
import { weaknessProfile, type SkillObservation, type WeaknessProfile } from "./weakness";
import { observeAssessment, observeSpeakingPronunciation, observeWordPronunciation } from "./weakness-sources";

/** How many recent sessions of each source are read; the profile window is applied on top. */
export const RECENT_SOURCES = 5;

export type LearnerWeakness = {
  profile: WeaknessProfile;
  /** Observations by source id (practice or pronunciation session), for review suggestions tied to one session. */
  bySource: ReadonlyMap<string, readonly SkillObservation[]>;
};

const bandFloor: Readonly<Record<LearnerLevel, CefrLevel>> = { BEGINNER: "A1", INTERMEDIATE: "B1", ADVANCED: "C1" };

/** The learner's CEFR content level, or the lowest level of their band when none was set (fewer false weaknesses). */
export function referenceLevelOf(profile: { current_level?: CefrLevel | null; level: LearnerLevel }): CefrLevel {
  return profile.current_level ?? bandFloor[profile.level];
}

type AssessmentRow = { session_id: string; raw_output: unknown; created_at: string };
type QuestionRow = { session_id: string; user_answers: unknown };
type WordSessionRow = { id: string; completed_at: string; pronunciation_session_items: unknown };
type WordItemRow = { id: string; vocabulary_item_id: string; snapshot: unknown };
type AttemptRow = { session_item_id: string; normalized_result: PronunciationAnalysisResult | null; completed_at: string | null; id: string };

const many = <T,>(value: unknown): T[] => (Array.isArray(value) ? value : value ? [value] : []) as T[];

function snapshotWord(snapshot: unknown): string {
  const word = snapshot && typeof snapshot === "object" ? (snapshot as Record<string, unknown>).word : null;
  return typeof word === "string" ? word : "";
}

/** The stored pronunciation of one answer, rewrapped in the shape `readPronunciationResults` reads. */
function answerPronunciation(answers: unknown): unknown {
  const transcript = many<{ transcripts: unknown }>(answers).flatMap((answer) => many<{ pronunciation: unknown }>(answer.transcripts))[0];
  return transcript ? { pronunciation: transcript.pronunciation } : {};
}

/**
 * Reads the evidence for a learner's weakness profile with bounded queries: the 5 latest graded General sessions
 * (plus `extraSpeakingSessionIds`, the roadmap sessions a review needs), the pronunciation of those answers (only the
 * `pronunciation` branch of `provider_metadata`), and the 5 latest completed word pronunciation sessions.
 * Every query is filtered by the learner.
 */
export async function loadLearnerWeakness(
  db: SupabaseClient,
  userId: string,
  /** `extraSpeakingSessionIds` may be a promise, so callers can start this load before they know them. */
  options: { referenceLevel: CefrLevel; extraSpeakingSessionIds?: readonly string[] | Promise<readonly string[]> },
): Promise<LearnerWeakness> {
  const extraQuery = Promise.resolve(options.extraSpeakingSessionIds ?? []).then(async (ids): Promise<{ data: unknown[] | null; error: unknown }> => {
    const extraIds = [...new Set(ids)];
    if (!extraIds.length) return { data: [], error: null };
    return db.from("session_assessments").select("session_id,raw_output,created_at,practice_sessions!inner(user_id)")
      .eq("assessment_mode", "GENERAL").eq("practice_sessions.user_id", userId).in("session_id", extraIds);
  });
  const [recent, extra, wordSessions] = await Promise.all([
    db.from("session_assessments")
      .select("session_id,raw_output,created_at,practice_sessions!inner(user_id,status)")
      .eq("assessment_mode", "GENERAL")
      .eq("practice_sessions.user_id", userId)
      .eq("practice_sessions.status", "COMPLETED")
      .or("session_kind.is.null,session_kind.neq.QUICK_CHECK", { referencedTable: "practice_sessions" })
      .order("created_at", { ascending: false })
      .limit(RECENT_SOURCES),
    extraQuery,
    db.from("pronunciation_sessions")
      .select("id,completed_at,pronunciation_session_items(id,vocabulary_item_id,snapshot)")
      .eq("user_id", userId)
      .eq("status", "COMPLETED")
      .order("completed_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(RECENT_SOURCES),
  ]);
  if (recent.error || extra.error || wordSessions.error) throw new Error("Unable to load learner weaknesses.");

  const assessments = new Map<string, AssessmentRow>();
  for (const row of [...(recent.data ?? []), ...(extra.data ?? [])] as AssessmentRow[]) assessments.set(row.session_id, row);
  const sessionIds = [...assessments.keys()];
  const words = (wordSessions.data ?? []) as WordSessionRow[];
  const itemIds = words.flatMap((session) => many<WordItemRow>(session.pronunciation_session_items).map((item) => item.id));

  const [questions, attempts] = await Promise.all([
    sessionIds.length
      ? db.from("session_questions")
        .select("session_id,sequence_no,user_answers(transcripts(pronunciation:provider_metadata->pronunciation))")
        .in("session_id", sessionIds)
        .order("sequence_no", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    itemIds.length
      ? db.from("pronunciation_attempts")
        .select("id,session_item_id,normalized_result,completed_at")
        .in("session_item_id", itemIds)
        .eq("status", "COMPLETED")
        .order("completed_at", { ascending: false })
        .order("id", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (questions.error || attempts.error) throw new Error("Unable to load learner weaknesses.");

  const metadataBySession = new Map<string, unknown[]>();
  for (const row of (questions.data ?? []) as QuestionRow[]) {
    metadataBySession.set(row.session_id, [...(metadataBySession.get(row.session_id) ?? []), answerPronunciation(row.user_answers)]);
  }
  const latestByItem = new Map<string, PronunciationAnalysisResult>();
  for (const attempt of (attempts.data ?? []) as AttemptRow[]) {
    if (attempt.normalized_result && attempt.completed_at && !latestByItem.has(attempt.session_item_id)) {
      latestByItem.set(attempt.session_item_id, attempt.normalized_result);
    }
  }

  const bySource = new Map<string, SkillObservation[]>();
  const add = (id: string, observations: SkillObservation[]) => {
    if (observations.length) bySource.set(id, [...(bySource.get(id) ?? []), ...observations]);
  };
  for (const row of assessments.values()) {
    add(row.session_id, observeAssessment({ sessionId: row.session_id, assessedAt: row.created_at, rawOutput: row.raw_output, referenceLevel: options.referenceLevel }));
    add(row.session_id, observeSpeakingPronunciation({ sessionId: row.session_id, observedAt: row.created_at, metadata: metadataBySession.get(row.session_id) ?? [] }));
  }
  for (const session of words) {
    add(session.id, observeWordPronunciation({
      sessionId: session.id,
      observedAt: session.completed_at,
      items: many<WordItemRow>(session.pronunciation_session_items).map((item) => ({
        vocabularyItemId: item.vocabulary_item_id, word: snapshotWord(item.snapshot), result: latestByItem.get(item.id) ?? null,
      })),
    }));
  }
  return { profile: weaknessProfile([...bySource.values()].flat()), bySource };
}
