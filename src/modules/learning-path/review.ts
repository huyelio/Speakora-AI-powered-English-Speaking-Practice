import { reviewSkillTags, type CatalogUnit, type ReviewSkillTag } from "./catalog/types";
import { normalizeWord, recurringWeakWords, type SkillObservation, type WeaknessProfile } from "../recommendations/weakness";
import { latestLaunch, type LaunchState } from "./step-status";

export type ReviewWord = { word: string; vocabularyItemId: string | null };

export type ReviewSuggestion = {
  stepId: string;
  targetActivityId: string;
  tag: ReviewSkillTag;
  sourceSessionId: string;
  /** PRONUNCIATION only: the weak words of the source session, the most recurring first (at most 5). */
  words?: ReviewWord[];
};

export type ReviewStep = { stepId: string; unit: CatalogUnit };
/** A review already done for a suggestion (report §3.6): it stays cleared, the original completion is untouched. */
export type ReviewDone = { sourceSessionId: string; targetActivityId: string };
/** The learner's weakness profile and the observations of each source session (`recommendations/weakness-repository.ts`). */
export type ReviewWeakness = { profile: WeaknessProfile; bySource: ReadonlyMap<string, readonly SkillObservation[]> };

export const MAX_REVIEW_WORDS = 5;

/** The activity a weak skill points to: the unit's `reviewMap`, or its PRONUNCIATION activity for PRONUNCIATION. */
function reviewTarget(unit: CatalogUnit, tag: ReviewSkillTag): string | undefined {
  return unit.reviewMap[tag] ?? (tag === "PRONUNCIATION" ? unit.activities.find((activity) => activity.type === "PRONUNCIATION")?.id : undefined);
}

/** The source session's weak words, the ones recurring across the learner's sources first. */
function reviewWords(observation: SkillObservation, profile: WeaknessProfile): ReviewWord[] {
  const recurring = recurringWeakWords(profile, Number.MAX_SAFE_INTEGER);
  const rank = new Map(recurring.map((entry, index) => [entry.word, index]));
  const ids = new Map(recurring.map((entry) => [entry.word, entry.vocabularyItemId]));
  return observation.evidence
    .flatMap((evidence) => evidence.kind === "WEAK_WORD" ? [{ word: evidence.word, key: normalizeWord(evidence.word) }] : [])
    .sort((left, right) => (rank.get(left.key) ?? Number.MAX_SAFE_INTEGER) - (rank.get(right.key) ?? Number.MAX_SAFE_INTEGER))
    .slice(0, MAX_REVIEW_WORDS)
    .map(({ word, key }) => ({ word, vocabularyItemId: ids.get(key) ?? null }));
}

/**
 * Review suggestions (report §3.4.3, §3.6): for each assigned step, the latest graded session launched from the
 * roadmap for its SPEAKING activity. A skill raises a review when it is weak in the learner's profile (recurring, at
 * least 2 of the latest 5 observations) and that session shows it too. A newer graded session without the weakness
 * clears the suggestion, and so does a review done for it. Free-practice sessions count toward the profile but never
 * raise a suggestion themselves. One suggestion per target activity.
 */
export function deriveReviewSuggestions(
  steps: readonly ReviewStep[],
  launches: readonly LaunchState[],
  done: readonly ReviewDone[] = [],
  weakness?: ReviewWeakness,
): ReviewSuggestion[] {
  if (!weakness) return [];
  const isDone = new Set(done.map((review) => `${review.sourceSessionId}:${review.targetActivityId}`));
  const suggestions: ReviewSuggestion[] = [];
  for (const { stepId, unit } of steps) {
    const graded = latestGradedSession(unit, launches);
    if (!graded) continue;
    const observations = weakness.bySource.get(graded.sessionId) ?? [];
    const seen = new Set<string>();
    for (const tag of reviewSkillTags) {
      const target = reviewTarget(unit, tag);
      const observation = observations.find((entry) => entry.skill === tag && entry.weak);
      if (!target || !observation || !weakness.profile[tag].weak || seen.has(target) || isDone.has(`${graded.sessionId}:${target}`)) continue;
      seen.add(target);
      suggestions.push({
        stepId, targetActivityId: target, tag, sourceSessionId: graded.sessionId,
        ...(tag === "PRONUNCIATION" ? { words: reviewWords(observation, weakness.profile) } : {}),
      });
    }
  }
  return suggestions;
}

/** The latest completed, graded session launched for the unit's SPEAKING activity (a REVIEW session counts too). */
export function latestGradedSession(unit: CatalogUnit, launches: readonly LaunchState[]): LaunchState | null {
  const speaking = unit.activities.find((activity) => activity.type === "SPEAKING");
  if (!speaking) return null;
  return launches
    .filter((launch) => launch.activityId === speaking.id && launch.activityVersion === speaking.version
      && launch.sessionStatus === "COMPLETED" && launch.hasAssessment)
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt) || right.launchId.localeCompare(left.launchId))[0] ?? null;
}

/** The latest session launched to review this suggestion, if any: a review in progress is resumed, not replaced. */
export function reviewLaunch(launches: readonly LaunchState[], suggestion: ReviewSuggestion, activityVersion: number): LaunchState | null {
  return latestLaunch(launches.filter((launch) => launch.purpose === "REVIEW" && launch.reviewSourceSessionId === suggestion.sourceSessionId),
    suggestion.targetActivityId, activityVersion);
}
