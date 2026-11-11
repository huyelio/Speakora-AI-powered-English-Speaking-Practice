import { a1DailyCommunicationUnits } from "./a1-daily-communication";
import type { CatalogUnit } from "./types";

/** Raise when any unit or activity changes. Saved on each roadmap so its origin stays traceable. */
export const catalogVersion = "2026-11-05.1";

export const catalogUnits: readonly CatalogUnit[] = [...a1DailyCommunicationUnits];

export * from "./types";
