import { msg } from "../../i18n/translate";
import type { RoadmapGoalCode } from "./catalog/types";

/** Profile goals are stored as Vietnamese labels (`profile/types.ts` learningGoals); IELTS and TOEIC have no roadmap. */
const profileGoalToCode: Readonly<Record<string, RoadmapGoalCode>> = {
  "Giao tiếp": "DAILY_COMMUNICATION",
  "Công việc": "WORK",
  "Du lịch": "TRAVEL",
  "Phỏng vấn": "INTERVIEW",
  "Học tập": "STUDY",
  "Du học và định cư": "STUDY_ABROAD",
  "Thuyết trình, nói trước đám đông": "PRESENTATION",
  "Kết bạn và giao lưu quốc tế": "SOCIAL",
  "Phát triển bản thân": "SELF_DEVELOPMENT",
};

export const roadmapGoalLabels: Record<RoadmapGoalCode, string> = {
  DAILY_COMMUNICATION: msg("Giao tiếp hằng ngày"),
  SOCIAL: msg("Kết bạn và giao lưu quốc tế"),
  TRAVEL: msg("Du lịch"),
  WORK: msg("Công việc"),
  INTERVIEW: msg("Phỏng vấn"),
  STUDY: msg("Học tập"),
  STUDY_ABROAD: msg("Du học và định cư"),
  PRESENTATION: msg("Thuyết trình, nói trước đám đông"),
  SELF_DEVELOPMENT: msg("Phát triển bản thân"),
};

/** The first profile goal that has a roadmap, else daily communication. */
export function defaultGoalCode(profileGoals: readonly string[] | undefined): RoadmapGoalCode {
  for (const goal of profileGoals ?? []) {
    const code = profileGoalToCode[goal];
    if (code) return code;
  }
  return "DAILY_COMMUNICATION";
}
