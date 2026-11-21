import { levelFromXp } from "../progress/rules";
import type { RoadmapReward } from "./types";

/** XP per level, matching levelFromXp (floor(total / 250) + 1). */
const levelSize = 250;

export type CelebrationNumbers = {
  /** XP this completion granted; 0 on a replay. */
  gained: number;
  leveledUp: boolean;
  /** Level bar before and after, in percent of the current level. A level-up starts the bar from 0. */
  fromPercent: number;
  toPercent: number;
  xpToNextLevel: number;
};

const percentInLevel = (totalXp: number) => ((Math.max(0, totalXp) % levelSize) / levelSize) * 100;

/** What the celebration overlay shows for one reward. */
export function celebrationNumbers(reward: RoadmapReward): CelebrationNumbers {
  const gained = reward.activityXp + reward.stepXp;
  const leveledUp = reward.level > reward.previousLevel;
  const before = reward.totalXp - gained;
  return {
    gained,
    leveledUp,
    fromPercent: levelFromXp(before) !== levelFromXp(reward.totalXp) ? 0 : percentInLevel(before),
    toPercent: percentInLevel(reward.totalXp),
    xpToNextLevel: reward.level * levelSize - reward.totalXp,
  };
}
