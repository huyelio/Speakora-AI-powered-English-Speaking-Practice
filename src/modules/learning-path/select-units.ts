import { cefrLevels, type CefrLevel } from "../profile/types";
import { roadmapGoalCodes, type CatalogUnit, type RoadmapGoalCode } from "./catalog/types";
import { validateUnit } from "./catalog/validate";

export type SelectionReason = "GOAL_MATCH" | "CORE_FOUNDATION";
export type SelectedUnit = { unit: CatalogUnit; orderIndex: number; reason: SelectionReason };
export type ContentGap = { unitId: string; problem: string };
export type SelectionResult =
  | { state: "READY"; units: SelectedUnit[]; gaps: ContentGap[] }
  | { state: "NO_CONTENT"; units: []; gaps: ContentGap[] };

/** Minimum unique eligible units for a meaningful roadmap (LP-07). */
export const minimumRoadmapUnits = 3;

/**
 * Rule-based selection (spec §6.2): published units whose speaking set is available, at exactly the chosen level,
 * for the goal or CORE, plus their same-level prerequisites; units with a missing prerequisite or in a cycle are
 * dropped and reported. Order is topological, ties broken by `orderIndex` then `unitId`, so the result is stable.
 * `speakingAvailable` says whether a unit's speaking question set resolves in the bank (LP-01), `grammarAvailable`
 * whether its library grammar lesson is PUBLISHED.
 */
export function selectRoadmapUnits(
  catalog: readonly CatalogUnit[],
  input: { goalCode: RoadmapGoalCode; contentLevel: CefrLevel },
  speakingAvailable: (unit: CatalogUnit) => boolean,
  grammarAvailable: (unit: CatalogUnit) => boolean = () => true,
): SelectionResult {
  const gaps: ContentGap[] = [];
  const eligible = new Map<string, CatalogUnit>();
  for (const unit of catalog) {
    if (unit.status !== "PUBLISHED" || unit.contentLevel !== input.contentLevel || eligible.has(unit.id)) continue;
    const problems = validateUnit(unit);
    if (problems.length) gaps.push(...problems.map((problem) => ({ unitId: unit.id, problem })));
    else if (!speakingAvailable(unit)) gaps.push({ unitId: unit.id, problem: "speaking source unavailable" });
    else if (!grammarAvailable(unit)) gaps.push({ unitId: unit.id, problem: "grammar source unavailable" });
    else eligible.set(unit.id, unit);
  }

  const matches = (unit: CatalogUnit) => unit.goalCodes.includes(input.goalCode) || unit.goalCodes.includes("CORE");
  const chosen = new Map<string, CatalogUnit>();
  const pending = [...eligible.values()].filter(matches);
  while (pending.length) {
    const unit = pending.pop()!;
    if (chosen.has(unit.id)) continue;
    chosen.set(unit.id, unit);
    for (const prerequisite of unit.prerequisites) {
      const target = eligible.get(prerequisite.unitId);
      if (target && target.version === prerequisite.unitVersion) pending.push(target);
    }
  }

  // Drop units whose prerequisite is not eligible, repeating until stable, so dependents of dropped units go too.
  let changed = true;
  while (changed) {
    changed = false;
    for (const unit of chosen.values()) {
      const missing = unit.prerequisites.find((prerequisite) => chosen.get(prerequisite.unitId)?.version !== prerequisite.unitVersion);
      if (missing) {
        chosen.delete(unit.id);
        gaps.push({ unitId: unit.id, problem: `prerequisite ${missing.unitId} v${missing.unitVersion} unavailable` });
        changed = true;
      }
    }
  }

  const ordered = topologicalOrder([...chosen.values()]);
  for (const unit of chosen.values()) {
    if (!ordered.includes(unit)) gaps.push({ unitId: unit.id, problem: "prerequisite cycle" });
  }
  if (ordered.length < minimumRoadmapUnits) return { state: "NO_CONTENT", units: [], gaps };
  return {
    state: "READY",
    gaps,
    units: ordered.map((unit, index) => ({ unit, orderIndex: index + 1, reason: unit.goalCodes.includes(input.goalCode) ? "GOAL_MATCH" : "CORE_FOUNDATION" })),
  };
}

const byOrder = (left: CatalogUnit, right: CatalogUnit) => left.orderIndex - right.orderIndex || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0);

/** Kahn's algorithm; units left in a cycle are omitted. */
function topologicalOrder(units: CatalogUnit[]): CatalogUnit[] {
  const ids = new Set(units.map((unit) => unit.id));
  const remaining = new Map(units.map((unit) => [unit.id, unit.prerequisites.filter((prerequisite) => ids.has(prerequisite.unitId)).length]));
  const ready = units.filter((unit) => remaining.get(unit.id) === 0).sort(byOrder);
  const ordered: CatalogUnit[] = [];
  while (ready.length) {
    const unit = ready.shift()!;
    ordered.push(unit);
    for (const dependent of units) {
      if (!dependent.prerequisites.some((prerequisite) => prerequisite.unitId === unit.id)) continue;
      const count = remaining.get(dependent.id)! - 1;
      remaining.set(dependent.id, count);
      if (count === 0) {
        ready.push(dependent);
        ready.sort(byOrder);
      }
    }
  }
  return ordered;
}

/** Goal and level pairs that would give a roadmap, offered when the chosen pair has no content. */
export function availableChoices(
  catalog: readonly CatalogUnit[],
  speakingAvailable: (unit: CatalogUnit) => boolean,
  grammarAvailable: (unit: CatalogUnit) => boolean = () => true,
) {
  return roadmapGoalCodes.flatMap((goalCode) => cefrLevels
    .filter((contentLevel) => selectRoadmapUnits(catalog, { goalCode, contentLevel }, speakingAvailable, grammarAvailable).state === "READY")
    .map((contentLevel) => ({ goalCode, contentLevel })));
}
