// Shared by learning-path tests only: a published library lesson for every grammar slug the catalog uses, and the
// catalog units as a confirmed roadmap would store them.
import { contentToDb, type GrammarLessonSnapshot } from "../grammar/types";
import { catalogUnits } from "./catalog";
import type { CatalogActivity } from "./catalog/types";
import { grammarSlugs, snapshotUnit } from "./snapshot";
import type { ReviewWeakness } from "./review";
import { weaknessProfile, type SkillObservation, type WeaknessProfile, type WeaknessSkill } from "../recommendations/weakness";

function lesson(slug: string, index: number): GrammarLessonSnapshot {
  const n = String(index + 1).padStart(2, "0");
  return {
    itemId: `9a000000-0000-4000-8000-0000000000${n}`, slug, version: 1, title: `Lesson ${slug}`, cefrLevel: "A1",
    explanation: "Dùng khi chào hỏi.",
    patterns: [{ id: `9b000000-0000-4000-8000-0000000000${n}`, form: null, pattern: "Hello, I'm ___.", meaningVi: "Chào, mình là ___.",
      examples: [{ id: `9c000000-0000-4000-8000-0000000000${n}`, en: "Hello, I'm Nam.", vi: "Chào, mình là Nam." }] }],
    commonMistakes: [],
    quiz: [],
    speakingPrompt: null,
  };
}

export const fixtureLessons: ReadonlyMap<string, GrammarLessonSnapshot> = new Map(grammarSlugs(catalogUnits).map((slug, index) => [slug, lesson(slug, index)]));

/** `grammar_items` rows for the fake database. */
export const fixtureLessonRows = [...fixtureLessons.values()].map((entry) => ({
  id: entry.itemId, slug: entry.slug, title: entry.title, explanation: entry.explanation, cefr_level: entry.cefrLevel,
  tags: [], status: "PUBLISHED", version: entry.version, ...contentToDb(entry),
}));

export const snapshotUnits = catalogUnits.map((unit) => snapshotUnit(unit, fixtureLessons));

/** The catalog version of an activity, so completions match what a new roadmap asks for. */
export function catalogVersionOf(activityId: string): number {
  return (catalogUnits.flatMap((unit) => unit.activities) as CatalogActivity[]).find((activity) => activity.id === activityId)?.version ?? 1;
}

/**
 * A weakness profile for review tests: `bySession` lists the weak skills each graded session shows (PRONUNCIATION
 * with its weak words), and `recurring` the skills the profile reports as weak (every listed skill by default).
 */
export function reviewWeakness(
  bySession: Record<string, readonly (WeaknessSkill | { skill: "PRONUNCIATION"; words: readonly string[] })[]>,
  recurring?: readonly WeaknessSkill[],
): ReviewWeakness {
  const observations = Object.entries(bySession).flatMap(([sessionId, skills], index) => skills.map((entry): SkillObservation => {
    const skill = typeof entry === "string" ? entry : entry.skill;
    const words = typeof entry === "string" ? [] : entry.words;
    return {
      source: { kind: skill === "PRONUNCIATION" ? "SPEAKING_PRONUNCIATION" : "SPEAKING_ASSESSMENT", id: sessionId, observedAt: `2026-11-${String(20 - index).padStart(2, "0")}T00:00:00.000Z` },
      skill, weak: true, legacy: false,
      evidence: words.length
        ? words.map((word) => ({ kind: "WEAK_WORD" as const, word, vocabularyItemId: null, reason: "WORD_ACCURACY" as const }))
        : [{ kind: "LEVEL_GAP" as const, criterion: "grammatical_range_accuracy" as const, level: "A1" as const, referenceLevel: "A2" as const }],
    };
  }));
  const weak = new Set<WeaknessSkill>(recurring ?? observations.map((observation) => observation.skill));
  const computed = weaknessProfile(observations);
  const profile = Object.fromEntries(Object.entries(computed).map(([skill, entry]) => [skill, { ...entry, weak: weak.has(skill as WeaknessSkill) }])) as unknown as WeaknessProfile;
  const bySource = new Map<string, SkillObservation[]>();
  for (const observation of observations) bySource.set(observation.source.id, [...(bySource.get(observation.source.id) ?? []), observation]);
  return { profile, bySource };
}
