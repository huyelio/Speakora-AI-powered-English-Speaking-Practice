import "server-only";
import { getSupabaseAdminClient } from "../../lib/supabase/server";
import { authorizeSessionRecord, type SessionPrincipal } from "./auth";
import type { AuthorizedSession, ClientPracticeSession, CriterionFeedback, GeneralResultExperience, PracticeMode, PracticeResult, SessionQuestion, SessionStatus } from "./types";
import { selectIeltsTestSetSession, type IeltsTestSetCandidate } from "../questions/ielts-test-set-selection";
import { selectGeneralQuestions } from "../questions/general-selection";
import { getGeneralQuestionCandidates } from "../topics/repository";
import { DEFAULT_PRACTICE_QUESTION_COUNT } from "./constants";
import type { CefrLevel, LearnerLevel } from "../profile/types";
import { mapReviewRows } from "./review";
import { effectiveCurrentStreak, learnerLocalDate, levelFromXp } from "../progress/rules";
import { getAvailableTopics } from "../topics/repository";
import { rankTopicRecommendations, recommendationTagsForTopic } from "../recommendations/rank";
import { topicWeaknessTags } from "../recommendations/weakness";
import { loadLearnerWeakness, referenceLevelOf, type LearnerWeakness } from "../recommendations/weakness-repository";
import { isCriterionLevel, parseAssessmentOutput } from "../assessment/schema";
import { parseQuickCheckOutput } from "../assessment/quick-check-schema";
import { selectQuickCheckQuestions } from "./quick-check-selection";
import { parseGeneralAssessmentOutput } from "../assessment/general-schema";
import type { TopicSummary } from "../topics/types";
import { mapSpeakingPronunciationFeedback } from "./pronunciation-feedback";
import type { SpeakingPronunciationFeedback } from "./types";

type RpcRow = { session_id: string; session_question_id: string; sequence_no: number; prompt_snapshot: Record<string, unknown> };
type SessionRow = {
  session_kind?: string | null;
  id: string;
  status: string;
  mode: PracticeMode;
  user_id: string | null;
  guest_session_id: string | null;
  question_count: number;
  topic_id: string | null;
  difficulty_level: string | null;
};

type AssessmentRow = {
  assessment_mode: unknown;
  estimated_band: unknown;
  overall_feedback: unknown;
  strengths: unknown;
  improvements: unknown;
  next_steps: unknown;
  raw_output: unknown;
};

type ClientSessionQuestionRow = {
  id: string;
  sequence_no: number;
  prompt_snapshot: Record<string, unknown>;
  user_answers: unknown[] | Record<string, unknown> | null;
};

export class InsufficientTopicQuestionsError extends Error {
  constructor(topicId: string, requested: number, available: number) {
    super(`Chủ đề này chỉ có ${available} câu hỏi khả dụng; cần ${requested} câu.`);
    this.name = "InsufficientTopicQuestionsError";
    void topicId;
  }
}

export class QuickCheckUnavailableError extends Error {
  constructor() {
    super("Chủ đề này chưa có đủ ba câu hỏi phù hợp để kiểm tra nhanh. Hãy chọn chủ đề khác.");
    this.name = "QuickCheckUnavailableError";
  }
}

/** The database refused a guest: expired or purging (401), out of its three sessions (429), or not a Quick Check. */
export class GuestSessionError extends Error {
  constructor(readonly code: "GUEST_EXPIRED" | "GUEST_LIMIT" | "GUEST_NOT_ALLOWED") {
    super(code);
    this.name = "GuestSessionError";
  }
}

function sessionRpcError(error: { message?: string }): Error {
  const code = error.message?.trim();
  return code === "GUEST_EXPIRED" || code === "GUEST_LIMIT" || code === "GUEST_NOT_ALLOWED"
    ? new GuestSessionError(code)
    : Object.assign(new Error(error.message ?? "Practice session RPC failed."), error);
}

/** RPC owner arguments: exactly one of a user and a guest session. */
function ownerArgs(owner: SessionPrincipal) {
  return owner.kind === "user"
    ? { p_user_id: owner.userId, p_guest_session_id: null }
    : { p_user_id: null, p_guest_session_id: owner.guestSessionId };
}

export type RegisteredAnswer = {
  id: string;
  status: string;
  idempotencyKey: string;
  storagePath: string;
  mimeType: string;
  durationMs: number;
  sizeBytes: number;
};

