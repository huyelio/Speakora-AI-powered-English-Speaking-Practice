import { isLibraryGrammar, type CatalogUnit, type LegacyGrammarActivity } from "./types";

export type CatalogProblem = { unitId: string; problem: string };

const positiveInt = (value: number) => Number.isInteger(value) && value > 0;

/**
 * Publish rules of spec §6.2a that can be checked without the database: VOCAB, GRAMMAR_TIP and exactly one SPEAKING,
 * all required; ids and versions; positive minutes; a non-empty speaking set; review targets inside the unit.
 * Prerequisite closure and cycles are checked during selection, because they depend on which units remain eligible.
 */
export function validateUnit(unit: CatalogUnit): string[] {
  const problems: string[] = [];
  if (!unit.id || !positiveInt(unit.version)) problems.push("unit id or version is invalid");
  if (!unit.title.trim() || !unit.objective.trim()) problems.push("title or objective is empty");
  const required = (type: string) => unit.activities.filter((activity) => activity.type === type && activity.required).length;
  if (required("VOCAB") !== 1) problems.push("needs exactly one required VOCAB");
  if (required("GRAMMAR_TIP") !== 1) problems.push("needs exactly one required GRAMMAR_TIP");
  if (unit.activities.filter((activity) => activity.type === "SPEAKING").length !== 1 || required("SPEAKING") !== 1) {
    problems.push("needs exactly one required SPEAKING");
  }
  const ids = new Set<string>();
  for (const activity of unit.activities) {
    if (!activity.id || ids.has(activity.id)) problems.push(`activity id ${activity.id || "(empty)"} is missing or repeated`);
    ids.add(activity.id);
    if (!positiveInt(activity.version) || !positiveInt(activity.estimatedMinutes)) problems.push(`${activity.id} needs a positive version and duration`);
    if (activity.type === "VOCAB" && activity.preview.words.length === 0) problems.push(`${activity.id} has no words`);
    if (activity.type === "GRAMMAR_TIP") {
      const empty = isLibraryGrammar(activity) ? !activity.source.slug.trim() : (activity as LegacyGrammarActivity).preview.patterns.length === 0;
      if (empty) problems.push(`${activity.id} has no grammar lesson`);
    }
    if (activity.type === "SPEAKING") {
      const codes = activity.source.questionCodes;
      if (!activity.source.topicSlug || codes.length < 1 || codes.length > 20 || new Set(codes).size !== codes.length) {
        problems.push(`${activity.id} needs a topic and 1-20 distinct question codes`);
      }
    }
  }
  for (const [tag, target] of Object.entries(unit.reviewMap)) {
    if (!ids.has(target)) problems.push(`review ${tag} points outside the unit`);
  }
  return problems;
}

/** Whole-catalog check, used by tests and `npm run learning-path:check`. Activity ids are global, because progress is keyed by them. */
export function validateCatalog(units: readonly CatalogUnit[]): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const unitIds = new Set<string>();
  const activityOwner = new Map<string, string>();
  for (const unit of units) {
    if (unitIds.has(unit.id)) problems.push({ unitId: unit.id, problem: "unit id is repeated" });
    unitIds.add(unit.id);
    for (const problem of validateUnit(unit)) problems.push({ unitId: unit.id, problem });
    for (const activity of unit.activities) {
      const owner = activityOwner.get(activity.id);
      if (owner && owner !== unit.id) problems.push({ unitId: unit.id, problem: `activity id ${activity.id} is used by ${owner}` });
      activityOwner.set(activity.id, unit.id);
    }
  }
  for (const unit of units) {
    for (const prerequisite of unit.prerequisites) {
      const target = units.find((candidate) => candidate.id === prerequisite.unitId);
      if (!target || target.version !== prerequisite.unitVersion) {
        problems.push({ unitId: unit.id, problem: `prerequisite ${prerequisite.unitId} v${prerequisite.unitVersion} is not in the catalog` });
      }
    }
  }
  return problems;
}
