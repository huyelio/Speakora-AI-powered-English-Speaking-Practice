import { msg } from "../../i18n/translate";
import type { RoadmapGoalCode } from "./catalog/types";

/** Profile goals are stored as Vietnamese labels (`profile/types.ts` learningGoals); this maps the ones with roadmap content. */
const profileGoalToCode: Readonly<Record<string, RoadmapGoalCode>> = { "Giao tiếp": "DAILY_COMMUNICATION" };

export const roadmapGoalLabels: Record<RoadmapGoalCode, string> = { DAILY_COMMUNICATION: msg("Giao tiếp hằng ngày") };

/** The first profile goal that has a roadmap, else daily communication, the only branch with content. */
export function defaultGoalCode(profileGoals: readonly string[] | undefined): RoadmapGoalCode {
  for (const goal of profileGoals ?? []) {
    const code = profileGoalToCode[goal];
    if (code) return code;
  }
  return "DAILY_COMMUNICATION";
}
