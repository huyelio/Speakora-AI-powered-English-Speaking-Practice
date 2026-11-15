// Shared by learning-path tests only: a published library lesson for every grammar slug the catalog uses, and the
// catalog units as a confirmed roadmap would store them.
import { contentToDb, type GrammarLessonSnapshot } from "../grammar/types";
import { catalogUnits } from "./catalog";
import type { CatalogActivity } from "./catalog/types";
import { grammarSlugs, snapshotUnit } from "./snapshot";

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
