import "server-only";

import { getSupabaseAdminClient } from "../../lib/supabase/server";
import { msg } from "../../i18n/translate";
import { getAssessment } from "../practice/repository";
import type { QuickCheckCefr } from "../assessment/quick-check-schema";
import type { PracticeResult } from "../practice/types";
import { englishSkillAxes } from "./english-skills-visualization";

/**
 * The speaking skills levelled on CEFR: three criteria from the AI assessment, plus pronunciation, estimated from
 * Azure's accuracy in General sessions. Learners see only the level, never Azure's numeric scores.
 */
export type EnglishSkillKey = "fluency" | "vocabulary" | "grammar" | "pronunciation";

export type EnglishSkill =
  | {
      key: EnglishSkillKey;
      label: string;
      status: "NOT_ASSESSED";
    }
  | {
      key: EnglishSkillKey;
      label: string;
      status: "ASSESSED";
      value: QuickCheckCefr;
      source: string;
      assessedAt: string;
      sessionId: string;
    };

type AssessedSkill = Extract<EnglishSkill, { status: "ASSESSED" }>;

type AssessmentSessionRow = {
  id: string;
  mode: "GENERAL" | "IELTS";
  completed_at: string;
};

/** How many recent speaking sessions are searched for a value of each skill. */
const RECENT_SESSIONS = 5;

export function unassessedEnglishSkills(): EnglishSkill[] {
  return englishSkillAxes.map(({ key, label }) => ({ key, label, status: "NOT_ASSESSED" }));
}

/** What one graded speaking session says about each skill: the AI's per-criterion CEFR and the pronunciation level. */
function skillsFrom(session: AssessmentSessionRow, result: PracticeResult): AssessedSkill[] {
  const base = {
    status: "ASSESSED" as const,
    source: result.mode === "IELTS" ? msg("Luyện thi IELTS") : msg("Luyện nói"),
    assessedAt: session.completed_at,
    sessionId: session.id,
  };
  const label = (key: EnglishSkillKey) => englishSkillAxes.find((axis) => axis.key === key)!.label;
  const skills: AssessedSkill[] = [];
  const levels = [
    ["fluency", result.criteria?.fluencyCoherence.level],
    ["vocabulary", result.criteria?.lexicalResource.level],
    ["grammar", result.criteria?.grammaticalRangeAccuracy.level],
    ["pronunciation", result.mode === "GENERAL" ? result.pronunciation?.level : undefined],
  ] as const;
  for (const [key, level] of levels) {
    if (level) skills.push({ ...base, key, label: label(key), value: level });
  }
  return skills;
}

/**
 * Each skill from the most recent graded speaking session (General or IELTS, not Quick Check) that measured it.
 * Sessions graded before per-criterion levels existed (2026-11-19) give none.
 */
export async function getEnglishSkills(userId: string): Promise<EnglishSkill[]> {
  const { data, error } = await getSupabaseAdminClient()
    .from("practice_sessions")
    .select("id,mode,completed_at")
    .eq("user_id", userId)
    .eq("status", "COMPLETED")
    .in("mode", ["GENERAL", "IELTS"])
    .or("session_kind.is.null,session_kind.neq.QUICK_CHECK")
    .order("completed_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(RECENT_SESSIONS);
  if (error) throw new Error("Unable to load English skills.");

  const sessions = (data ?? []) as AssessmentSessionRow[];
  let results: (PracticeResult | null)[];
  try {
    results = await Promise.all(sessions.map((session) => getAssessment(session.id, session.mode)));
  } catch {
    throw new Error("Unable to load English skills.");
  }

  // Newest first, so the first value found for a skill is its latest.
  const latest = new Map<EnglishSkillKey, AssessedSkill>();
  sessions.forEach((session, index) => {
    const result = results[index];
    if (!result) return;
    for (const skill of skillsFrom(session, result)) if (!latest.has(skill.key)) latest.set(skill.key, skill);
  });
  return unassessedEnglishSkills().map((skill) => latest.get(skill.key) ?? skill);
}
