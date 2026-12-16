import "server-only";
import { createHash } from "node:crypto";
import { getSupabaseAdminClient } from "../../lib/supabase/server";
import { catalogUnits, catalogVersion } from "./catalog";
import { isLibraryGrammar, roadmapGoalCodes, type CatalogUnit, type RoadmapGoalCode } from "./catalog/types";
import { loadAllPublishedLessons, loadPublishedLessons, recordLearned } from "../grammar/repository";
import { cefrLevels, type CefrLevel } from "../profile/types";
import { generateUnits, type GenerationSources, type LearnerKnowledge } from "./generate-units";
import { findSentence } from "../grammar/types";
import { buildStepSnapshots, grammarAvailable, grammarSlugs, type LessonsBySlug } from "./snapshot";
import { fromRpcError, RoadmapError } from "./errors";
import { buildOverview, mapSteps } from "./overview";
import { selectRoadmapUnits, type ContentGap } from "./select-units";
import { deriveReviewSuggestions, latestGradedSession, type ReviewDone, type ReviewSuggestion, type ReviewWeakness, type ReviewWord } from "./review";
import { loadLearnerWeakness } from "../recommendations/weakness-repository";
import { normalizeWord } from "../recommendations/weakness";
import { questionDifficulty } from "./generate-units";
import type { Completion, LaunchState } from "./step-status";
import type { SpeakingReviewTag } from "./catalog/types";
import { vocabPracticePassed, type VocabAnswers } from "./vocab-practice";
import type { LearningPathOverview, RoadmapPreview, RoadmapReward, RoadmapSettings, RoadmapSummary, StepDto, StoredStep } from "./types";
import { learnerLocalDate, levelFromXp } from "../progress/rules";
import { planChanged, planToday, type PlanItem, type TodayPlan } from "./today-plan";

const db = () => getSupabaseAdminClient();
const hash = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

