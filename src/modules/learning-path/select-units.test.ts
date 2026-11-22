import { describe, expect, it } from "vitest";
import { catalogUnits } from "./catalog";
import type { CatalogUnit } from "./catalog/types";
import { maximumRoadmapUnits, selectRoadmapUnits } from "./select-units";

const all = () => true;
const a1 = { goalCode: "DAILY_COMMUNICATION", contentLevel: "A1" } as const;

function unit(id: string, orderIndex: number, prerequisites: string[] = [], patch: Partial<CatalogUnit> = {}): CatalogUnit {
  const base = structuredClone(catalogUnits[0]);
  return {
    ...base, id, orderIndex, ...patch,
    prerequisites: prerequisites.map((unitId) => ({ unitId, unitVersion: 1 })),
    activities: base.activities.map((activity) => ({ ...activity, id: `${id}_${activity.type}` })),
    reviewMap: {},
  };
}

describe("selectRoadmapUnits", () => {
  it("orders the A1 daily-communication branch by prerequisites (TC-02)", () => {
    const result = selectRoadmapUnits(catalogUnits, a1, all);
    expect(result.state).toBe("READY");
    expect(result.units.map((entry) => [entry.orderIndex, entry.unit.id, entry.reason])).toEqual([
      [1, "UNIT_A1_GREETINGS", "GOAL_MATCH"], [2, "UNIT_A1_INTRO", "GOAL_MATCH"], [3, "UNIT_A1_FAMILY", "GOAL_MATCH"],
      [4, "UNIT_A1_ROUTINE", "GOAL_MATCH"], [5, "UNIT_A1_FOOD", "GOAL_MATCH"], [6, "UNIT_A1_FREE_TIME", "GOAL_MATCH"],
    ]);
  });

  it("returns NO_CONTENT for a level without content instead of relabelling A1 (TC-03, LP-02)", () => {
    expect(selectRoadmapUnits(catalogUnits, { ...a1, contentLevel: "B2" }, all)).toMatchObject({ state: "NO_CONTENT", units: [] });
  });

  it("needs three unique eligible units (TC-36)", () => {
    const two = [unit("U1", 1), unit("U2", 2)];
    expect(selectRoadmapUnits(two, a1, all).state).toBe("NO_CONTENT");
    expect(selectRoadmapUnits([...two, unit("U3", 3), unit("U3", 3)], a1, all)).toMatchObject({ state: "READY" });
    expect(selectRoadmapUnits([...two, unit("U3", 3), unit("U3", 3)], a1, all).units).toHaveLength(3);
  });

  it("skips draft units and units whose speaking set is unavailable, reporting the gap (TC-18)", () => {
    const units = [unit("U1", 1), unit("U2", 2, [], { status: "DRAFT" }), unit("U3", 3), unit("U4", 4), unit("U5", 5)];
    const result = selectRoadmapUnits(units, a1, (candidate) => candidate.id !== "U3");
    expect(result.units.map((entry) => entry.unit.id)).toEqual(["U1", "U4", "U5"]);
    expect(result.gaps).toContainEqual({ unitId: "U3", problem: "speaking source unavailable" });
  });

  it("drops units with a missing prerequisite, their dependents, and cycles (TC-25)", () => {
    const units = [
      unit("U1", 1), unit("U2", 2, ["GONE"]), unit("U3", 3, ["U2"]),
      unit("C1", 4, ["C2"]), unit("C2", 5, ["C1"]), unit("U6", 6, ["U1"]), unit("U7", 7),
    ];
    const result = selectRoadmapUnits(units, a1, all);
    expect(result.units.map((entry) => entry.unit.id)).toEqual(["U1", "U6", "U7"]);
    expect(result.gaps.map((gap) => gap.unitId).sort()).toEqual(["C1", "C2", "U2", "U3"]);
  });

  it("orders by prerequisites first, then orderIndex, then unit id", () => {
    const units = [unit("B", 1, ["Z"]), unit("A", 2), unit("Z", 3), unit("Y", 2)];
    expect(selectRoadmapUnits(units, a1, all).units.map((entry) => entry.unit.id)).toEqual(["A", "Y", "Z", "B"]);
  });

  it("pulls in CORE units and same-level prerequisites of goal units", () => {
    const units = [
      unit("CORE1", 1, [], { goalCodes: ["CORE"] }),
      unit("OTHER", 2, [], { goalCodes: [] }),
      unit("G1", 3, ["OTHER"]),
      unit("G2", 4),
    ];
    const result = selectRoadmapUnits(units, a1, all);
    expect(result.units.map((entry) => [entry.unit.id, entry.reason])).toEqual([
      ["CORE1", "CORE_FOUNDATION"], ["OTHER", "CORE_FOUNDATION"], ["G1", "GOAL_MATCH"], ["G2", "GOAL_MATCH"],
    ]);
  });

  it("keeps at most the first ten steps in order", () => {
    const many = Array.from({ length: 12 }, (_, index) => unit(`U${index + 1}`, index + 1));
    expect(selectRoadmapUnits(many, a1, all).units.map((entry) => entry.unit.id)).toEqual(many.slice(0, maximumRoadmapUnits).map((entry) => entry.id));
  });
});
