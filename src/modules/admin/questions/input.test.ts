import { describe, expect, it } from "vitest";
import { AdminError } from "../errors";
import { readCreateQuestion, readStatus, readUpdateQuestion, toRpcFields } from "./input";
import { pageRange, readQuestionFilters } from "./filters";

const typeId = "6f2d4b9e-1c3a-4d5e-8f70-123456789abc";
const modeId = "0b1c2d3e-4f50-4a6b-9c7d-8e9fa0b1c2d3";

function fieldsOf(run: () => unknown) {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(AdminError);
    return ((error as AdminError).details as { fields: Record<string, string> }).fields;
  }
  throw new Error("expected AdminError");
}

describe("readCreateQuestion", () => {
  it("normalises a valid question and drops blank prompt items", () => {
    const input = readCreateQuestion({
      modeId, code: "ielts_work_1", questionTypeId: typeId, topicId: "", promptText: "  Do you work? ",
      difficulty: "beginner", prepSeconds: "", answerSeconds: 45, replayLimit: null,
      promptItems: [{ itemType: "bullet", content: " what " }, { itemType: "BULLET", content: "  " }],
    });
    expect(input).toMatchObject({
      code: "IELTS_WORK_1", status: "DRAFT", topicId: null, promptText: "Do you work?", difficulty: "BEGINNER",
      prepSeconds: null, answerSeconds: 45, promptItems: [{ itemType: "BULLET", content: "what" }],
    });
    expect(toRpcFields(input)).toEqual({
      p_fields: {
        mode_id: modeId, code: "IELTS_WORK_1", status: "DRAFT", question_type_id: typeId, topic_id: null,
        prompt_text: "Do you work?", instruction_text: null, prep_seconds: null, answer_seconds: 45, replay_limit: null,
        difficulty_level: "BEGINNER",
      },
      p_prompt_items: [{ item_type: "BULLET", content: "what" }],
    });
  });

  it("reports every invalid field at once", () => {
    const fields = fieldsOf(() => readCreateQuestion({ code: "1x", questionTypeId: "nope", promptText: "", difficulty: "EASY", prepSeconds: -1, status: "GONE", promptItems: [{ itemType: "X", content: "a" }] }));
    expect(Object.keys(fields).sort()).toEqual(["code", "difficulty", "modeId", "prepSeconds", "promptItems", "promptText", "questionTypeId", "status"]);
  });
});

describe("readUpdateQuestion", () => {
  it("requires the version the admin edited, and never reads code or mode", () => {
    expect(fieldsOf(() => readUpdateQuestion({ questionTypeId: typeId, promptText: "Hi", difficulty: "ADVANCED" }))).toHaveProperty("expectedVersion");
    const input = readUpdateQuestion({ questionTypeId: typeId, promptText: "Hi", difficulty: "ADVANCED", expectedVersion: 3, code: "OTHER", modeId });
    expect(input.expectedVersion).toBe(3);
    expect(toRpcFields(input).p_fields).not.toHaveProperty("code");
    expect(toRpcFields(input).p_fields).not.toHaveProperty("mode_id");
  });
});

describe("readStatus", () => {
  it("accepts the four statuses only", () => {
    expect(readStatus({ status: "archived" })).toBe("ARCHIVED");
    expect(() => readStatus({ status: "DELETED" })).toThrow(AdminError);
  });
});

describe("readQuestionFilters", () => {
  it("treats empty values as any and strips PostgREST separators from search", () => {
    expect(readQuestionFilters(new URLSearchParams("mode=ielts&q=a,b(c)*&page=2"))).toEqual({
      mode: "IELTS", topicId: null, difficulty: null, status: null, q: "a b c", page: 2, pageSize: 25,
    });
  });

  it("rejects unknown values", () => {
    for (const query of ["mode=X", "topicId=1", "status=GONE", "difficulty=EASY", "page=0", "pageSize=101"]) {
      expect(() => readQuestionFilters(new URLSearchParams(query))).toThrow(AdminError);
    }
  });

  it("computes inclusive ranges", () => {
    expect(pageRange({ page: 3, pageSize: 25 })).toEqual([50, 74]);
  });
});