export type PracticeAnswerRegistration = {
  answerId: string;
  sessionId: string;
  sessionQuestionId: string;
  storagePath: string;
  mimeType: string;
  durationMs: number;
  sizeBytes: number;
  idempotencyKey: string;
};

const one = <T>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? value[0] ?? null : value ?? null);

/** Published IELTS sets with their clusters and questions, in the shape the selector takes. */
async function loadPublishedIeltsSets(): Promise<IeltsTestSetCandidate[]> {
  const { data, error } = await getSupabaseAdminClient()
    .from("ielts_test_sets")
    .select("id,code,ielts_test_set_groups(part,question_groups(id,questions(id,code,status,sequence_in_group,topic_id,question_types(code))))")
    .eq("status", "PUBLISHED");
  if (error) throw error;
  return (data ?? []).map((set: any) => ({
    id: set.id,
    code: set.code,
    groups: (set.ielts_test_set_groups ?? []).flatMap((link: any) => {
      const group = one<any>(link.question_groups);
      return group ? [{
        groupId: group.id,
        part: link.part,
        questions: (group.questions ?? []).map((question: any) => ({
          id: question.id,
          code: question.code,
          questionType: one<any>(question.question_types)?.code ?? "",
          status: question.status,
          sequence: question.sequence_in_group ?? null,
          topicId: question.topic_id ?? null,
        })),
      }] : [];
    }),
  }));
}

