import "server-only";
import { createHash } from "node:crypto";
import { getSupabaseAdminClient } from "../../lib/supabase/server";
import { catalogUnits, catalogVersion } from "./catalog";
import { isLibraryGrammar, type CatalogUnit } from "./catalog/types";
import { loadPublishedLessons, recordLearned } from "../grammar/repository";
import { findSentence } from "../grammar/types";
import { buildStepSnapshots, grammarAvailable, grammarSlugs, type LessonsBySlug } from "./snapshot";
import { fromRpcError, RoadmapError } from "./errors";
import { buildOverview, mapSteps } from "./overview";
import { availableChoices, selectRoadmapUnits } from "./select-units";
import type { Completion, LaunchState } from "./step-status";
import { vocabPracticePassed, type VocabAnswers } from "./vocab-practice";
import type { LearningPathOverview, RoadmapPreview, RoadmapReward, RoadmapSettings, RoadmapSummary, StepDto, StoredStep } from "./types";
import { levelFromXp } from "../progress/rules";

const db = () => getSupabaseAdminClient();
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

type RoadmapRow = {
  id: string; goal_code: RoadmapSettings["goalCode"]; content_level: RoadmapSettings["contentLevel"];
  minutes_per_day: number; revision: number; created_at: string;
};
type LaunchRow = {
  launch_id: string; step_id: string; activity_id: string; activity_version: number; session_id: string;
  session_status: LaunchState["sessionStatus"]; has_assessment: boolean; recommendation_tags: unknown; created_at: string;
};

/** Which catalog units have every speaking question ACTIVE, in a GENERAL topic with the expected slug (LP-01). */
export async function loadSpeakingAvailability(units: readonly CatalogUnit[] = catalogUnits): Promise<(unit: CatalogUnit) => boolean> {
  const codes = [...new Set(units.flatMap((unit) => unit.activities.flatMap((activity) => activity.type === "SPEAKING" ? activity.source.questionCodes : [])))];
  const { data, error } = await db()
    .from("questions")
    .select("code,topics!inner(slug,is_active),practice_modes!inner(code)")
    .in("code", codes)
    .eq("status", "ACTIVE")
    .eq("topics.is_active", true)
    .eq("practice_modes.code", "GENERAL");
  if (error) throw new Error("Unable to load roadmap speaking questions.");
  const available = new Set((data ?? []).flatMap((row: { code: string; topics: { slug: string } | { slug: string }[] }) =>
    (Array.isArray(row.topics) ? row.topics : [row.topics]).map((topic) => `${topic.slug}|${row.code}`)));
  return (unit) => unit.activities.every((activity) => activity.type !== "SPEAKING"
    || activity.source.questionCodes.every((code) => available.has(`${activity.source.topicSlug}|${code}`)));
}

/**
 * Whether a unit's sources resolve: every speaking question (LP-01) and its grammar lesson PUBLISHED in the library.
 * Returns the lessons too, so confirm snapshots exactly the lessons this check saw.
 */
export async function loadSourceAvailability(units: readonly CatalogUnit[] = catalogUnits) {
  const [speaking, lessons] = await Promise.all([loadSpeakingAvailability(units), loadPublishedLessons(grammarSlugs(units))]);
  return { speaking, grammar: (unit: CatalogUnit) => grammarAvailable(unit, lessons), lessons: lessons as LessonsBySlug };
}

/** Pure read: computes the roadmap the settings would give, writing nothing (preview has no token or draft row). */
export async function previewRoadmap(settings: RoadmapSettings): Promise<RoadmapPreview> {
  const { speaking, grammar } = await loadSourceAvailability();
  const result = selectRoadmapUnits(catalogUnits, settings, speaking, grammar);
  if (result.gaps.length) console.warn("Learning path content gaps", result.gaps);
  return {
    pageState: result.state,
    gaps: result.gaps,
    availableChoices: result.state === "READY" ? [] : availableChoices(catalogUnits, speaking, grammar),
    steps: result.units.map(({ unit, orderIndex, reason }) => ({
      unitId: unit.id, orderIndex, reason, title: unit.title, objective: unit.objective,
      activityTypes: unit.activities.map((activity) => activity.type),
      estimatedMinutes: unit.activities.filter((activity) => activity.required).reduce((total, activity) => total + activity.estimatedMinutes, 0),
    })),
  };
}

