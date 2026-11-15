import type { GrammarLessonSnapshot } from "../grammar/types";
import { isLibraryGrammar, type CatalogUnit } from "./catalog/types";
import type { SelectedUnit } from "./select-units";

export type LessonsBySlug = ReadonlyMap<string, GrammarLessonSnapshot>;

/** A unit can be offered only when its library grammar lesson is PUBLISHED (it is in `lessons`). */
export function grammarAvailable(unit: CatalogUnit, lessons: LessonsBySlug): boolean {
  return unit.activities.every((activity) => !isLibraryGrammar(activity) || lessons.has(activity.source.slug));
}

/**
 * The unit as a step stores it: each library grammar activity carries the lesson it was confirmed with, so the step
 * page and its audio never read the live bank (later admin edits apply to new roadmaps only).
 */
export function snapshotUnit(unit: CatalogUnit, lessons: LessonsBySlug): CatalogUnit {
  return {
    ...unit,
    activities: unit.activities.map((activity) => {
      if (!isLibraryGrammar(activity)) return activity;
      const lesson = lessons.get(activity.source.slug);
      if (!lesson) throw new Error(`Grammar lesson ${activity.source.slug} is not published.`);
      return { ...activity, preview: { lesson } };
    }),
  };
}

/** Rows for `confirm_learner_roadmap`. */
export function buildStepSnapshots(units: readonly SelectedUnit[], lessons: LessonsBySlug) {
  return units.map(({ unit, orderIndex, reason }) => ({
    unit_id: unit.id, unit_version: unit.version, order_index: orderIndex, selection_reason: reason, snapshot: snapshotUnit(unit, lessons),
  }));
}

/** Every library grammar slug the given units use. */
export function grammarSlugs(units: readonly CatalogUnit[]): string[] {
  return [...new Set(units.flatMap((unit) => unit.activities.flatMap((activity) => (isLibraryGrammar(activity) ? [activity.source.slug] : []))))];
}