/** The learner's last ten IELTS test sets, most recent first. Guests have none. */
async function recentIeltsSetIds(owner: SessionPrincipal): Promise<string[]> {
  if (owner.kind !== "user") return [];
  const { data, error } = await getSupabaseAdminClient()
    .from("practice_sessions")
    .select("test_set_id")
    .eq("user_id", owner.userId)
    .eq("mode", "IELTS")
    .not("test_set_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(10);
  if (error) throw error;
  return (data ?? []).map((row: { test_set_id: string }) => row.test_set_id);
}

export async function createPracticeSession(owner: SessionPrincipal) {
  const [sets, recentSetIds] = await Promise.all([loadPublishedIeltsSets(), recentIeltsSetIds(owner)]);
  const selected = selectIeltsTestSetSession(sets, recentSetIds);
  const { data, error } = await getSupabaseAdminClient().rpc("create_ielts_practice_session", {
    p_token_hash: null,
    p_question_ids: selected.questions.map((question) => question.id),
    ...ownerArgs(owner),
    p_test_set_id: selected.testSetId,
  });
  if (error) throw sessionRpcError(error);
  const rows = data as RpcRow[];
  if (!rows?.length) throw new Error("Unable to create practice session.");
  return { sessionId: rows[0].session_id, questions: rows.map(mapQuestion) };
}

export async function createGeneralPracticeSession(
  owner: SessionPrincipal,
  topicId: string,
  questionCount: number = DEFAULT_PRACTICE_QUESTION_COUNT,
  sessionKind?: "QUICK_CHECK",
) {
  const { candidates, recentQuestionIds } = await getGeneralQuestionCandidates(owner.kind === "user" ? owner.userId : null, topicId);
  let selected;
  try {
    selected = sessionKind === "QUICK_CHECK"
      ? selectQuickCheckQuestions(candidates)
      : selectGeneralQuestions(candidates, recentQuestionIds, questionCount);
  } catch {
    if (sessionKind === "QUICK_CHECK") throw new QuickCheckUnavailableError();
    throw new InsufficientTopicQuestionsError(topicId, questionCount, candidates.length);
  }
  const { data, error } = await getSupabaseAdminClient().rpc("create_general_practice_session", {
    ...ownerArgs(owner),
    p_topic_id: topicId,
    p_question_ids: selected.map((question) => question.id),
    ...(sessionKind ? { p_session_kind: sessionKind } : {}),
  });
  if (error) throw sessionRpcError(error);

  const rows = data as RpcRow[];
  if (!rows?.length) throw new Error("Unable to create General practice session.");
  const questions = rows.map(mapQuestion);
  const topic = questions[0]?.topic;
  if (!topic) throw new Error("General practice session is missing its topic snapshot.");
  return { sessionId: rows[0].session_id, topic, questions };
}

function mapQuestion(row: RpcRow): SessionQuestion {
  const p = row.prompt_snapshot as any;
  return { sessionQuestionId: row.session_question_id, sequenceNo: row.sequence_no, id: p.id, code: p.code,
    promptText: p.prompt_text, instructionText: p.instruction_text, prepSeconds: p.prep_seconds,
    answerSeconds: p.answer_seconds, questionType: p.question_type, topic: p.topic,
    promptItems: (p.prompt_items || []).map((i: any) => ({ content: i.content, sequenceNo: i.sequence_no })) };
}

export async function authorizeSession(
  sessionId: string,
  principal: SessionPrincipal,
): Promise<AuthorizedSession | null> {
  const { data, error } = await getSupabaseAdminClient()
    .from("practice_sessions")
    .select("id,status,mode,user_id,guest_session_id,question_count,topic_id,difficulty_level,session_kind")
    .eq("id", sessionId)
    .maybeSingle();
  if (error) throw error;
  const session = data as SessionRow | null;
  if (!session || !authorizeSessionRecord(session, principal)) return null;
  return {
    id: session.id,
    status: session.status,
    mode: session.mode,
    userId: session.user_id,
    guestSessionId: session.guest_session_id,
    questionCount: session.question_count,
    topicId: session.topic_id,
    difficulty: session.difficulty_level,
    ...(session.session_kind === "QUICK_CHECK" ? { sessionKind: "QUICK_CHECK" as const } : {}),
  };
}

export async function getClientPracticeSession(
  session: AuthorizedSession,
): Promise<ClientPracticeSession> {
  const { data, error } = await getSupabaseAdminClient()
    .from("session_questions")
    .select("id,sequence_no,prompt_snapshot,user_answers(id)")
    .eq("session_id", session.id)
    .order("sequence_no");
  if (error) throw error;
  return mapClientPracticeSession(session, (data ?? []) as ClientSessionQuestionRow[]);
}

export function mapClientPracticeSession(
  session: AuthorizedSession,
  data: readonly ClientSessionQuestionRow[],
): ClientPracticeSession {
  const rows = [...data].sort((left, right) => left.sequence_no - right.sequence_no);
  const questions = rows.map((row) => mapQuestion({
    session_id: session.id,
    session_question_id: row.id,
    sequence_no: row.sequence_no,
    prompt_snapshot: row.prompt_snapshot,
  }));
  const firstUnanswered = rows.findIndex((row) => (
    row.user_answers === null
    || (Array.isArray(row.user_answers) && row.user_answers.length === 0)
  ));
  return {
    sessionId: session.id,
    mode: session.mode,
    status: session.status,
    questions,
    currentQuestionIndex: firstUnanswered === -1 ? questions.length : firstUnanswered,
    topic: questions[0]?.topic ?? null,
    ...(session.sessionKind ? { sessionKind: session.sessionKind } : {}),
  };
}

export async function questionBelongsToSession(sessionId: string, sessionQuestionId: string) {
  const { data, error } = await getSupabaseAdminClient().from("session_questions").select("id,sequence_no,prompt_snapshot").eq("id",sessionQuestionId).eq("session_id",sessionId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function getSessionStatus(sessionId: string): Promise<SessionStatus> {
  const db=getSupabaseAdminClient();
  const [{data:session,error:se},{data:questions,error:qe},{data:assessment},{data:job}] = await Promise.all([
    db.from("practice_sessions").select("id,status,question_count").eq("id",sessionId).single(),
    db.from("session_questions").select("id,sequence_no,user_answers(status)").eq("session_id",sessionId).order("sequence_no"),
    db.from("session_assessments").select("id").eq("session_id",sessionId).maybeSingle(),
    db.from("processing_jobs").select("status").eq("session_id",sessionId).eq("job_type","ASSESSMENT").maybeSingle(),
  ]);
  if(se) throw se; if(qe) throw qe;
  const answers=(questions||[]).map((q:any)=>{const answer=Array.isArray(q.user_answers)?q.user_answers[0]:q.user_answers;return {sessionQuestionId:q.id,sequenceNo:q.sequence_no,status:answer?.status||"PENDING"};});
  const completed=answers.filter(a=>a.status==="TRANSCRIBED").length, failed=answers.filter(a=>a.status==="FAILED").length;
  const assessmentStatus = assessment ? "COMPLETED" : (job?.status || "WAITING") as SessionStatus["assessmentStatus"];
  return {sessionId,status:session.status,completed,failed,total:session.question_count,assessmentStatus,answers};
}

export async function getAssessment(sessionId:string, mode: PracticeMode, sessionKind?: "QUICK_CHECK"):Promise<PracticeResult|null>{
  const {data,error}=await getSupabaseAdminClient().from("session_assessments").select("assessment_mode,estimated_band,overall_feedback,strengths,improvements,next_steps,raw_output").eq("session_id",sessionId).maybeSingle();
  if(error) throw error; if(!data) return null;
  const pronunciation = mode === "GENERAL" && sessionKind !== "QUICK_CHECK"
    ? await getSpeakingPronunciationFeedback(sessionId)
    : undefined;
  return mapAssessmentRow(mode, data as AssessmentRow, pronunciation, sessionKind);
}

export function mapAssessmentRow(
  mode: PracticeMode,
  data: AssessmentRow,
  pronunciation: SpeakingPronunciationFeedback = mapSpeakingPronunciationFeedback([]),
  sessionKind?: "QUICK_CHECK",
): PracticeResult {
  if (data.assessment_mode !== mode) {
    throw new Error("Assessment mode does not match session mode.");
  }
  if (sessionKind === "QUICK_CHECK") {
    const parsed = parseQuickCheckOutput(data.raw_output);
    if (mode !== "GENERAL" || data.estimated_band !== null) throw new Error("Invalid Quick Check assessment mode.");
    assertStoredAssessmentColumns(data, { overall_feedback: parsed.feedback, strengths: [], improvements: [], next_steps: [] });
    return {
      mode: "GENERAL", overallFeedback: parsed.feedback,
      strengths: [], improvements: [], nextSteps: [], criteria: null,
      usefulPhrase: "", recommendationTags: [], pronunciation: mapSpeakingPronunciationFeedback([]),
      quickCheck: { estimatedCefr: parsed.estimated_cefr, feedback: parsed.feedback, recommendation: parsed.recommendation },
    };
  }
  if (mode === "IELTS") {
    const parsed = parseAssessmentOutput(data.raw_output);
    assertStoredAssessmentColumns(data, parsed);
    if (data.estimated_band !== parsed.estimated_band) {
      throw new Error("Stored IELTS assessment does not match validated output.");
    }
    return {
      mode,
      estimatedBand: parsed.estimated_band,
      overallFeedback: parsed.overall_feedback,
      strengths: parsed.strengths,
      improvements: parsed.improvements,
      nextSteps: parsed.next_steps,
      criteria: mapCriteria(parsed.criteria),
    };
  }
  const parsed = parseGeneralAssessmentOutput(data.raw_output);
  assertStoredAssessmentColumns(data, parsed);
  if (data.estimated_band !== null) {
    throw new Error("Stored General assessment unexpectedly contains an IELTS band.");
  }
  return {
    mode,
    overallFeedback: parsed.overall_feedback,
    strengths: parsed.strengths,
    improvements: parsed.improvements,
    nextSteps: parsed.next_steps,
    criteria: mapCriteria(parsed.criteria),
    usefulPhrase: parsed.useful_phrase,
    recommendationTags: parsed.recommendation_tags,
    pronunciation,
  };
}

async function getSpeakingPronunciationFeedback(
  sessionId: string,
): Promise<SpeakingPronunciationFeedback> {
  const { data, error } = await getSupabaseAdminClient()
    .from("session_questions")
    .select("sequence_no,user_answers(transcripts(provider_metadata))")
    .eq("session_id", sessionId)
    .order("sequence_no", { ascending: true });
  if (error) {
    console.warn("Unable to load supplemental speaking pronunciation feedback.");
    return mapSpeakingPronunciationFeedback([]);
  }

  const metadata = (data ?? []).map((row: any) => {
    // The schema permits one answer per question and one transcript per answer.
    // Preserve a slot for questions without metadata so coverage stays honest.
    const answer = Array.isArray(row.user_answers) ? row.user_answers[0] : row.user_answers;
    const transcript = Array.isArray(answer?.transcripts) ? answer.transcripts[0] : answer?.transcripts;
    return transcript?.provider_metadata;
  });
  return mapSpeakingPronunciationFeedback(metadata, (data ?? []).length);
}

function assertStoredAssessmentColumns(
  data: AssessmentRow,
  parsed: {
    overall_feedback: string;
    strengths: string[];
    improvements: string[];
    next_steps: string[];
  },
): void {
  if (
    data.overall_feedback !== parsed.overall_feedback
    || !sameStringList(data.strengths, parsed.strengths)
    || !sameStringList(data.improvements, parsed.improvements)
    || !sameStringList(data.next_steps, parsed.next_steps)
  ) {
    throw new Error("Stored assessment columns do not match validated output.");
  }
}

function sameStringList(value: unknown, expected: readonly string[]): boolean {
  return Array.isArray(value)
    && value.length === expected.length
    && value.every((item, index) => item === expected[index]);
}

function mapCriteria(criteria: {
  fluency_coherence: CriterionFeedback;
  lexical_resource: CriterionFeedback;
  grammatical_range_accuracy: CriterionFeedback;
}) {
  return {
    fluencyCoherence: mapCriterion(criteria.fluency_coherence),
    lexicalResource: mapCriterion(criteria.lexical_resource),
    grammaticalRangeAccuracy: mapCriterion(criteria.grammatical_range_accuracy),
  };
}

type GeneralResultExperienceInput = {
  session: AuthorizedSession;
  now: Date;
  profile: { level: LearnerLevel; timezone: string };
  goal: { daily_answer_target: number };
  daily: { completed_answers: number; daily_answer_target?: number | null; goal_achieved_at: string | null } | null;
  streak: {
    current_streak: number;
    longest_streak: number;
    last_goal_achieved_date: string | null;
  } | null;
  totalXp: number;
  sessionXp: Array<{ amount: number }>;
  topics: TopicSummary[];
  /** Recurring weak skills from the learner's weakness profile (`topicWeaknessTags`). */
  weaknessTags: readonly string[];
};

export function mapGeneralResultExperience(
  input: GeneralResultExperienceInput,
): GeneralResultExperience {
  const localDate = learnerLocalDate(input.now, input.profile.timezone);
  const totalXp = input.totalXp;
  const sessionXp = input.sessionXp.reduce((sum, event) => sum + Number(event.amount), 0);
  const currentTopic = input.topics.find((topic) => topic.id === input.session.topicId);
  const recommendations = rankTopicRecommendations(
    { level: input.profile.level },
    input.topics.map((topic) => ({
      slug: topic.slug,
      levels: topic.levels.map((item) => item.level),
      lastPracticedAt: topic.lastPracticedAt,
      tags: recommendationTagsForTopic(topic.slug),
    })),
    currentTopic ? [{ topicSlug: currentTopic.slug, completedAt: input.now.toISOString() }] : [],
    input.weaknessTags,
  );
  const recommendation = recommendations[0];
  const nextTopic = recommendation
    ? input.topics.find((topic) => topic.slug === recommendation.topicSlug)
    : undefined;
  const storedStreak = input.streak ?? {
    current_streak: 0,
    longest_streak: 0,
    last_goal_achieved_date: null,
  };

  return {
    rewards: { sessionXp, totalXp, level: levelFromXp(totalXp) },
    dailyGoal: {
      completed: Number(input.daily?.completed_answers ?? 0),
      target: Number(input.daily?.daily_answer_target ?? input.goal.daily_answer_target),
      achieved: input.daily?.goal_achieved_at != null,
    },
    streak: {
      current: effectiveCurrentStreak({
        current: Number(storedStreak.current_streak),
        longest: Number(storedStreak.longest_streak),
        lastAchievedDate: storedStreak.last_goal_achieved_date,
      }, localDate),
      longest: Number(storedStreak.longest_streak),
    },
    nextTopic: recommendation && nextTopic ? {
      slug: recommendation.topicSlug,
      name: nextTopic.name,
      level: recommendation.level,
      reason: recommendation.reason,
    } : null,
  };
}

/** Rewards, goal, streak and next topic around a General result. Needs only the session, so callers may start it alongside the assessment read. */
export async function getGeneralResultExperience(session: AuthorizedSession): Promise<GeneralResultExperience | null> {
  if (!session.userId || session.mode !== "GENERAL" || session.sessionKind === "QUICK_CHECK") return null;
  const db = getSupabaseAdminClient();
  const [profileResult, goalResult, streakResult, totalXpResult, sessionXpResult, topics] = await Promise.all([
    db.from("profiles").select("level,current_level,timezone").eq("user_id", session.userId).maybeSingle(),
    db.from("learning_goals").select("daily_answer_target").eq("user_id", session.userId).maybeSingle(),
    db.from("user_streaks").select("current_streak,longest_streak,last_goal_achieved_date").eq("user_id", session.userId).maybeSingle(),
    db.rpc("get_learner_xp_total", { p_user_id: session.userId }),
    db.from("xp_events").select("amount").eq("user_id", session.userId).eq("session_id", session.id),
    getAvailableTopics(session.userId),
  ]);
  if (profileResult.error || goalResult.error || streakResult.error || totalXpResult.error || sessionXpResult.error) {
    throw new Error("Unable to load General result progress.");
  }
  const profile = profileResult.data;
  const goal = goalResult.data;
  if (!profile || !goal) throw new Error("Learner progress is unavailable.");
  const totalXp = Number(totalXpResult.data ?? 0);
  if (!Number.isFinite(totalXp) || totalXp < 0) throw new Error("Unable to load General result progress.");
  const now = new Date();
  const localDate = learnerLocalDate(now, profile.timezone);
  // Today's progress needs only the timezone, so it loads alongside the weakness profile.
  const [weaknessResult, { data: daily, error: dailyError }] = await Promise.all([
    loadLearnerWeakness(db, session.userId, {
      referenceLevel: referenceLevelOf({ current_level: profile.current_level as CefrLevel | null, level: profile.level as LearnerLevel }),
    }).then((value) => ({ value }), () => null),
    db
      .from("daily_progress")
      .select("completed_answers,daily_answer_target,goal_achieved_at")
      .eq("user_id", session.userId)
      .eq("local_date", localDate)
      .maybeSingle(),
  ]);
  if (!weaknessResult) throw new Error("Unable to load General result progress.");
  const weakness: LearnerWeakness = weaknessResult.value;
  if (dailyError) throw new Error("Unable to load daily progress.");

  return mapGeneralResultExperience({
    session,
    now,
    profile: { level: profile.level as LearnerLevel, timezone: profile.timezone },
    goal,
    daily,
    streak: streakResult.data,
    totalXp,
    sessionXp: sessionXpResult.data ?? [],
    topics,
    weaknessTags: topicWeaknessTags(weakness.profile),
  });
}

function mapCriterion(value:unknown):CriterionFeedback{
  if(typeof value==="string")return {summary:value,example:null};
  const item=value as any;
  return {summary:item.summary,example:item.example||null,...(isCriterionLevel(item.level)?{level:item.level}:{})};
}

export async function getAnswerReview(sessionId:string){
  const {data,error}=await getSupabaseAdminClient().from("session_questions").select("id,sequence_no,prompt_snapshot,user_answers!inner(id,transcripts!inner(text))").eq("session_id",sessionId).order("sequence_no");
  if(error) throw error; return mapReviewRows(sessionId,data||[]);
}

export async function findAnswerAudio(sessionId:string,answerId:string){
  const {data,error}=await getSupabaseAdminClient().from("user_answers").select("id,storage_bucket,storage_path,mime_type,session_questions!inner(session_id)").eq("id",answerId).eq("session_questions.session_id",sessionId).maybeSingle();
  if(error) throw error; if(!data) return null;
  return {answerId:data.id,bucket:data.storage_bucket,path:data.storage_path,mimeType:data.mime_type};
}

export async function findRegisteredAnswer(sessionQuestionId: string): Promise<RegisteredAnswer | null> {
  const { data, error } = await getSupabaseAdminClient()
    .from("user_answers")
    .select("id,status,idempotency_key,storage_path,mime_type,duration_ms,size_bytes")
    .eq("session_question_id", sessionQuestionId)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    status: data.status,
    idempotencyKey: data.idempotency_key,
    storagePath: data.storage_path,
    mimeType: data.mime_type,
    durationMs: data.duration_ms,
    sizeBytes: data.size_bytes,
  };
}

export async function registerPracticeAnswer(input: PracticeAnswerRegistration) {
  const { data, error } = await getSupabaseAdminClient().rpc("register_practice_answer", {
    p_answer_id: input.answerId,
    p_session_id: input.sessionId,
    p_session_question_id: input.sessionQuestionId,
    p_storage_path: input.storagePath,
    p_mime_type: input.mimeType,
    p_duration_ms: input.durationMs,
    p_size_bytes: input.sizeBytes,
    p_idempotency_key: input.idempotencyKey,
  });
  if (error) throw error;
  const row = data?.[0];
  if (!row) throw new Error("Unable to register practice answer.");
  return {
    answerId: row.answer_id as string,
    status: row.answer_status as string,
    sequenceNo: row.sequence_no as number,
  };
}

export async function recordAnswerProgress(answerId: string): Promise<void> {
  const { error } = await getSupabaseAdminClient().rpc("record_answer_progress", {
    p_answer_id: answerId,
  });
  if (error) throw error;
}
