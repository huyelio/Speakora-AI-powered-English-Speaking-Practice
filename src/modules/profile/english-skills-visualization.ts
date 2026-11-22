import { msg } from "../../i18n/translate";
import type { EnglishSkill, EnglishSkillKey } from "./english-skills";

/** The speaking skills, clockwise from the top of the radar. Labels are translation keys. */
export const englishSkillAxes: ReadonlyArray<{
  key: EnglishSkillKey;
  label: string;
}> = [
  { key: "fluency", label: msg("Lưu loát") },
  { key: "vocabulary", label: msg("Từ vựng") },
  { key: "grammar", label: msg("Ngữ pháp") },
  { key: "pronunciation", label: msg("Phát âm") },
];

export type EnglishSkillRadarDatum = {
  key: EnglishSkillKey;
  label: string;
  plotValue: number;
  /** The value as shown, or a translation key for the missing states. */
  displayValue: string;
  status: "ASSESSED" | "NOT_ASSESSED" | "UNAVAILABLE";
  skill: EnglishSkill;
};

const cefrVisualizationValues: Record<string, number> = {
  A1: 100 / 6,
  A2: 200 / 6,
  B1: 300 / 6,
  B2: 400 / 6,
  C1: 500 / 6,
  C2: 100,
};

export function normalizeEnglishSkillValue(value: string): number {
  return cefrVisualizationValues[value] ?? 0;
}

export function normalizeEnglishSkillsForRadar(
  skills: EnglishSkill[],
  unavailable = false,
): EnglishSkillRadarDatum[] {
  const byKey = new Map(skills.map((skill) => [skill.key, skill]));

  return englishSkillAxes.map(({ key, label }) => {
    const skill = byKey.get(key) ?? { key, label, status: "NOT_ASSESSED" as const };
    if (unavailable) {
      return { key, label, plotValue: 0, displayValue: msg("Không tải được"), status: "UNAVAILABLE", skill };
    }
    if (skill.status === "NOT_ASSESSED") {
      return { key, label, plotValue: 0, displayValue: msg("Chưa có đánh giá"), status: "NOT_ASSESSED", skill };
    }
    return {
      key,
      label,
      plotValue: normalizeEnglishSkillValue(skill.value),
      displayValue: skill.value,
      status: "ASSESSED",
      skill,
    };
  });
}
