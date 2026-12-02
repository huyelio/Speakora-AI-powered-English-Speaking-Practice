// Picks the five questions of an IELTS session from one published test set (docs/architecture/ielts-test-sets.md).
// Pure: the repository loads the sets and the learner's recent set ids.

export const IELTS_PART_TYPES = {
  part1: "IELTS_PART_1",
  part2: "IELTS_PART_2_CUE_CARD",
  part3: "IELTS_PART_3",
} as const;

export type IeltsSetQuestion = {
  id: string;
  code: string;
  questionType: string;
  status: string;
  sequence: number | null;
  topicId: string | null;
};

export type IeltsSetGroup = { groupId: string; part: "PART_1" | "PART_2_3"; questions: IeltsSetQuestion[] };
export type IeltsTestSetCandidate = { id: string; code: string; groups: IeltsSetGroup[] };
export type IeltsSessionSelection = { testSetId: string; questions: IeltsSetQuestion[] };

export class IeltsTestSetUnavailableError extends Error {
  constructor() {
    super("Chưa có bộ đề IELTS nào sẵn sàng. Hãy thử lại sau.");
    this.name = "IeltsTestSetUnavailableError";
  }
}

type SetPlan = { set: IeltsTestSetCandidate; part1Groups: IeltsSetQuestion[][]; cueCard: IeltsSetQuestion; part3Pairs: IeltsSetQuestion[][] };

function inGroupOrder(questions: IeltsSetQuestion[]): IeltsSetQuestion[] {
  return [...questions].sort((a, b) => (a.sequence ?? Infinity) - (b.sequence ?? Infinity) || a.code.localeCompare(b.code));
}

function activeOfType(group: IeltsSetGroup, type: string): IeltsSetQuestion[] {
  return inGroupOrder(group.questions.filter((question) => question.status === "ACTIVE" && question.questionType === type));
}

/** Consecutive Part 3 pairs on one sub-topic, or any consecutive pair when the cluster has no such pair. */
function part3Pairs(questions: IeltsSetQuestion[]): IeltsSetQuestion[][] {
  const pairs = questions.slice(1).map((question, index) => [questions[index], question]);
  const sameTopic = pairs.filter(([first, second]) => first.topicId !== null && first.topicId === second.topicId);
  return sameTopic.length ? sameTopic : pairs;
}

function planOf(set: IeltsTestSetCandidate): SetPlan | null {
  const part1Groups = set.groups
    .filter((group) => group.part === "PART_1")
    .map((group) => activeOfType(group, IELTS_PART_TYPES.part1))
    .filter((questions) => questions.length >= 2);
  const cueCardGroups = set.groups.filter((group) => group.part === "PART_2_3");
  if (!part1Groups.length || cueCardGroups.length !== 1) return null;
  const cueCard = activeOfType(cueCardGroups[0], IELTS_PART_TYPES.part2)[0];
  const pairs = part3Pairs(activeOfType(cueCardGroups[0], IELTS_PART_TYPES.part3));
  return cueCard && pairs.length ? { set, part1Groups, cueCard, part3Pairs: pairs } : null;
}

function pick<T>(values: readonly T[], random: () => number): T {
  return values[Math.min(values.length - 1, Math.floor(random() * values.length))];
}

/**
 * One set the learner has not used recently (at random), else the least recently used one. Then two Part 1 questions
 * of one Part 1 cluster, the cue card, and a consecutive Part 3 pair of the cue card's cluster.
 * `recentSetIds` is most recent first.
 */
export function selectIeltsTestSetSession(
  sets: readonly IeltsTestSetCandidate[],
  recentSetIds: readonly string[],
  random: () => number = Math.random,
): IeltsSessionSelection {
  const plans = sets.map(planOf).filter((plan): plan is SetPlan => plan !== null);
  if (!plans.length) throw new IeltsTestSetUnavailableError();

  const fresh = plans.filter((plan) => !recentSetIds.includes(plan.set.id));
  const chosen = fresh.length
    ? pick(fresh, random)
    : plans.reduce((oldest, plan) => (recentSetIds.indexOf(plan.set.id) > recentSetIds.indexOf(oldest.set.id) ? plan : oldest));

  const part1Group = pick(chosen.part1Groups, random);
  const first = pick(part1Group, random);
  const second = pick(part1Group.filter((question) => question !== first), random);
  const part1 = inGroupOrder([first, second]);
  return { testSetId: chosen.set.id, questions: [...part1, chosen.cueCard, ...pick(chosen.part3Pairs, random)] };
}
