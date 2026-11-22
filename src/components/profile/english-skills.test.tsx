import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { EnglishSkill } from "../../modules/profile/english-skills";
import { EnglishSkills } from "./english-skills";

const assessed = { status: "ASSESSED" as const, source: "Luyện nói", assessedAt: "2026-11-19T03:00:00Z", sessionId: "general-1" };
const skills: EnglishSkill[] = [
  { ...assessed, key: "fluency", label: "Lưu loát", value: "B1" },
  { ...assessed, key: "vocabulary", label: "Từ vựng", value: "A2" },
  { key: "grammar", label: "Ngữ pháp", status: "NOT_ASSESSED" },
  { ...assessed, key: "pronunciation", label: "Phát âm", value: "B2" },
];

it("renders the speaking skills with their CEFR levels and a Vietnamese missing state", () => {
  const html = renderToStaticMarkup(<EnglishSkills skills={skills} timezone="Asia/Ho_Chi_Minh" />);

  for (const label of ["Kỹ năng tiếng Anh", "Lưu loát", "Từ vựng", "Ngữ pháp", "Phát âm"]) expect(html).toContain(label);
  expect(html).toContain('aria-label="Lưu loát: B1"');
  expect(html).toContain('aria-label="Ngữ pháp: Chưa có đánh giá"');
  expect(html).toContain('aria-label="Phát âm: B2"');
  expect(html.match(/data-skill-status="NOT_ASSESSED"/g)).toHaveLength(1);
  expect(html).toContain("Luyện nói · 19/11/2026");
  expect(html).toContain('href="/history/general-1"');
  expect(html).toContain('class="english-skills-radar"');
  // Neither the old reading/writing axes nor any numeric pronunciation score.
  expect(html).not.toMatch(/Not assessed|Listening|Reading|Writing|\/100/);
});

it("invites a first speaking practice when nothing has been graded", () => {
  const none = skills.map(({ key, label }) => ({ key, label, status: "NOT_ASSESSED" as const }));
  const html = renderToStaticMarkup(<EnglishSkills skills={none} />);
  expect(html.match(/data-skill-status="NOT_ASSESSED"/g)).toHaveLength(4);
  expect(html).toContain("Hoàn thành một bài luyện nói để xem trình độ từng kỹ năng.");
  expect(html).toContain('href="/speaking"');
});

it("distinguishes an unavailable read from skills that have not been assessed", () => {
  const html = renderToStaticMarkup(<EnglishSkills skills={skills} unavailable />);

  expect(html.match(/<span>Không tải được<\/span>/g)).toHaveLength(4);
  expect(html).not.toContain("Chưa có đánh giá");
  expect(html).not.toContain("B1");
  expect(html).not.toContain("/history/general-1");
});