type RoadmapRow = {
  id: string; goal_code: RoadmapSettings["goalCode"]; content_level: RoadmapSettings["contentLevel"];
  minutes_per_day: number; revision: number; created_at: string;
};
type LaunchRow = {
  launch_id: string; step_id: string; activity_id: string; activity_version: number; session_id: string;
  session_status: LaunchState["sessionStatus"]; has_assessment: boolean; created_at: string;
  purpose?: LaunchState["purpose"]; review_source_session_id?: string | null;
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

type Generation = { sources: GenerationSources; learner: LearnerKnowledge; preferredTopicSlugs: ReadonlySet<string> };
type Joined = { slug: string } | { slug: string }[] | null;

const joinedSlug = (value: Joined) => (Array.isArray(value) ? value[0]?.slug : value?.slug) ?? "";

/** The banks and the learner's knowledge the step generator reads (report §1.4): one load per preview or confirm. */
async function loadGeneration(userId: string): Promise<Generation> {
  const [topics, questions, words, lessons, learned, done, profile] = await Promise.all([
    db().from("topics").select("id,slug,name,practice_modes!inner(code)").eq("practice_modes.code", "GENERAL").eq("is_active", true),
    db().from("questions").select("code,difficulty_level,topics!inner(slug,is_active),practice_modes!inner(code)")
      .eq("status", "ACTIVE").eq("practice_modes.code", "GENERAL").eq("topics.is_active", true).range(0, 4999),
    db().from("vocabulary_items").select("id,word,meaning_vi,example_sentence,cefr_level,topics!inner(slug,is_active)")
      .eq("status", "ACTIVE").eq("topics.is_active", true).range(0, 9999),
    loadAllPublishedLessons(),
    db().from("grammar_progress").select("grammar_item_id").eq("user_id", userId),
    db().from("roadmap_activity_progress").select("activity_id,activity_version").eq("user_id", userId),
    db().from("profiles").select("preferred_topics").eq("user_id", userId).maybeSingle(),
  ]);
  if (topics.error || questions.error || words.error || learned.error || done.error || profile.error) {
    throw new Error("Unable to load roadmap content.");
  }
  const topicRows = (topics.data ?? []) as { id: string; slug: string; name: string }[];
  const slugById = new Map(topicRows.map((topic) => [topic.id, topic.slug]));
  const preferredTopicIds = (profile.data as { preferred_topics: string[] | null } | null)?.preferred_topics ?? [];
  return {
    sources: {
      topics: topicRows.map(({ id, slug, name }) => ({ id, slug, name })),
      questions: ((questions.data ?? []) as { code: string; difficulty_level: string; topics: Joined }[])
        .map((row) => ({ code: row.code, difficulty: row.difficulty_level, topicSlug: joinedSlug(row.topics) })),
      words: ((words.data ?? []) as { id: string; word: string; meaning_vi: string | null; example_sentence: string | null; cefr_level: CefrLevel | null; topics: Joined }[])
        .map((row) => ({ id: row.id, word: row.word, meaningVi: row.meaning_vi ?? "", example: row.example_sentence, cefr: row.cefr_level, topicSlug: joinedSlug(row.topics) })),
      lessons: lessons.map(({ lesson, topicId }) => ({ lesson, topicSlug: topicId ? slugById.get(topicId) ?? null : null })),
    },
    learner: {
      preferredTopicIds,
      learnedGrammarItemIds: new Set(((learned.data ?? []) as { grammar_item_id: string }[]).map((row) => row.grammar_item_id)),
      doneActivities: new Set(((done.data ?? []) as { activity_id: string; activity_version: number }[]).map((row) => `${row.activity_id}:${row.activity_version}`)),
    },
    preferredTopicSlugs: new Set(preferredTopicIds.flatMap((id) => slugById.get(id) ?? [])),
  };
}

/** The written catalog plus the steps generated for one goal and level. */
function candidatesFor(generation: Generation, goalCode: RoadmapGoalCode, contentLevel: CefrLevel) {
  const result = generateUnits({ goalCode, contentLevel, sources: generation.sources, learner: generation.learner, authored: catalogUnits });
  return { units: [...catalogUnits, ...result.units], gaps: result.gaps, skippedKnown: result.skippedKnown };
}

/** Goal and level pairs that would give a roadmap, offered when the chosen pair has no content. */
async function generatedChoices(generation: Generation) {
  const pairs = roadmapGoalCodes.flatMap((goalCode) => cefrLevels.map((contentLevel) => ({ goalCode, contentLevel, units: candidatesFor(generation, goalCode, contentLevel).units })));
  const { speaking, grammar } = await loadSourceAvailability([...new Set(pairs.flatMap((pair) => pair.units))]);
  return pairs.filter((pair) => selectRoadmapUnits(pair.units, pair, speaking, grammar).state === "READY")
    .map(({ goalCode, contentLevel }) => ({ goalCode, contentLevel }));
}

const speakingTopic = (unit: CatalogUnit) => unit.activities.flatMap((activity) => activity.type === "SPEAKING" ? [activity.source.topicSlug] : [])[0] ?? "";

/** Pure read: computes the roadmap the settings would give, writing nothing (preview has no token or draft row). */
export async function previewRoadmap(userId: string, settings: RoadmapSettings): Promise<RoadmapPreview> {
  const generation = await loadGeneration(userId);
  const candidates = candidatesFor(generation, settings.goalCode, settings.contentLevel);
  const { speaking, grammar } = await loadSourceAvailability(candidates.units);
  const result = selectRoadmapUnits(candidates.units, settings, speaking, grammar);
  const gaps: ContentGap[] = [...candidates.gaps, ...result.gaps];
  if (gaps.length) console.warn("Learning path content gaps", gaps);
  return {
    pageState: result.state,
    gaps,
    skippedKnown: candidates.skippedKnown.length,
    availableChoices: result.state === "READY" ? [] : await generatedChoices(generation),
    steps: result.units.map(({ unit, orderIndex, reason }) => ({
      unitId: unit.id, orderIndex, reason, title: unit.title, objective: unit.objective,
      preferredTopic: generation.preferredTopicSlugs.has(speakingTopic(unit)),
      activityTypes: unit.activities.map((activity) => activity.type),
      estimatedMinutes: unit.activities.filter((activity) => activity.required).reduce((total, activity) => total + activity.estimatedMinutes, 0),
    })),
  };
}

/**
 * Recomputes the selection, generated steps included, and saves it. The request id makes a retry return the roadmap it
 * created; a different payload under the same id is refused. Replacing an ACTIVE roadmap needs its revision and
 * archives it atomically.
 */
export async function confirmRoadmap(userId: string, input: RoadmapSettings & { requestId: string; expectedRevision: number | null }) {
  const candidates = candidatesFor(await loadGeneration(userId), input.goalCode, input.contentLevel);
  const { speaking, grammar, lessons } = await loadSourceAvailability(candidates.units);
  const result = selectRoadmapUnits(candidates.units, input, speaking, grammar);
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
  // The progress read for the review below does not depend on this completion, so it runs alongside it.
  const progressLoad = loadProgress(userId, step.snapshot.contentLevel, [step]);
  progressLoad.catch(() => undefined);
  const { data, error } = await db().rpc("complete_roadmap_activity", { p_user_id: userId, p_step_id: step.id, p_activity_id: activity.id });
  if (error) throw fromRpcError(error);
  // A lesson learned in the roadmap also counts in the library (not the other way round).
  if (isLibraryGrammar(activity) && activity.preview?.lesson) {
    await recordLearned(userId, activity.preview.lesson.itemId, activity.preview.lesson.version);
  }
  // Finishing an activity that a review suggestion points to is that review too, so the learner does it once.
  const progress = await progressLoad;
  const suggestion = deriveReviewSuggestions([{ stepId: step.id, unit: step.snapshot }], progress.launches, progress.reviewsDone, progress.weakness)
    .find((entry) => entry.targetActivityId === activity.id);
  if (suggestion) {
    const review = await db().rpc("complete_roadmap_review", {
      p_user_id: userId, p_step_id: step.id, p_target_activity_id: activity.id, p_tag: suggestion.tag, p_source_session_id: suggestion.sourceSessionId,
    });
    if (review.error) throw fromRpcError(review.error);
  }
  const totals = data as RewardTotals & RewardRow;
  return { status: "DONE" as const, reward: toReward({ ...totals, step_id: step.id, activity_id: activity.id }, totals) };
}

/**
 * "Mình đã ôn xong" for a knowledge review (report §3.6): accepted only for the suggestion the server derives now for
 * this step, so a stale or made-up suggestion is refused. VOCAB needs the practice passed again. The original
 * completion is never touched, and a review earns no XP.
 */
export async function acknowledgeReview(userId: string, input: { stepId: string; activityId: string; sourceSessionId: string; answers?: VocabAnswers }) {
  const { step, active } = await ownedStep(userId, input.stepId);
  const activity = step.snapshot.activities.find((entry) => entry.id === input.activityId);
  if (!activity) throw new RoadmapError("NOT_FOUND");
  if (activity.type !== "VOCAB" && activity.type !== "GRAMMAR_TIP") throw new RoadmapError("INVALID_ACTIVITY_TYPE");
  if (!active) throw new RoadmapError("ROADMAP_NOT_ACTIVE");
  const progress = await loadProgress(userId, step.snapshot.contentLevel, [step]);
  const suggestion = deriveReviewSuggestions([{ stepId: step.id, unit: step.snapshot }], progress.launches, progress.reviewsDone, progress.weakness)
    .find((entry) => entry.targetActivityId === activity.id && entry.sourceSessionId === input.sourceSessionId);
  if (!suggestion) throw new RoadmapError("NOT_FOUND");
  if (activity.type === "VOCAB" && !vocabPracticePassed(activity.preview.words, input.answers)) throw new RoadmapError("VOCAB_PRACTICE_REQUIRED");
  const { data, error } = await db().rpc("complete_roadmap_review", {
    p_user_id: userId, p_step_id: step.id, p_target_activity_id: activity.id, p_tag: suggestion.tag, p_source_session_id: suggestion.sourceSessionId,
  });
  if (error) throw fromRpcError(error);
  return { recorded: (data as { recorded: boolean } | null)?.recorded ?? false };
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

export async function launchSpeaking(userId: string, input: {
  stepId: string; activityId: string; requestId: string; repeat: boolean; review?: { sourceSessionId: string; tag: SpeakingReviewTag };
}) {
  const { step } = await ownedStep(userId, input.stepId);
  const { data, error } = await db().rpc("create_roadmap_practice_session", {
    p_user_id: userId, p_roadmap_id: step.roadmap_id, p_step_id: step.id, p_activity_id: input.activityId,
    p_request_id: input.requestId, p_request_hash: hash({ stepId: step.id, activityId: input.activityId, repeat: input.repeat, review: input.review ?? null }),
    p_repeat: input.repeat, p_review_source_session_id: input.review?.sourceSessionId ?? null, p_review_tag: input.review?.tag ?? null,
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
  // Pronunciation reviews are checked here too; their RPC verifies every condition again.
  const pronunciationReviews = await syncPronunciationReviews(userId).catch((syncError: unknown) => {
    console.error("Unable to record pronunciation reviews.", syncError);
    return 0;
  });
  if (!result) return { updated: pronunciationReviews, rewards: [] };
  const rewards = result.rewards.map((row) => toReward(row, result));
  const awarded = rewards.reduce((sum, reward) => sum + reward.activityXp + reward.stepXp, 0);
  const before = levelFromXp(Number(result.total_xp) - awarded);
  const last = rewards.length - 1;
  return {
    updated: Number(result.updated) + pronunciationReviews,
    rewards: rewards.map((reward, index) => ({ ...reward, level: index === last ? reward.level : before, previousLevel: before })),
  };
}

type Progress = { completions: Completion[]; launches: LaunchState[]; reviewsDone: ReviewDone[]; weakness: ReviewWeakness };

/**
 * Completions, launches, reviews done and the learner's weakness profile, judged against the roadmap's content level.
 * The profile also reads the latest graded session of each given step, which a review needs even when it is older
 * than the profile window.
 */
async function loadProgress(userId: string, contentLevel: CefrLevel, steps: readonly StoredStep[]): Promise<Progress> {
  // The profile's own queries start at once; only its query for the steps' sessions waits for the launches.
  const rows = loadProgressRows(userId);
  const sessionIds = rows.then((base) => steps.flatMap((step) => latestGradedSession(step.snapshot, base.launches)?.sessionId ?? []));
  const [base, weakness] = await Promise.all([rows, loadLearnerWeakness(db(), userId, { referenceLevel: contentLevel, extraSpeakingSessionIds: sessionIds })]);
  return { ...base, weakness };
}

async function loadProgressRows(userId: string): Promise<Omit<Progress, "weakness">> {
  const [progress, launches, reviews] = await Promise.all([
    db().from("roadmap_activity_progress").select("activity_id,activity_version,completion_source,completed_at").eq("user_id", userId),
    db().rpc("list_roadmap_launch_states", { p_user_id: userId }),
    db().from("roadmap_review_completions").select("source_session_id,target_activity_id").eq("user_id", userId),
  ]);
  if (progress.error || launches.error || reviews.error) throw new Error("Unable to load learning path progress.");
  return {
    reviewsDone: ((reviews.data ?? []) as { source_session_id: string; target_activity_id: string }[])
      .map((row) => ({ sourceSessionId: row.source_session_id, targetActivityId: row.target_activity_id })),
    completions: ((progress.data ?? []) as { activity_id: string; activity_version: number; completion_source: Completion["completionSource"]; completed_at: string }[])
      .map((row) => ({ activityId: row.activity_id, activityVersion: row.activity_version, completionSource: row.completion_source, completedAt: row.completed_at })),
    launches: ((launches.data ?? []) as LaunchRow[]).map((row) => ({
      launchId: row.launch_id, stepId: row.step_id, activityId: row.activity_id, activityVersion: row.activity_version,
      sessionId: row.session_id, sessionStatus: row.session_status, hasAssessment: row.has_assessment, createdAt: row.created_at,
      purpose: row.purpose ?? "INITIAL", reviewSourceSessionId: row.review_source_session_id ?? null,
    })),
  };
}

type DailyPlanRow = { roadmap_id: string; revision: number; items: PlanItem[] };
type Day = { timezone: string; today: string; row: DailyPlanRow | null };

/** The learner's local day (profile timezone, server clock) and the plan stored for it, if any. */
async function loadDay(userId: string): Promise<Day> {
  const { data: profile } = await db().from("profiles").select("timezone").eq("user_id", userId).maybeSingle();
  const timezone = (profile as { timezone: string | null } | null)?.timezone || "Asia/Ho_Chi_Minh";
  const today = learnerLocalDate(new Date(), timezone);
  const { data, error } = await db().from("roadmap_daily_plans").select("roadmap_id,revision,items").eq("user_id", userId).eq("local_date", today).maybeSingle();
  if (error) throw new Error("Unable to load today's plan.");
  return { timezone, today, row: (data as DailyPlanRow | null) ?? null };
}

/** Today's plan from the overview and the stored day; a plan saved for an older roadmap is started afresh. */
function todayFrom(overview: LearningPathOverview, day: Day, reviewsDone: readonly ReviewDone[]): TodayPlan | null {
  if (!overview.roadmap) return null;
  return planToday({
    steps: overview.steps, currentStepId: overview.currentStepId, minutesPerDay: overview.roadmap.minutesPerDay,
    previous: day.row?.roadmap_id === overview.roadmap.id ? day.row.items : [], reviewsDone,
    today: day.today, localDate: (iso) => learnerLocalDate(new Date(iso), day.timezone),
  });
}

const stepColumns = "id,roadmap_id,unit_id,unit_version,order_index,selection_reason,snapshot";

async function loadOverview(userId: string): Promise<{ overview: LearningPathOverview; reviewsDone: ReviewDone[] }> {
  // The steps are read through their ACTIVE roadmap's owner, so they need not wait for the roadmap row.
  const [roadmap, activeSteps] = await Promise.all([
    getActiveRoadmap(userId),
    db().from("learner_roadmap_steps").select(`${stepColumns},learner_roadmaps!inner(user_id,status)`)
      .eq("learner_roadmaps.user_id", userId).eq("learner_roadmaps.status", "ACTIVE").order("order_index"),
  ]);
  if (!roadmap) return { overview: buildOverview({ roadmap: null, steps: [], completions: [], launches: [] }), reviewsDone: [] };
  if (activeSteps.error) throw new Error("Unable to load the learning path.");
  let stored = ((activeSteps.data ?? []) as (StoredStep & { learner_roadmaps?: unknown })[]).map(({ learner_roadmaps: _, ...row }) => row as StoredStep);
  // The ACTIVE roadmap changed between the two reads: read this roadmap's steps by id.
  if (stored.some((step) => step.roadmap_id !== roadmap.id)) {
    const steps = await db().from("learner_roadmap_steps").select(stepColumns).eq("roadmap_id", roadmap.id).order("order_index");
    if (steps.error) throw new Error("Unable to load the learning path.");
    stored = (steps.data ?? []) as StoredStep[];
  }
  const progress = await loadProgress(userId, roadmap.contentLevel, stored);
  const overview = buildOverview({ roadmap, steps: stored, ...progress });
  return { overview: await withPronunciationPractice(overview, stored), reviewsDone: progress.reviewsDone };
}

/**
 * Read-only overview for the page and the dashboard card; it never writes progress or the plan (TC-34). Today's plan
 * is the stored one reconciled in memory, so it is current even before the next sync saves it.
 */
export async function getLearningPathOverview(userId: string): Promise<LearningPathOverview> {
  const day = startLoadDay(userId);
  const { overview, reviewsDone } = await loadOverview(userId);
  if (!overview.roadmap) return overview;
  return { ...overview, today: todayFrom(overview, await day, reviewsDone) };
}

/** Starts reading today's plan alongside the overview; it is awaited only when there is a roadmap. */
function startLoadDay(userId: string): Promise<Day> {
  const day = loadDay(userId);
  day.catch(() => { /* Surfaced where it is awaited; without a roadmap it is never read. */ });
  return day;
}

/**
 * Builds or reconciles today's stored plan (UC-13 step 5, 5a): called by the sync after completions are recorded.
 * Writes only when the plan changed; a concurrent save is retried once on the newer revision.
 */
export async function reconcileTodayPlan(userId: string, retried = false): Promise<boolean> {
  const loadingDay = startLoadDay(userId);
  const { overview, reviewsDone } = await loadOverview(userId);
  if (!overview.roadmap) return false;
  const day = await loadingDay;
  const plan = todayFrom(overview, day, reviewsDone)!;
  const sameRoadmap = day.row?.roadmap_id === overview.roadmap.id;
  if (sameRoadmap && !planChanged(day.row!.items, plan)) return false;
  const { error } = await db().rpc("save_roadmap_daily_plan", {
    p_user_id: userId, p_local_date: day.today, p_timezone: day.timezone, p_roadmap_id: overview.roadmap.id,
    p_roadmap_revision: overview.roadmap.revision, p_minutes: overview.roadmap.minutesPerDay,
    p_expected_revision: day.row?.revision ?? null, p_items: plan.items,
  });
  if (error) {
    const mapped = fromRpcError(error);
    if (mapped instanceof RoadmapError && mapped.code === "CONFLICT_REVISION" && !retried) return reconcileTodayPlan(userId, true);
    throw mapped;
  }
  return true;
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
  const { step, active } = await ownedStep(userId, stepId);
  const progress = await loadProgress(userId, step.snapshot.contentLevel, [step]);
  const [prompts, nextStep] = await Promise.all([speakingPrompts(step), nextStepOf(step)]);
  const [dto] = mapSteps([step], active, progress.completions, progress.launches, progress.reviewsDone, progress.weakness);
  return { ...(await withStepPronunciationPractice(dto, step)), speakingPrompts: prompts, nextStep };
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

type PracticeItems = { topicId: string; level: string; itemIds: string[] };

/**
 * The words of a pronunciation review that can be practised: ACTIVE, IPA-ready vocabulary of the step's pronunciation
 * topic at the step's band (what `create_pronunciation_session` accepts), matched case-insensitively. Null when none
 * match, so the page shows the words without a practice button (report §3.6: no fake practice).
 */
async function pronunciationPracticeItems(step: StoredStep, words: readonly ReviewWord[]): Promise<PracticeItems | null> {
  const activity = step.snapshot.activities.find((entry) => entry.type === "PRONUNCIATION");
  if (!activity || activity.type !== "PRONUNCIATION" || !words.length) return null;
  const level = questionDifficulty(step.snapshot.contentLevel);
  const variants = [...new Set(words.flatMap(({ word }) => [word.trim(), normalizeWord(word)]))];
  const { data, error } = await db()
    .from("vocabulary_items")
    .select("id,word,topic_id,topics!inner(slug)")
    .eq("topics.slug", activity.source.topicSlug)
    .eq("level", level)
    .eq("status", "ACTIVE")
    .not("pronunciation_ipa", "is", null)
    .in("word", variants);
  if (error) throw new Error("Unable to load pronunciation review words.");
  const wanted = new Set(words.map(({ word }) => normalizeWord(word)));
  const rows = ((data ?? []) as { id: string; word: string; topic_id: string }[]).filter((row) => wanted.has(normalizeWord(row.word)));
  if (!rows.length) return null;
  return { topicId: rows[0].topic_id, level, itemIds: [...new Set(rows.map((row) => row.id))].slice(0, 20) };
}

/** Marks pronunciation reviews whose words can be practised; other activities are returned as they are. */
async function withStepPronunciationPractice(dto: StepDto, step: StoredStep): Promise<StepDto> {
  if (!dto.activities.some((view) => view.review?.tag === "PRONUNCIATION")) return dto;
  const activities = await Promise.all(dto.activities.map(async (view) => {
    if (view.review?.tag !== "PRONUNCIATION") return view;
    const items = await pronunciationPracticeItems(step, view.review.words ?? []);
    return { ...view, review: { ...view.review, practiceAvailable: Boolean(items) } };
  }));
  return { ...dto, activities };
}

async function withPronunciationPractice(overview: LearningPathOverview, stored: readonly StoredStep[]): Promise<LearningPathOverview> {
  const byId = new Map(stored.map((step) => [step.id, step]));
  const steps = await Promise.all(overview.steps.map((dto) => {
    const step = byId.get(dto.id);
    return step ? withStepPronunciationPractice(dto, step) : dto;
  }));
  const review = overview.review;
  if (review?.tag !== "PRONUNCIATION") return { ...overview, steps };
  const target = steps.find((step) => step.id === review.stepId)?.activities.find((view) => view.activity.id === review.targetActivityId);
  return { ...overview, steps, review: { ...review, practiceAvailable: target?.review?.practiceAvailable ?? false } };
}

async function pronunciationSuggestion(userId: string, step: StoredStep): Promise<ReviewSuggestion | undefined> {
  const progress = await loadProgress(userId, step.snapshot.contentLevel, [step]);
  return deriveReviewSuggestions([{ stepId: step.id, unit: step.snapshot }], progress.launches, progress.reviewsDone, progress.weakness)
    .find((suggestion) => suggestion.tag === "PRONUNCIATION");
}

/** When the learner's graded source session was completed; a review must be practised after it. */
async function sourceCompletedAt(userId: string, sessionId: string): Promise<string | null> {
  const { data, error } = await db().from("practice_sessions").select("completed_at").eq("id", sessionId).eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Unable to load the review source session.");
  return (data as { completed_at: string | null } | null)?.completed_at ?? null;
}

/** The learner's latest pronunciation sessions of a topic created after `since`, with their vocabulary items. */
async function pronunciationSessionsAfter(userId: string, since: string, status: "IN_PROGRESS" | "COMPLETED", topicId: string) {
  const { data, error } = await db()
    .from("pronunciation_sessions")
    .select("id,pronunciation_session_items(vocabulary_item_id)")
    .eq("user_id", userId)
    .eq("status", status)
    .eq("topic_id", topicId)
    .gt("created_at", since)
    .order("created_at", { ascending: false })
    .limit(5);
  if (error) throw new Error("Unable to load pronunciation sessions.");
  return ((data ?? []) as { id: string; pronunciation_session_items: unknown }[]).map((row) => {
    const items = Array.isArray(row.pronunciation_session_items) ? row.pronunciation_session_items : [];
    return { id: row.id, itemIds: (items as { vocabulary_item_id: string }[]).map((item) => item.vocabulary_item_id) };
  });
}

const containsAll = (session: { itemIds: string[] }, itemIds: readonly string[]) => itemIds.every((id) => session.itemIds.includes(id));

/**
 * "Luyện các từ này" for a pronunciation review (report §3.6): a word pronunciation session of the suggestion's
 * practisable words. An open session made for them after the source session is resumed, so a second click does not
 * create another one.
 */
export async function startPronunciationReview(userId: string, stepId: string) {
  const { step, active } = await ownedStep(userId, stepId);
  if (!active) throw new RoadmapError("ROADMAP_NOT_ACTIVE");
  const suggestion = await pronunciationSuggestion(userId, step);
  if (!suggestion) throw new RoadmapError("NOT_FOUND");
  const items = await pronunciationPracticeItems(step, suggestion.words ?? []);
  if (!items) throw new RoadmapError("NO_PRACTICE_ITEMS");
  const since = await sourceCompletedAt(userId, suggestion.sourceSessionId);
  if (!since) throw new RoadmapError("NOT_FOUND");
  const open = (await pronunciationSessionsAfter(userId, since, "IN_PROGRESS", items.topicId)).find((session) => containsAll(session, items.itemIds));
  if (open) return { pronunciationSessionId: open.id, nextUrl: `/pronunciation/${open.id}`, resumed: true };
  const { data, error } = await db().rpc("create_pronunciation_session", {
    p_user_id: userId, p_topic_id: items.topicId, p_level: items.level, p_item_ids: items.itemIds, p_source_session_id: null,
  });
  if (error) throw new Error("Unable to create the pronunciation review session.");
  const sessionId = (data as { session_id: string }[] | null)?.[0]?.session_id;
  if (!sessionId) throw new Error("Unable to create the pronunciation review session.");
  return { pronunciationSessionId: sessionId, nextUrl: `/pronunciation/${sessionId}`, resumed: false };
}

/**
 * Records pronunciation reviews done since the last sync: a completed pronunciation session, created after the source
 * session, holding every practisable word of the suggestion. `complete_roadmap_pronunciation_review` checks it all again.
 */
async function syncPronunciationReviews(userId: string): Promise<number> {
  // Without any completed pronunciation session there is nothing to record: skip the profile and roadmap reads.
  const anyDone = await db().from("pronunciation_sessions").select("id").eq("user_id", userId).eq("status", "COMPLETED").limit(1);
  if (anyDone.error) throw new Error("Unable to load pronunciation sessions.");
  if (!(anyDone.data ?? []).length) return 0;
  const roadmap = await getActiveRoadmap(userId);
  if (!roadmap) return 0;
  const steps = await db().from("learner_roadmap_steps").select("id,roadmap_id,unit_id,unit_version,order_index,selection_reason,snapshot").eq("roadmap_id", roadmap.id).order("order_index");
  if (steps.error) throw new Error("Unable to load the learning path.");
  const stored = (steps.data ?? []) as StoredStep[];
  if (!stored.some((step) => step.snapshot.activities.some((activity) => activity.type === "PRONUNCIATION"))) return 0;
  const progress = await loadProgress(userId, roadmap.contentLevel, stored);
  const suggestions = deriveReviewSuggestions(stored.map((step) => ({ stepId: step.id, unit: step.snapshot })), progress.launches, progress.reviewsDone, progress.weakness)
    .filter((suggestion) => suggestion.tag === "PRONUNCIATION");
  let recorded = 0;
  for (const suggestion of suggestions) {
    const step = stored.find((entry) => entry.id === suggestion.stepId)!;
    const items = await pronunciationPracticeItems(step, suggestion.words ?? []);
    const since = items ? await sourceCompletedAt(userId, suggestion.sourceSessionId) : null;
    if (!items || !since) continue;
    const done = (await pronunciationSessionsAfter(userId, since, "COMPLETED", items.topicId)).find((session) => containsAll(session, items.itemIds));
    if (!done) continue;
    const { data, error } = await db().rpc("complete_roadmap_pronunciation_review", {
      p_user_id: userId, p_step_id: step.id, p_target_activity_id: suggestion.targetActivityId, p_source_session_id: suggestion.sourceSessionId,
      p_pronunciation_session_id: done.id, p_item_ids: items.itemIds,
    });
    if (error) throw fromRpcError(error);
    if ((data as { recorded: boolean } | null)?.recorded) recorded += 1;
  }
  return recorded;
}
