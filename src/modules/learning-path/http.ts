import "server-only";
import { NextResponse } from "next/server";
import { getRequestUser } from "../../lib/supabase/auth-server";
import { cefrLevels, dailyGoalMinutes, type CefrLevel } from "../profile/types";
import { roadmapGoalCodes, speakingReviewTags, type RoadmapGoalCode, type SpeakingReviewTag } from "./catalog/types";
import { RoadmapError } from "./errors";
import type { RoadmapSettings } from "./types";
import type { VocabAnswers } from "./vocab-practice";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const activityIdPattern = /^[A-Z0-9_]{1,80}$/;

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new RoadmapError("INVALID_INPUT");
  return value as Record<string, unknown>;
}
function uuid(value: unknown): string {
  if (typeof value !== "string" || !uuidPattern.test(value)) throw new RoadmapError("INVALID_INPUT");
  return value.toLowerCase();
}
function minutes(value: unknown): number {
  if (!dailyGoalMinutes.includes(value as (typeof dailyGoalMinutes)[number])) throw new RoadmapError("INVALID_INPUT");
  return value as number;
}
function revision(value: unknown): number {
  if (!Number.isInteger(value) || (value as number) < 1) throw new RoadmapError("INVALID_INPUT");
  return value as number;
}

export function readSettings(value: unknown): RoadmapSettings {
  const body = record(value);
  if (!roadmapGoalCodes.includes(body.goalCode as RoadmapGoalCode) || !cefrLevels.includes(body.contentLevel as CefrLevel)) {
    throw new RoadmapError("INVALID_INPUT", "Mục tiêu hoặc mức nội dung chưa hợp lệ.");
  }
  return { goalCode: body.goalCode as RoadmapGoalCode, contentLevel: body.contentLevel as CefrLevel, minutesPerDay: minutes(body.minutesPerDay) };
}

export function readConfirm(value: unknown) {
  const body = record(value);
  return {
    ...readSettings(body),
    requestId: uuid(body.requestId),
    expectedRevision: body.expectedRevision === undefined || body.expectedRevision === null ? null : revision(body.expectedRevision),
  };
}

export function readMinutesUpdate(value: unknown) {
  const body = record(value);
  return { minutesPerDay: minutes(body.minutesPerDay), expectedRevision: revision(body.expectedRevision) };
}

export function readActivityId(value: string): string {
  if (!activityIdPattern.test(value)) throw new RoadmapError("NOT_FOUND");
  return value;
}

function readAnswers(value: unknown): VocabAnswers {
  const entries = Object.entries(record(value));
  if (entries.length === 0 || entries.length > 30) throw new RoadmapError("INVALID_INPUT");
  for (const [word, choice] of entries) {
    if (word.length > 80 || typeof choice !== "string" || choice.length > 80) throw new RoadmapError("INVALID_INPUT");
  }
  return Object.fromEntries(entries) as VocabAnswers;
}

/** "Đã học" body: the step, plus the vocabulary answer sheet (word → chosen word) for VOCAB. */
export function readAcknowledge(value: unknown): { stepId: string; answers?: VocabAnswers } {
  const body = record(value);
  if (body.answers === undefined) return { stepId: uuid(body.stepId) };
  return { stepId: uuid(body.stepId), answers: readAnswers(body.answers) };
}

/** "Mình đã ôn xong" body: the step, the activity, the graded session the suggestion came from, and VOCAB answers. */
export function readReview(value: unknown): { stepId: string; activityId: string; sourceSessionId: string; answers?: VocabAnswers } {
  const body = record(value);
  if (typeof body.activityId !== "string" || !activityIdPattern.test(body.activityId)) throw new RoadmapError("INVALID_INPUT");
  const base = { stepId: uuid(body.stepId), activityId: body.activityId, sourceSessionId: uuid(body.sourceSessionId) };
  return body.answers === undefined ? base : { ...base, answers: readAnswers(body.answers) };
}

/** "Luyện các từ này" body: the step whose pronunciation review to practise; the server derives the words. */
export function readPronunciationReview(value: unknown): { stepId: string } {
  return { stepId: uuid(record(value).stepId) };
}

/** Launch body; `review` launches a new session for a review suggestion (its graded source session and skill tag). */
export function readLaunch(value: unknown) {
  const body = record(value);
  if (body.repeat !== undefined && typeof body.repeat !== "boolean") throw new RoadmapError("INVALID_INPUT");
  const launch = { stepId: uuid(body.stepId), requestId: uuid(body.requestId), repeat: body.repeat === true };
  if (body.review === undefined) return launch;
  const review = record(body.review);
  if (!speakingReviewTags.includes(review.tag as SpeakingReviewTag)) throw new RoadmapError("INVALID_INPUT");
  return { ...launch, review: { sourceSessionId: uuid(review.sourceSessionId), tag: review.tag as SpeakingReviewTag } };
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new RoadmapError("INVALID_INPUT");
  }
}

/** Signed-in learners only (a locked account reads as signed out). Errors are `{ error, code }`; unknown ones stay generic. */
export async function roadmapRequest(work: (userId: string) => Promise<unknown>, status = 200) {
  try {
    const user = await getRequestUser();
    if (!user) throw new RoadmapError("UNAUTHENTICATED");
    return NextResponse.json(await work(user.id), { status, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const known = error instanceof RoadmapError;
    if (!known) console.error("Learning path request failed", error);
    return NextResponse.json(
      { error: known ? error.message : "Không thể xử lý yêu cầu. Hãy thử lại.", code: known ? error.code : "INTERNAL_ERROR" },
      { status: known ? error.status : 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
