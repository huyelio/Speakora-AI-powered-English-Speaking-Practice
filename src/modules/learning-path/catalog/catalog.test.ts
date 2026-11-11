import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { findConversationScenario } from "../../conversation/scenario";
import { catalogUnits } from ".";
import { a1DailyCommunicationUnits } from "./a1-daily-communication";
import type { CatalogUnit, SpeakingActivity } from "./types";
import { validateCatalog, validateUnit } from "./validate";

const bank = readFileSync(resolve(process.cwd(), "raw_data/General English Topics.csv"), "utf8")
  .split(/\r?\n/).slice(1).filter(Boolean)
  // Prompts may hold commas, so only the leading columns are split; status is matched by value.
  .map((line) => {
    const [code, mode, , topic] = line.split(",");
    return { code, mode, topic, status: /,(ACTIVE|DRAFT|ARCHIVED),/.exec(line)?.[1] };
  });

const speaking = (unit: CatalogUnit) => unit.activities.find((activity): activity is SpeakingActivity => activity.type === "SPEAKING")!;
const clone = (unit: CatalogUnit): CatalogUnit => structuredClone(unit);

describe("learning-path catalog", () => {
  it("passes every publish rule", () => {
    expect(validateCatalog(catalogUnits)).toEqual([]);
  });

  it("ships six A1 daily-communication units with three-question speaking sets", () => {
    expect(a1DailyCommunicationUnits.map((unit) => unit.id)).toEqual([
      "UNIT_A1_GREETINGS", "UNIT_A1_INTRO", "UNIT_A1_FAMILY", "UNIT_A1_ROUTINE", "UNIT_A1_FOOD", "UNIT_A1_FREE_TIME",
    ]);
    for (const unit of a1DailyCommunicationUnits) {
      expect(unit.contentLevel).toBe("A1");
      expect(speaking(unit).source.questionCodes).toHaveLength(3);
    }
  });

  it("names only ACTIVE General bank questions from the activity's own topic", () => {
    for (const unit of catalogUnits) {
      const { topicSlug, questionCodes } = speaking(unit).source;
      for (const code of questionCodes) {
        expect(bank.find((row) => row.code === code), code).toMatchObject({ mode: "GENERAL", topic: topicSlug, status: "ACTIVE" });
      }
    }
  });

  it("links only role-play scenarios that exist", () => {
    for (const activity of catalogUnits.flatMap((unit) => unit.activities)) {
      if (activity.type === "ROLEPLAY") expect(findConversationScenario(activity.source.scenarioKey), activity.id).toBeTruthy();
    }
  });

  it("rejects a unit missing a required activity or with two speaking activities", () => {
    const noGrammar = clone(catalogUnits[0]);
    noGrammar.activities = noGrammar.activities.filter((activity) => activity.type !== "GRAMMAR_TIP");
    expect(validateUnit(noGrammar)).toContain("needs exactly one required GRAMMAR_TIP");

    const twoSpeaking = clone(catalogUnits[0]);
    twoSpeaking.activities.push({ ...speaking(twoSpeaking), id: "EXTRA_SPEAKING" });
    expect(validateUnit(twoSpeaking)).toContain("needs exactly one required SPEAKING");
  });

  it("rejects bad durations, empty speaking sets and review targets outside the unit", () => {
    const unit = clone(catalogUnits[0]);
    unit.activities[0].estimatedMinutes = 0;
    speaking(unit).source.questionCodes = [];
    unit.reviewMap.GRAMMAR = "ELSEWHERE";
    expect(validateUnit(unit)).toEqual(expect.arrayContaining([
      expect.stringContaining("positive version and duration"),
      expect.stringContaining("distinct question codes"),
      "review GRAMMAR points outside the unit",
    ]));
  });

  it("rejects activity ids shared between units and prerequisites missing from the catalog", () => {
    const first = clone(catalogUnits[0]);
    const second = clone(catalogUnits[1]);
    second.activities[0].id = first.activities[0].id;
    second.reviewMap = {};
    second.prerequisites = [{ unitId: "UNIT_GONE", unitVersion: 1 }];
    const problems = validateCatalog([first, second]).map((entry) => entry.problem);
    expect(problems).toContain(`activity id ${first.activities[0].id} is used by ${first.id}`);
    expect(problems).toContain("prerequisite UNIT_GONE v1 is not in the catalog");
  });
});
