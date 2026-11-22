import type { GrammarLessonSnapshot } from "../../grammar/types";
import type { CefrLevel } from "../../profile/types";

/** Roadmap goals, one per profile learning need except IELTS and TOEIC. `CORE` units serve every goal. */
export const roadmapGoalCodes = [
  "DAILY_COMMUNICATION", "SOCIAL", "TRAVEL", "WORK", "INTERVIEW", "STUDY", "STUDY_ABROAD", "PRESENTATION", "SELF_DEVELOPMENT",
] as const;
export type RoadmapGoalCode = (typeof roadmapGoalCodes)[number];
export type CatalogGoalCode = RoadmapGoalCode | "CORE";

export const activityTypes = ["VOCAB", "GRAMMAR_TIP", "PRONUNCIATION", "SPEAKING", "ROLEPLAY"] as const;
export type ActivityType = (typeof activityTypes)[number];

/** Skill tags from `assessment/general-schema.ts` that may point to a review. Topic tags never do. */
export const reviewSkillTags = ["VOCABULARY", "GRAMMAR", "FLUENCY", "COHERENCE"] as const;
export type ReviewSkillTag = (typeof reviewSkillTags)[number];

type ActivityBase = {
  /** Stable across versions. A change to what must be learned raises `version`. */
  id: string;
  version: number;
  /** Vietnamese source text, rendered with `t.dynamic`. */
  title: string;
  orderIndex: number;
  estimatedMinutes: number;
};

export type VocabActivity = ActivityBase & {
  type: "VOCAB";
  required: true;
  preview: { words: { en: string; vi: string; example: string }[] };
  source: { kind: "INLINE"; vocabularyTopicSlug?: string };
};
/**
 * A grammar lesson from the library (`grammar_items`), referenced by its never-changing slug. The catalog entry has
 * no preview; confirming a roadmap snapshots the PUBLISHED lesson into `preview.lesson` (see `../snapshot.ts`).
 */
export type LibraryGrammarActivity = ActivityBase & {
  type: "GRAMMAR_TIP";
  required: true;
  source: { kind: "GRAMMAR_ITEM"; slug: string };
  preview?: { lesson: GrammarLessonSnapshot };
};
/** Read-only: steps of roadmaps confirmed before 2026-11-15 kept hard-coded patterns. */
export type LegacyGrammarActivity = ActivityBase & {
  type: "GRAMMAR_TIP";
  required: true;
  preview: { patterns: { pattern: string; vi: string; examples: string[] }[] };
  source: { kind: "INLINE" };
};
export type GrammarTipActivity = LibraryGrammarActivity | LegacyGrammarActivity;

export function isLibraryGrammar(activity: CatalogActivity): activity is LibraryGrammarActivity {
  return activity.type === "GRAMMAR_TIP" && activity.source.kind === "GRAMMAR_ITEM";
}
export type SpeakingActivity = ActivityBase & {
  type: "SPEAKING";
  required: true;
  /** Reviewed question set, resolved by stable `questions.code` on the server. All codes share one GENERAL topic. */
  source: { kind: "GENERAL_PRACTICE"; topicSlug: string; questionCodes: string[] };
};
export type PronunciationActivity = ActivityBase & {
  type: "PRONUNCIATION";
  required: false;
  preview: { words: string[] };
  /** Navigation only: the pronunciation module has no word-set launch, so this is never tracked. */
  source: { kind: "VOCAB_TOPIC_LINK"; topicSlug: string };
};
export type RoleplayActivity = ActivityBase & {
  type: "ROLEPLAY";
  required: false;
  source: { kind: "CONVERSATION_SCENARIO"; scenarioKey: string };
};
export type CatalogActivity = VocabActivity | GrammarTipActivity | SpeakingActivity | PronunciationActivity | RoleplayActivity;

export type CatalogUnit = {
  id: string;
  version: number;
  status: "PUBLISHED" | "DRAFT";
  goalCodes: CatalogGoalCode[];
  contentLevel: CefrLevel;
  title: string;
  objective: string;
  orderIndex: number;
  prerequisites: { unitId: string; unitVersion: number }[];
  activities: CatalogActivity[];
  /** Which activity a skill tag from a roadmap speaking assessment suggests reviewing. */
  reviewMap: Partial<Record<ReviewSkillTag, string>>;
};
