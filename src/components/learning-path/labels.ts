import { msg } from "../../i18n/translate";
import type { ActivityType, ReviewSkillTag } from "../../modules/learning-path/catalog/types";
import type { ActivityStatus, AssessmentStatus, StepStatus } from "../../modules/learning-path/step-status";

export const activityTypeLabels: Record<ActivityType, string> = {
  VOCAB: msg("Từ vựng"),
  GRAMMAR_TIP: msg("Ngữ pháp"),
  PRONUNCIATION: msg("Phát âm"),
  SPEAKING: msg("Luyện nói"),
  ROLEPLAY: msg("Hội thoại AI"),
};

/** What the learner does, used as the task name in checklists and buttons. */
export const activityTaskLabels: Record<ActivityType, string> = {
  VOCAB: msg("Học từ vựng"),
  GRAMMAR_TIP: msg("Học bài ngữ pháp"),
  PRONUNCIATION: msg("Luyện phát âm"),
  SPEAKING: msg("Luyện nói"),
  ROLEPLAY: msg("Hội thoại AI"),
};

/** "Hoàn thành bước học" only: a finished step is never a level or mastery claim. */
export const stepStatusLabels: Record<StepStatus, string> = {
  NOT_STARTED: msg("Chưa bắt đầu"),
  IN_PROGRESS: msg("Đang học"),
  COMPLETED: msg("Hoàn thành bước học"),
};

export const activityStatusLabels: Record<ActivityStatus, string> = {
  NOT_STARTED: msg("Chưa làm"),
  IN_PROGRESS: msg("Đang làm"),
  DONE: msg("Đã xong"),
};

export const assessmentStatusLabels: Record<Exclude<AssessmentStatus, null>, string> = {
  WAITING_ASSESSMENT: msg("Đã nộp, đang đánh giá"),
  ASSESSMENT_AVAILABLE: msg("Đã có phản hồi"),
  ASSESSMENT_FAILED: msg("Chấm bài gặp lỗi"),
};

export const stepHref = (stepId: string, activityId?: string) => `/learning-path/steps/${stepId}${activityId ? `#${activityId}` : ""}`;

/** What the latest speaking feedback said to work on, for the review box. */
export const reviewTagLabels: Record<ReviewSkillTag, string> = {
  VOCABULARY: msg("từ vựng"),
  GRAMMAR: msg("ngữ pháp"),
  FLUENCY: msg("độ trôi chảy"),
  COHERENCE: msg("cách sắp xếp ý"),
  PRONUNCIATION: msg("phát âm"),
};
