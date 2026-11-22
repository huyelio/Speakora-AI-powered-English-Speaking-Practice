import type { ActivityType, CatalogActivity } from "./catalog/types";

export type ActivityStatus = "NOT_STARTED" | "IN_PROGRESS" | "DONE";
export type StepStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED";
export type AssessmentStatus = "WAITING_ASSESSMENT" | "ASSESSMENT_AVAILABLE" | "ASSESSMENT_FAILED" | null;
export type PageState = "EMPTY" | "READY" | "ALL_STEPS_DONE";

/** A saved completion. Only DONE is stored; the other states are derived. */
export type Completion = {
  activityId: string;
  activityVersion: number;
  completionSource: "ACKNOWLEDGED" | "SOURCE_SESSION";
  completedAt: string;
};

/** A roadmap launch and the current state of the practice session bound to it. */
export type LaunchState = {
  launchId: string;
  stepId: string;
  activityId: string;
  activityVersion: number;
  sessionId: string;
  sessionStatus: "IN_PROGRESS" | "PROCESSING" | "COMPLETED" | "FAILED";
  hasAssessment: boolean;
  recommendationTags: string[];
  createdAt: string;
  /** REVIEW launches are new sessions for a review suggestion; they never stand for the activity's own state. */
  purpose?: "INITIAL" | "REPEAT" | "REVIEW";
  reviewSourceSessionId?: string | null;
};

export type ActivityView = {
  activity: CatalogActivity;
  status: ActivityStatus;
  /** False for PRONUNCIATION and ROLEPLAY: they only navigate, so they never count. */
  tracked: boolean;
  completionSource: Completion["completionSource"] | null;
  completedAt: string | null;
  assessmentStatus: AssessmentStatus;
  /** Latest session launched for this activity version, for "Tiếp tục" or "Xem phản hồi". */
  latestSessionId: string | null;
};

const trackedTypes: readonly ActivityType[] = ["VOCAB", "GRAMMAR_TIP", "SPEAKING"];

/** Latest launch first; ties broken by launch id so the choice is stable. */
export function latestLaunch(launches: readonly LaunchState[], activityId: string, activityVersion: number): LaunchState | null {
  return launches
    .filter((launch) => launch.activityId === activityId && launch.activityVersion === activityVersion)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.launchId.localeCompare(left.launchId))[0] ?? null;
}

function assessmentStatus(launch: LaunchState | null): AssessmentStatus {
  if (!launch) return null;
  if (launch.sessionStatus === "FAILED") return "ASSESSMENT_FAILED";
  if (launch.sessionStatus === "COMPLETED" && launch.hasAssessment) return "ASSESSMENT_AVAILABLE";
  if (launch.sessionStatus === "PROCESSING" || launch.sessionStatus === "COMPLETED") return "WAITING_ASSESSMENT";
  return null;
}

/**
 * A completion counts only for the same activity id and version (spec §7.6). SPEAKING is IN_PROGRESS once launched
 * and DONE only after the server-side sync recorded a valid session; a submitted or graded session alone never is.
 */
export function deriveActivityView(activity: CatalogActivity, completions: readonly Completion[], launches: readonly LaunchState[]): ActivityView {
  const tracked = trackedTypes.includes(activity.type);
  const completion = tracked
    ? completions.find((entry) => entry.activityId === activity.id && entry.activityVersion === activity.version) ?? null
    : null;
  const launch = activity.type === "SPEAKING" ? latestLaunch(launches.filter((entry) => entry.purpose !== "REVIEW"), activity.id, activity.version) : null;
  return {
    activity,
    tracked,
    status: completion ? "DONE" : launch ? "IN_PROGRESS" : "NOT_STARTED",
    completionSource: completion?.completionSource ?? null,
    completedAt: completion?.completedAt ?? null,
    assessmentStatus: assessmentStatus(launch),
    latestSessionId: launch?.sessionId ?? null,
  };
}

/** COMPLETED means every required activity is done: "Hoàn thành bước học", never a level or mastery claim. */
export function deriveStepStatus(views: readonly ActivityView[]): StepStatus {
  const required = views.filter((view) => view.activity.required);
  if (required.length > 0 && required.every((view) => view.status === "DONE")) return "COMPLETED";
  return views.some((view) => view.status !== "NOT_STARTED") ? "IN_PROGRESS" : "NOT_STARTED";
}

/**
 * The step being learned: the earliest one not completed. Work done ahead on a later step is kept (steps are not
 * locked, spec LP-09) but never moves the current step past unfinished earlier ones.
 */
export function currentStepIndex(statuses: readonly StepStatus[]): number | null {
  const index = statuses.findIndex((status) => status !== "COMPLETED");
  return index >= 0 ? index : null;
}

export function derivePageState(hasRoadmap: boolean, statuses: readonly StepStatus[]): PageState {
  if (!hasRoadmap) return "EMPTY";
  return statuses.length > 0 && statuses.every((status) => status === "COMPLETED") ? "ALL_STEPS_DONE" : "READY";
}
