import { describe, expect, it } from "vitest";
import type { EnglishSkill } from "./english-skills";
import {
  normalizeEnglishSkillsForRadar,
  normalizeEnglishSkillValue,
} from "./english-skills-visualization";

const assessed = { status: "ASSESSED" as const, source: "Luyện nói", assessedAt: "2026-11-19T03:00:00Z", sessionId: "general-1" };

describe("English skills radar normalization", () => {
  it("maps CEFR levels to chart geometry without replacing their original values", () => {
    expect(normalizeEnglishSkillValue("A1")).toBeCloseTo(16.67, 2);
    expect(normalizeEnglishSkillValue("B1")).toBe(50);
    expect(normalizeEnglishSkillValue("C2")).toBe(100);
  });

  it("uses zero only as geometry for unassessed axes and labels them explicitly", () => {
    const skills: EnglishSkill[] = [
      { ...assessed, key: "fluency", label: "Lưu loát", value: "B1" },
      { key: "vocabulary", label: "Từ vựng", status: "NOT_ASSESSED" },
      { ...assessed, key: "grammar", label: "Ngữ pháp", value: "A2" },
      { ...assessed, key: "pronunciation", label: "Phát âm", value: "C2" },
    ];

    expect(normalizeEnglishSkillsForRadar(skills)).toEqual([
      { key: "fluency", label: "Lưu loát", plotValue: 50, displayValue: "B1", status: "ASSESSED", skill: skills[0] },
      { key: "vocabulary", label: "Từ vựng", plotValue: 0, displayValue: "Chưa có đánh giá", status: "NOT_ASSESSED", skill: skills[1] },
      { key: "grammar", label: "Ngữ pháp", plotValue: 200 / 6, displayValue: "A2", status: "ASSESSED", skill: skills[2] },
      { key: "pronunciation", label: "Phát âm", plotValue: 100, displayValue: "C2", status: "ASSESSED", skill: skills[3] },
    ]);
  });

  it("keeps unavailable data distinct from a real zero or an unassessed skill", () => {
    expect(normalizeEnglishSkillsForRadar([], true).map(({ plotValue, displayValue, status }) => ({ plotValue, displayValue, status }))).toEqual(
      Array(4).fill({ plotValue: 0, displayValue: "Không tải được", status: "UNAVAILABLE" }),
    );
  });
});