/**
 * Recomputes the selection and saves it. The request id makes a retry return the roadmap it created; a different
 * payload under the same id is refused. Replacing an ACTIVE roadmap needs its revision and archives it atomically.
 */
export async function confirmRoadmap(userId: string, input: RoadmapSettings & { requestId: string; expectedRevision: number | null }) {
  const { speaking, grammar, lessons } = await loadSourceAvailability();
  const result = selectRoadmapUnits(catalogUnits, input, speaking, grammar);
  const requestHash = hash({ goalCode: input.goalCode, contentLevel: input.contentLevel, minutesPerDay: input.minutesPerDay, expectedRevision: input.expectedRevision });
  const steps = buildStepSnapshots(result.units, lessons);
  const { data, error } = await db().rpc("confirm_learner_roadmap", {
    p_user_id: userId, p_request_id: input.requestId, p_request_hash: requestHash, p_goal_code: input.goalCode,
    p_content_level: input.contentLevel, p_minutes: input.minutesPerDay, p_catalog_version: catalogVersion,
    p_steps: steps, p_expected_revision: input.expectedRevision,
  });
  if (error) throw fromRpcError(error);
  const row = data as { roadmap_id: string; revision: number; replayed: boolean };
  return { roadmapId: row.roadmap_id, revision: row.revision, replayed: row.replayed };
}

export async function getActiveRoadmap(userId: string): Promise<RoadmapSummary | null> {
  const { data, error } = await db()
    .from("learner_roadmaps")
    .select("id,goal_code,content_level,minutes_per_day,revision,created_at")
    .eq("user_id", userId)
    .eq("status", "ACTIVE")
    .maybeSingle();
  if (error) throw new Error("Unable to load the learning path.");
  const row = data as RoadmapRow | null;
  return row ? { id: row.id, goalCode: row.goal_code, contentLevel: row.content_level, minutesPerDay: row.minutes_per_day, revision: row.revision, createdAt: row.created_at } : null;
}

export async function updateRoadmapMinutes(userId: string, minutesPerDay: number, expectedRevision: number) {
  const roadmap = await getActiveRoadmap(userId);
  if (!roadmap) throw new RoadmapError("NOT_FOUND");
  const { data, error } = await db().rpc("update_roadmap_minutes", {
    p_user_id: userId, p_roadmap_id: roadmap.id, p_minutes: minutesPerDay, p_expected_revision: expectedRevision,
  });
  if (error) throw fromRpcError(error);
  return { revision: (data as { revision: number }).revision };
}

/** A step of one of the learner's roadmaps, with whether that roadmap is still ACTIVE. Other owners get NOT_FOUND. */
async function ownedStep(userId: string, stepId: string): Promise<{ step: StoredStep; active: boolean }> {
  const { data, error } = await db()
    .from("learner_roadmap_steps")
    .select("id,roadmap_id,unit_id,unit_version,order_index,selection_reason,snapshot,learner_roadmaps!inner(user_id,status)")
    .eq("id", stepId)
    .eq("learner_roadmaps.user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Unable to load the learning path step.");
  if (!data) throw new RoadmapError("NOT_FOUND");
  const row = data as StoredStep & { learner_roadmaps: { status: string } | { status: string }[] };
  const roadmap = Array.isArray(row.learner_roadmaps) ? row.learner_roadmaps[0] : row.learner_roadmaps;
  return { step: row, active: roadmap?.status === "ACTIVE" };
}

/**
 * "Đã học" for VOCAB / GRAMMAR_TIP of the learner's ACTIVE roadmap only. Idempotent; never touches SPEAKING.
 * VOCAB also needs a passed practice: an answer for every word of the step, each one right.
 */
