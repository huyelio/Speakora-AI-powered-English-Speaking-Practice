import { describe, expect, it } from "vitest";
import { celebrationNumbers } from "./rewards";
import type { RoadmapReward } from "./types";

const reward = (overrides: Partial<RoadmapReward>): RoadmapReward => ({
  stepId: "s1", activityId: "A1_GREETINGS_VOCAB", activityXp: 10, stepXp: 0, stepCompleted: false,
  totalXp: 135, level: 1, previousLevel: 1, ...overrides,
});

describe("celebration numbers", () => {
  it("fills the level bar by the XP just gained", () => {
    expect(celebrationNumbers(reward({}))).toEqual({ gained: 10, leveledUp: false, fromPercent: 50, toPercent: 54, xpToNextLevel: 115 });
  });

  it("adds the step bonus and restarts the bar on a level-up", () => {
    expect(celebrationNumbers(reward({ stepXp: 30, stepCompleted: true, totalXp: 270, level: 2, previousLevel: 1 })))
      .toEqual({ gained: 40, leveledUp: true, fromPercent: 0, toPercent: 8, xpToNextLevel: 230 });
  });

  it("shows no gain on a replay", () => {
    expect(celebrationNumbers(reward({ activityXp: 0, totalXp: 260, level: 2, previousLevel: 2 })))
      .toMatchObject({ gained: 0, leveledUp: false, fromPercent: 4, toPercent: 4 });
  });
});
