import { msg } from "../../i18n/translate";
import type { RoadmapGoalCode } from "./catalog/types";

/**
 * The GENERAL topics each roadmap goal draws generated steps from, most useful first. Topics without enough
 * questions, words or a grammar lesson at the chosen level are skipped when the roadmap is built.
 */
export const goalTopics: Record<RoadmapGoalCode, readonly string[]> = {
  DAILY_COMMUNICATION: ["social-situations", "daily-routine", "family-and-friends", "food-and-cooking", "hobbies", "home-and-neighborhood", "shopping", "transportation"],
  SOCIAL: ["social-situations", "hobbies", "family-and-friends", "movies-and-music", "food-and-cooking", "travel", "community"],
  TRAVEL: ["travel", "transportation", "food-and-cooking", "shopping", "social-situations", "health-and-fitness", "home-and-neighborhood"],
  WORK: ["work", "technology", "future-plans", "social-situations", "daily-routine", "transportation", "study"],
  INTERVIEW: ["work", "study", "future-plans", "technology", "hobbies", "family-and-friends", "social-situations"],
  STUDY: ["study", "technology", "future-plans", "daily-routine", "movies-and-music", "health-and-fitness", "community"],
  STUDY_ABROAD: ["study", "travel", "home-and-neighborhood", "community", "transportation", "shopping", "health-and-fitness"],
  PRESENTATION: ["technology", "community", "future-plans", "work", "study", "movies-and-music", "health-and-fitness"],
  SELF_DEVELOPMENT: ["health-and-fitness", "hobbies", "future-plans", "study", "daily-routine", "movies-and-music", "community"],
};

/** Vietnamese step titles for generated steps (message keys); a topic missing here falls back to its bank name. */
export const topicTitles: Readonly<Record<string, string>> = {
  "social-situations": msg("Tình huống xã giao"),
  "daily-routine": msg("Thói quen hằng ngày"),
  "family-and-friends": msg("Gia đình và bạn bè"),
  "food-and-cooking": msg("Đồ ăn và nấu nướng"),
  hobbies: msg("Sở thích"),
  "home-and-neighborhood": msg("Nhà cửa và hàng xóm"),
  shopping: msg("Mua sắm"),
  transportation: msg("Phương tiện đi lại"),
  travel: msg("Du lịch"),
  community: msg("Cộng đồng"),
  "future-plans": msg("Kế hoạch tương lai"),
  "health-and-fitness": msg("Sức khỏe và thể thao"),
  "movies-and-music": msg("Phim ảnh và âm nhạc"),
  study: msg("Học tập"),
  technology: msg("Công nghệ"),
  work: msg("Công việc"),
};