export async function acknowledgeActivity(userId: string, stepId: string, activityId: string, answers?: VocabAnswers) {
  const { step, active } = await ownedStep(userId, stepId);
  const activity = step.snapshot.activities.find((entry) => entry.id === activityId);
  if (!activity) throw new RoadmapError("NOT_FOUND");
  if (activity.type !== "VOCAB" && activity.type !== "GRAMMAR_TIP") throw new RoadmapError("INVALID_ACTIVITY_TYPE");
  if (!active) throw new RoadmapError("ROADMAP_NOT_ACTIVE");
  if (activity.type === "VOCAB" && !vocabPracticePassed(activity.preview.words, answers)) throw new RoadmapError("VOCAB_PRACTICE_REQUIRED");
  // The completion and its XP are written in one transaction; the RPC checks ownership and the ACTIVE roadmap again.
  const { data, error } = await db().rpc("complete_roadmap_activity", { p_user_id: userId, p_step_id: step.id, p_activity_id: activity.id });
  if (error) throw fromRpcError(error);
  // A lesson learned in the roadmap also counts in the library (not the other way round).
  if (isLibraryGrammar(activity) && activity.preview?.lesson) {
    await recordLearned(userId, activity.preview.lesson.itemId, activity.preview.lesson.version);
  }
  const totals = data as RewardTotals & RewardRow;
  return { status: "DONE" as const, reward: toReward({ ...totals, step_id: step.id, activity_id: activity.id }, totals) };
}

type RewardTotals = { total_xp: number; level: number };
type RewardRow = { step_id: string; activity_id: string; activity_xp: number; step_xp: number; step_completed: boolean };

function toReward(row: RewardRow, totals: RewardTotals): RoadmapReward {
  const awarded = row.activity_xp + row.step_xp;
  const totalXp = Number(totals.total_xp);
  return {
    stepId: row.step_id, activityId: row.activity_id, activityXp: row.activity_xp, stepXp: row.step_xp,
    stepCompleted: row.step_completed, totalXp, level: Number(totals.level), previousLevel: levelFromXp(totalXp - awarded),
  };
}

/** One sentence of the step's snapshotted grammar lesson, for TTS. Null when the step is not the learner's. */
export async function stepGrammarSentence(userId: string, stepId: string, sentenceId: string): Promise<string | null> {
  const owned = await ownedStep(userId, stepId).catch((error) => {
    if (error instanceof RoadmapError) return null;
    throw error;
  });
  const lesson = owned?.step.snapshot.activities.find(isLibraryGrammar)?.preview?.lesson;
  return lesson ? findSentence(lesson, sentenceId) : null;
}

export async function launchSpeaking(userId: string, input: { stepId: string; activityId: string; requestId: string; repeat: boolean }) {
  const { step } = await ownedStep(userId, input.stepId);
  const { data, error } = await db().rpc("create_roadmap_practice_session", {
    p_user_id: userId, p_roadmap_id: step.roadmap_id, p_step_id: step.id, p_activity_id: input.activityId,
    p_request_id: input.requestId, p_request_hash: hash({ stepId: step.id, activityId: input.activityId, repeat: input.repeat }),
    p_repeat: input.repeat,
  });
  if (error) throw fromRpcError(error);
  const row = (data as { launch_id: string; session_id: string; replayed: boolean; resumed: boolean }[])[0];
  if (!row) throw new Error("Launch returned no session.");
  return { launchId: row.launch_id, sessionId: row.session_id, nextUrl: `/practice/${row.session_id}`, replayed: row.replayed, resumed: row.resumed };
}

/**
 * Records SPEAKING completions that meet spec §7.5 (the database checks every condition) and returns the XP each one
 * granted. With several at once, the level-up is shown on the last reward only.
 */
export async function syncCompletions(userId: string): Promise<{ updated: number; rewards: RoadmapReward[] }> {
  const { data, error } = await db().rpc("sync_roadmap_completions", { p_user_id: userId });
  if (error) throw fromRpcError(error);
  const result = data as (RewardTotals & { updated: number; rewards: RewardRow[] }) | null;
  if (!result) return { updated: 0, rewards: [] };
  const rewards = result.rewards.map((row) => toReward(row, result));
  const awarded = rewards.reduce((sum, reward) => sum + reward.activityXp + reward.stepXp, 0);
  const before = levelFromXp(Number(result.total_xp) - awarded);
  const last = rewards.length - 1;
  return {
    updated: Number(result.updated),
    rewards: rewards.map((reward, index) => ({ ...reward, level: index === last ? reward.level : before, previousLevel: before })),
  };
}

