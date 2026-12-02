import { msg } from "../../i18n/translate";

export type Crumb = { label: string; href: string | null };
export const ADMIN_SECTIONS = ["questions", "topics", "vocabulary", "grammar", "ielts-sets", "jobs", "learners", "audit"] as const;
export type AdminSection = "dashboard" | (typeof ADMIN_SECTIONS)[number];

const sectionLabels: Record<string, string> = {
  questions: msg("Câu hỏi"),
  topics: msg("Chủ đề"),
  vocabulary: msg("Từ vựng"),
  grammar: msg("Ngữ pháp"),
  "ielts-sets": msg("Bộ đề IELTS"),
  jobs: msg("Job xử lý"),
  learners: msg("Người học"),
  audit: msg("Nhật ký thao tác"),
};

/** Child segments whose label depends on the section, e.g. "new" is a question, topic or word. */
const childLabels: Record<string, Record<string, string>> = {
  questions: { new: msg("Thêm câu hỏi"), import: msg("Nhập CSV") },
  topics: { new: msg("Thêm chủ đề") },
  vocabulary: { new: msg("Thêm từ"), import: msg("Nhập JSONL") },
  grammar: { new: msg("Thêm bài ngữ pháp") },
  "ielts-sets": { new: msg("Thêm bộ đề IELTS") },
};

/** The path after /admin, so the same rules work under the local /dev-preview/admin harness. */
function adminSegments(pathname: string): string[] {
  const parts = pathname.split("/").filter(Boolean);
  const start = parts.indexOf("admin");
  return start < 0 ? [] : parts.slice(start + 1);
}

/** Labels are message keys; render them with t.dynamic. The last crumb is the current page and has no link. */
export function adminCrumbs(pathname: string): Crumb[] {
  const segments = adminSegments(pathname);
  const crumbs: Crumb[] = [{ label: msg("Quản trị"), href: "/admin" }];
  if (!segments.length) crumbs.push({ label: msg("Tổng quan"), href: null });
  segments.forEach((segment, index) => {
    const label = index === 0 ? sectionLabels[segment] : childLabels[segments[0]]?.[segment];
    crumbs.push({ label: label ?? msg("Chi tiết"), href: `/admin/${segments.slice(0, index + 1).join("/")}` });
  });
  crumbs[crumbs.length - 1].href = null;
  return crumbs;
}

export function adminSection(pathname: string): AdminSection {
  const [first] = adminSegments(pathname);
  return (ADMIN_SECTIONS as readonly string[]).includes(first) ? (first as AdminSection) : "dashboard";
}
