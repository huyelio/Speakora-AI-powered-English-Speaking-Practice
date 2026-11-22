import { a1DailyCommunicationUnits } from "./a1-daily-communication";
import type { CatalogUnit } from "./types";

/** Raise when any unit or activity changes. Saved on each roadmap so its origin stays traceable; "+gen" marks generated steps. */
export const catalogVersion = "2026-11-21.1+gen";

export const catalogUnits: readonly CatalogUnit[] = [...a1DailyCommunicationUnits];

/** Library grammar slugs used by catalog steps, with those steps' titles (message keys). For admin notices. */
export function grammarSlugUsage(units: readonly CatalogUnit[] = catalogUnits): Record<string, string[]> {
  const usage: Record<string, string[]> = {};
  for (const unit of units) {
    for (const activity of unit.activities) {
      if (activity.type === "GRAMMAR_TIP" && activity.source.kind === "GRAMMAR_ITEM") (usage[activity.source.slug] ??= []).push(unit.title);
    }
  }
  return usage;
}

export * from "./types";
