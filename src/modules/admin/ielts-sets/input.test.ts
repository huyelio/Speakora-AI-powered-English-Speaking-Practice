import { describe, expect, it } from "vitest";
import { AdminError } from "../errors";
import { ieltsSetChecklist, readCreateIeltsSet, readIeltsSetStatus, readUpdateIeltsSet, toIeltsSetRpcFields } from "./input";

const topic = "6f2d4b9e-1c3a-4d5e-8f70-123456789abc";
const group = "7a2d4b9e-1c3a-4d5e-8f70-123456789abc";
const otherGroup = "8b2d4b9e-1c3a-4d5e-8f70-123456789abc";

const newCueCard = {
  new: {
    topicId: topic,
    cueCard: { prompt: " Describe a useful app. ", bullets: ["what it is", "", "explain why"] },
    part3: [{ topicId: topic, questions: ["Why do apps matter?", " ", "Will apps replace shops?"] }],
  },
};

function fieldsOf(run: () => unknown): Record<string, string> {
  try {
    run();
  } catch (error) {
    if (error instanceof AdminError) return (error.details as { fields: Record<string, string> }).fields;
    throw error;
  }
  throw new Error("expected an AdminError");
}

describe("readCreateIeltsSet", () => {
  it("normalizes code and lines and maps to the RPC payload", () => {
    const input = readCreateIeltsSet({
      code: "ielts_t06", title: " T06 ", status: "published",
      part1: [{ groupId: group.toUpperCase() }, { new: { topicId: topic, questions: ["Q1?", "", "Q2?"] } }],
      part23: newCueCard,
    });
    expect(input).toMatchObject({ code: "IELTS_T06", title: "T06", status: "PUBLISHED" });
    expect(toIeltsSetRpcFields(input)).toEqual({
      code: "IELTS_T06", status: "PUBLISHED", title: "T06",
      part1: [{ group_id: group }, { new: { topic_id: topic, questions: ["Q1?", "Q2?"] } }],
      part23: { new: { topic_id: topic, cue_card: { prompt: "Describe a useful app.", bullets: ["what it is", "explain why"] }, part3: [{ topic_id: topic, questions: ["Why do apps matter?", "Will apps replace shops?"] }] } },
    });
  });

  it("reports each invalid field", () => {
    const fields = fieldsOf(() => readCreateIeltsSet({
      code: "T06", title: "",
      part1: [{ new: { topicId: "x", questions: ["only one?"] } }],
      part23: { new: { topicId: topic, cueCard: { prompt: "", bullets: Array(7).fill("b") }, part3: [{ topicId: topic, questions: ["one?"] }] } },
    }));
    expect(Object.keys(fields).sort()).toEqual(["code", "part1.0.questions", "part1.0.topicId", "part23.bullets", "part23.part3", "part23.prompt", "title"]);
  });

  it("refuses an empty or repeated Part 1 list and a missing cue card cluster", () => {
    expect(fieldsOf(() => readCreateIeltsSet({ code: "IELTS_X", title: "X", part1: [], part23: { groupId: group } }))).toHaveProperty("part1");
    expect(fieldsOf(() => readCreateIeltsSet({ code: "IELTS_X", title: "X", part1: [{ groupId: group }, { groupId: group }], part23: { groupId: otherGroup } }))).toHaveProperty("part1");
    expect(fieldsOf(() => readCreateIeltsSet({ code: "IELTS_X", title: "X", part1: [{ groupId: group }], part23: {} }))).toHaveProperty("part23");
  });
});

describe("readUpdateIeltsSet and status", () => {
  it("needs the version and accepts only publish or hide", () => {
    expect(fieldsOf(() => readUpdateIeltsSet({ title: "X", part1: [{ groupId: group }], part23: { groupId: otherGroup } }))).toHaveProperty("expectedVersion");
    expect(readUpdateIeltsSet({ title: "X", part1: [{ groupId: group }], part23: { groupId: otherGroup }, expectedVersion: 3 }).expectedVersion).toBe(3);
    expect(readIeltsSetStatus({ status: "archived" })).toBe("ARCHIVED");
    expect(() => readIeltsSetStatus({ status: "DRAFT" })).toThrow(AdminError);
  });
});

describe("ieltsSetChecklist", () => {
  it("mirrors the publish rule and ignores archived questions", () => {
    const q = (type: string, status = "REVIEW") => ({ type, status });
    expect(ieltsSetChecklist([
      { part: "PART_1", questions: [q("IELTS_PART_1"), q("IELTS_PART_1")] },
      { part: "PART_2_3", questions: [q("IELTS_PART_2_CUE_CARD"), q("IELTS_PART_3"), q("IELTS_PART_3", "ARCHIVED")] },
    ])).toEqual({ part1: true, cueCard: true, part3: false });
    expect(ieltsSetChecklist([{ part: "PART_1", questions: [q("IELTS_PART_1")] }])).toEqual({ part1: false, cueCard: false, part3: false });
  });
});
