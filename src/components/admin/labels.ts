import { msg } from "../../i18n/translate";

export type Tone = "success" | "warning" | "danger" | "info" | "muted";

/** Admin display labels, rendered with t.dynamic. */
export const statusLabels: Record<string, string> = {
  ACTIVE: msg("Đang dùng"),
  PUBLISHED: msg("Đã xuất bản"),
  DRAFT: msg("Nháp"),
  REVIEW: msg("Chờ duyệt"),
  ARCHIVED: msg("Đã ẩn"),
};

export const statusTones: Record<string, Tone> = {
  ACTIVE: "success",
  PUBLISHED: "success",
  DRAFT: "muted",
  REVIEW: "warning",
  ARCHIVED: "danger",
};

export const difficultyLabels: Record<string, string> = {
  BEGINNER: msg("Cơ bản"),
  INTERMEDIATE: msg("Trung cấp"),
  ADVANCED: msg("Nâng cao"),
};

export const itemTypeLabels: Record<string, string> = {
  BULLET: msg("Gạch đầu dòng"),
  PROMPT_POINT: msg("Ý gợi ý"),
  ROLE_GOAL: msg("Mục tiêu vai"),
};

export const importKindLabels: Record<string, string> = {
  new: msg("Mới"),
  changed: msg("Có thay đổi"),
  unchanged: msg("Không đổi"),
  error: msg("Lỗi"),
};

export const importKindTones: Record<string, Tone> = {
  new: "success",
  changed: "info",
  unchanged: "muted",
  error: "danger",
};

export const jobTypeLabels: Record<string, string> = {
  STT: msg("Chuyển giọng nói"),
  ASSESSMENT: msg("Chấm điểm"),
};
