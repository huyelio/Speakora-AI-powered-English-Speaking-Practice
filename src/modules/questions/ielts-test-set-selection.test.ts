import { describe, expect, it } from "vitest";
import {
  IeltsTestSetUnavailableError,
  selectIeltsTestSetSession,
  type IeltsSetQuestion,
  type IeltsTestSetCandidate,
} from "./ielts-test-set-selection";

const q = (id: string, questionType: string, sequence: number, options: Partial<IeltsSetQuestion> = {}): IeltsSetQuestion => ({
  id, code: id.toUpperCase(), questionType, status: "ACTIVE", sequence, topicId: null, ...options,
});

function set(id: string, overrides: Partial<IeltsTestSetCandidate> = {}): IeltsTestSetCandidate {
  return {
    id,
    code: `IELTS_${id.toUpperCase()}`,
    groups: [
      { groupId: `${id}-p1-a`, part: "PART_1", questions: [q(`${id}-a1`, "IELTS_PART_1", 1), q(`${id}-a2`, "IELTS_PART_1", 2), q(`${id}-a3`, "IELTS_PART_1", 3)] },
      { groupId: `${id}-p1-b`, part: "PART_1", questions: [q(`${id}-b1`, "IELTS_PART_1", 1), q(`${id}-b2`, "IELTS_PART_1", 2)] },
      {
        groupId: `${id}-p23`,
        part: "PART_2_3",
        questions: [
          q(`${id}-cue`, "IELTS_PART_2_CUE_CARD", 1),
          q(`${id}-x1`, "IELTS_PART_3", 2, { topicId: "x" }),
          q(`${id}-x2`, "IELTS_PART_3", 3, { topicId: "x" }),
          q(`${id}-y1`, "IELTS_PART_3", 4, { topicId: "y" }),
          q(`${id}-y2`, "IELTS_PART_3", 5, { topicId: "y" }),
        ],
      },
    ],
    ...overrides,
  };
}

const ids = (selection: { questions: IeltsSetQuestion[] }) => selection.questions.map((question) => question.id);

describe("selectIeltsTestSetSession", () => {
  it("takes all five questions from one set: two Part 1 of one cluster, the cue card, a Part 3 pair", () => {
    const selection = selectIeltsTestSetSession([set("t1"), set("t2")], [], () => 0);
    expect(selection.testSetId).toBe("t1");
    expect(ids(selection)).toEqual(["t1-a1", "t1-a2", "t1-cue", "t1-x1", "t1-x2"]);
  });

  it("keeps the two Part 1 questions in one cluster and in cluster order", () => {
    for (const value of [0, 0.3, 0.6, 0.99]) {
      const [first, second] = selectIeltsTestSetSession([set("t1")], [], () => value).questions;
      expect(first.id.slice(0, 4)).toBe(second.id.slice(0, 4));
      expect(first.sequence!).toBeLessThan(second.sequence!);
    }
  });

  it("pairs consecutive Part 3 questions on one sub-topic, never across sub-topics", () => {
    for (const value of [0, 0.5, 0.99]) {
      const [, , , fourth, fifth] = selectIeltsTestSetSession([set("t1")], [], () => value).questions;
      expect(fourth.topicId).toBe(fifth.topicId);
      expect(fifth.sequence).toBe(fourth.sequence! + 1);
    }
  });

  it("prefers a set the learner has not used recently, else the least recently used one", () => {
    expect(selectIeltsTestSetSession([set("t1"), set("t2"), set("t3")], ["t1", "t3"], () => 0).testSetId).toBe("t2");
    expect(selectIeltsTestSetSession([set("t1"), set("t2"), set("t3")], ["t2", "t1", "t3"], () => 0).testSetId).toBe("t3");
  });

  it("skips sets that cannot fill a session from active questions", () => {
    const noCueCard = set("t1");
    noCueCard.groups[2].questions[0].status = "REVIEW";
    const thinPart1 = set("t2", {
      groups: [
        { groupId: "p1", part: "PART_1", questions: [q("only", "IELTS_PART_1", 1)] },
        set("t2").groups[2],
      ],
    });
    expect(selectIeltsTestSetSession([noCueCard, thinPart1, set("t3")], [], () => 0).testSetId).toBe("t3");
  });

  it("throws when no set is eligible", () => {
    expect(() => selectIeltsTestSetSession([], [], () => 0)).toThrow(IeltsTestSetUnavailableError);
  });
});