async function loadProgress(userId: string): Promise<{ completions: Completion[]; launches: LaunchState[] }> {
  const [progress, launches] = await Promise.all([
    db().from("roadmap_activity_progress").select("activity_id,activity_version,completion_source,completed_at").eq("user_id", userId),
    db().rpc("list_roadmap_launch_states", { p_user_id: userId }),
  ]);
  if (progress.error || launches.error) throw new Error("Unable to load learning path progress.");
  return {
    completions: ((progress.data ?? []) as { activity_id: string; activity_version: number; completion_source: Completion["completionSource"]; completed_at: string }[])
      .map((row) => ({ activityId: row.activity_id, activityVersion: row.activity_version, completionSource: row.completion_source, completedAt: row.completed_at })),
    launches: ((launches.data ?? []) as LaunchRow[]).map((row) => ({
      launchId: row.launch_id, stepId: row.step_id, activityId: row.activity_id, activityVersion: row.activity_version,
      sessionId: row.session_id, sessionStatus: row.session_status, hasAssessment: row.has_assessment, createdAt: row.created_at,
      recommendationTags: Array.isArray(row.recommendation_tags) ? row.recommendation_tags.filter((tag): tag is string => typeof tag === "string") : [],
    })),
  };
}

/** Read-only overview for the page and the dashboard card; it never writes progress (TC-34). */
export async function getLearningPathOverview(userId: string): Promise<LearningPathOverview> {
  const roadmap = await getActiveRoadmap(userId);
  if (!roadmap) return buildOverview({ roadmap: null, steps: [], completions: [], launches: [] });
  const [steps, progress] = await Promise.all([
    db().from("learner_roadmap_steps").select("id,roadmap_id,unit_id,unit_version,order_index,selection_reason,snapshot").eq("roadmap_id", roadmap.id).order("order_index"),
    loadProgress(userId),
  ]);
  if (steps.error) throw new Error("Unable to load the learning path.");
  return buildOverview({ roadmap, steps: (steps.data ?? []) as StoredStep[], ...progress });
}

/** Prompt text of the assigned speaking questions, in snapshot order; a preview only (sessions keep their own snapshot). */
async function speakingPrompts(step: StoredStep): Promise<string[]> {
  const speaking = step.snapshot.activities.find((activity) => activity.type === "SPEAKING");
  if (!speaking || speaking.type !== "SPEAKING") return [];
  const { data, error } = await db().from("questions").select("code,prompt_text").in("code", speaking.source.questionCodes);
  if (error) return [];
  const byCode = new Map(((data ?? []) as { code: string; prompt_text: string }[]).map((row) => [row.code, row.prompt_text]));
  return speaking.source.questionCodes.flatMap((code) => byCode.get(code) ?? []);
}

/** The step after this one in the same roadmap, for the step page's next-step link. */
async function nextStepOf(step: StoredStep): Promise<StepDto["nextStep"]> {
  const { data, error } = await db()
    .from("learner_roadmap_steps")
    .select("id,order_index,snapshot")
    .eq("roadmap_id", step.roadmap_id)
    .eq("order_index", step.order_index + 1)
    .maybeSingle();
  if (error || !data) return null;
  const row = data as Pick<StoredStep, "id" | "order_index" | "snapshot">;
  return { id: row.id, orderIndex: row.order_index, title: row.snapshot.title };
}

export async function getLearningPathStep(userId: string, stepId: string): Promise<StepDto> {
  const [{ step, active }, progress] = await Promise.all([ownedStep(userId, stepId), loadProgress(userId)]);
  const [prompts, nextStep] = await Promise.all([speakingPrompts(step), nextStepOf(step)]);
  return { ...mapSteps([step], active, progress.completions, progress.launches)[0], speakingPrompts: prompts, nextStep };
}

/** The roadmap step a practice session was launched from, for the "Quay lại lộ trình" link; null for free practice. */
export async function findLaunchStepForSession(userId: string, sessionId: string): Promise<string | null> {
  const { data, error } = await db()
    .from("roadmap_launches")
    .select("step_id")
    .eq("user_id", userId)
    .eq("practice_session_id", sessionId)
    .maybeSingle();
  if (error) return null;
  return (data as { step_id: string } | null)?.step_id ?? null;
}
