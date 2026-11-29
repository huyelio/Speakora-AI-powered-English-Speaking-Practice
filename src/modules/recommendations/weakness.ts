import type { CefrLevel } from "../profile/types";

/**
 * Learner weaknesses derived by rules from structured evidence, never from tags the model chose (report §3.3).
 * Each source (a graded speaking session, its pronunciation analysis, a word pronunciation session…) is turned into
 * observations by an adapter in `weakness-sources.ts`; this module only aggregates them, so a new source needs a new
 * `WeaknessSourceKind` and an adapter, not a new signature.
 */
export const weaknessSkills = ["VOCABULARY", "GRAMMAR", "FLUENCY", "COHERENCE", "PRONUNCIATION"] as const;
export type WeaknessSkill = (typeof weaknessSkills)[number];
export type WeaknessCriterion = "lexical_resource" | "grammatical_range_accuracy" | "fluency_coherence";

export type WeaknessSourceKind = "SPEAKING_ASSESSMENT" | "SPEAKING_PRONUNCIATION" | "WORD_PRONUNCIATION";
export type WeaknessSourceRef = { kind: WeaknessSourceKind; id: string; observedAt: string };

export type WeakWordReason = "WORD_ACCURACY" | "SYLLABLE" | "MISSING_SOUND" | "EXTRA_SOUND" | "OVERALL_ACCURACY";
export type WeaknessEvidence =
  | { kind: "LEVEL_GAP"; criterion: WeaknessCriterion; level: CefrLevel; referenceLevel: CefrLevel }
  | { kind: "CORRECTION"; criterion: WeaknessCriterion; level: CefrLevel | null; original: string; corrected: string }
  | { kind: "WEAK_WORD"; word: string; vocabularyItemId: string | null; reason: WeakWordReason };

/** One source assessed one skill. `weak: false` is kept, so a good result takes its place in the window. */
export type SkillObservation = {
  source: WeaknessSourceRef;
  skill: WeaknessSkill;
  weak: boolean;
  /** The source predates per-criterion levels (2026-11-19), so only part of the rules could apply. */
  legacy: boolean;
  evidence: WeaknessEvidence[];
};

export type WeaknessRule = { window: number; minHits: number };

/**
 * A skill is weak when it is weak in at least 2 of its 5 latest observations: one short result is not enough
 * (report §3.3), and "2 of 5" catches a recurring problem without requiring two in a row.
 */
export const defaultWeaknessRules: Readonly<Record<WeaknessSkill, WeaknessRule>> = {
  VOCABULARY: { window: 5, minHits: 2 },
  GRAMMAR: { window: 5, minHits: 2 },
  FLUENCY: { window: 5, minHits: 2 },
  COHERENCE: { window: 5, minHits: 2 },
  PRONUNCIATION: { window: 5, minHits: 2 },
};

export type SourcedEvidence = { source: WeaknessSourceRef; evidence: WeaknessEvidence };

export type SkillWeakness = {
  skill: WeaknessSkill;
  weak: boolean;
  hits: number;
  /** Observations inside the window, newest first. */
  considered: WeaknessSourceRef[];
  weakSources: WeaknessSourceRef[];
  /** Evidence of the weak observations in the window, each with its source, newest first. */
  evidence: SourcedEvidence[];
};
export type WeaknessProfile = Readonly<Record<WeaknessSkill, SkillWeakness>>;

const newestFirst = (left: SkillObservation, right: SkillObservation) =>
  right.source.observedAt.localeCompare(left.source.observedAt) || right.source.id.localeCompare(left.source.id);

export function weaknessProfile(
  observations: readonly SkillObservation[],
  rules: Readonly<Record<WeaknessSkill, WeaknessRule>> = defaultWeaknessRules,
): WeaknessProfile {
  const entries = weaknessSkills.map((skill): [WeaknessSkill, SkillWeakness] => {
    const rule = rules[skill];
    const window = observations.filter((observation) => observation.skill === skill).sort(newestFirst).slice(0, rule.window);
    const weakOnes = window.filter((observation) => observation.weak);
    return [skill, {
      skill,
      weak: weakOnes.length >= rule.minHits,
      hits: weakOnes.length,
      considered: window.map((observation) => observation.source),
      weakSources: weakOnes.map((observation) => observation.source),
      evidence: weakOnes.flatMap((observation) => observation.evidence.map((evidence) => ({ source: observation.source, evidence }))),
    }];
  });
  return Object.fromEntries(entries) as Record<WeaknessSkill, SkillWeakness>;
}

export function weakSkills(profile: WeaknessProfile): ReadonlySet<WeaknessSkill> {
  return new Set(weaknessSkills.filter((skill) => profile[skill].weak));
}

/**
 * Weak skills for ranking speaking topics (`rankTopicRecommendations`). PRONUNCIATION is left out: it is about
 * particular words, not about any topic, so matching it to topics would give a made-up reason.
 */
export function topicWeaknessTags(profile: WeaknessProfile): WeaknessSkill[] {
  return [...weakSkills(profile)].filter((skill) => skill !== "PRONUNCIATION");
}

export const normalizeWord = (word: string) => word.trim().toLowerCase();

export type RecurringWeakWord = { word: string; vocabularyItemId: string | null; count: number; sources: WeaknessSourceRef[] };

/**
 * Weak words of the PRONUNCIATION window: the ones seen in the most sources first, then the most recently seen.
 * Words are merged case-insensitively; a vocabulary item id is kept when any source had one.
 */
export function recurringWeakWords(profile: WeaknessProfile, limit = 5): RecurringWeakWord[] {
  const byWord = new Map<string, RecurringWeakWord & { latest: string }>();
  for (const { source, evidence } of profile.PRONUNCIATION.evidence) {
    if (evidence.kind !== "WEAK_WORD") continue;
    const key = normalizeWord(evidence.word);
    if (!key) continue;
    const entry = byWord.get(key) ?? { word: key, vocabularyItemId: null, count: 0, sources: [], latest: "" };
    if (!entry.sources.some((seen) => seen.kind === source.kind && seen.id === source.id)) {
      entry.sources.push(source);
      entry.count = entry.sources.length;
    }
    entry.vocabularyItemId ??= evidence.vocabularyItemId;
    if (source.observedAt > entry.latest) entry.latest = source.observedAt;
    byWord.set(key, entry);
  }
  return [...byWord.values()]
    .sort((left, right) => right.count - left.count || right.latest.localeCompare(left.latest) || left.word.localeCompare(right.word))
    .slice(0, limit)
    .map(({ latest: _latest, ...word }) => word);
}
