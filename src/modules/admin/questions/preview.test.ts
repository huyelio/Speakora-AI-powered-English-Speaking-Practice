import { describe, expect, it } from "vitest";
import { validateCsvBatch } from "../../questions/csv";
import { buildImportPreview, canCommit, toImportRows, type ExistingQuestion } from "./preview";

const header = "code,mode,type,topic,prompt,difficulty,status,bullets";
const reference = {
  modes: new Set(["IELTS", "GENERAL"]),
  typesByMode: new Map([["IELTS", new Set(["IELTS_PART_1", "IELTS_PART_2_CUE_CARD"])], ["GENERAL", new Set(["GENERAL_OPEN_TOPIC"])]]),
};

function existing(code: string, overrides: Partial<ExistingQuestion> = {}): ExistingQuestion {
  return {
    code, mode: "IELTS", type: "IELTS_PART_1", topic: "work", groupCode: null, prompt: "Do you work?", instruction: null,
    prepSeconds: null, answerSeconds: null, replayLimit: null, difficulty: "BEGINNER", sequence: null, status: "ARCHIVED",
    bullets: [], itemType: null, ...overrides,
  };
}

function preview(lines: string[], current: ExistingQuestion[] = [], activeGeneral: [string, number][] = []) {
  return buildImportPreview({
    fileName: "upload.csv",
    fileHash: "hash",
    batch: validateCsvBatch([{ name: "upload.csv", text: [header, ...lines].join("\n") }]),
    existing: new Map(current.map((question) => [question.code, question])),
    reference,
    activeGeneralByTopic: new Map(activeGeneral),
  });
}

describe("buildImportPreview", () => {
  it("classifies new, changed, unchanged and error rows in file order", () => {
    const result = preview([
      "IELTS_NEW,IELTS,IELTS_PART_1,work,New?,BEGINNER,ACTIVE,",
      "IELTS_SAME,IELTS,IELTS_PART_1,work,Do you work?,BEGINNER,DRAFT,",
      "IELTS_EDIT,IELTS,IELTS_PART_1,work,Do you study?,ADVANCED,ACTIVE,",
      "IELTS_BAD,IELTS,TOEIC_RESPOND_QUESTIONS,work,Hi,BEGINNER,ACTIVE,",
      "IELTS_EMPTY,IELTS,IELTS_PART_1,work,,BEGINNER,ACTIVE,",
    ], [existing("IELTS_SAME"), existing("IELTS_EDIT")]);

    expect(result.rows.map((row) => [row.row, row.code, row.kind])).toEqual([
      [2, "IELTS_NEW", "new"], [3, "IELTS_SAME", "unchanged"], [4, "IELTS_EDIT", "changed"], [5, "IELTS_BAD", "error"], [6, "IELTS_EMPTY", "error"],
    ]);
    expect(result.summary).toEqual({ new: 1, changed: 1, unchanged: 1, error: 2 });
    expect(result.rows[2].diff).toEqual([
      { field: "prompt", before: "Do you work?", after: "Do you study?" },
      { field: "difficulty", before: "BEGINNER", after: "ADVANCED" },
    ]);
    // A different CSV status alone is not a change: import never changes the status of an existing question.
    expect(result.rows[1].currentStatus).toBe("ARCHIVED");
    expect(result.rows[3].errors).toEqual(["unknown type TOEIC_RESPOND_QUESTIONS for mode IELTS"]);
    expect(canCommit(result)).toBe(false);
  });

  it("compares cue-card bullets and the derived group code", () => {
    const result = preview(
      ['IELTS_CUE,IELTS,IELTS_PART_2_CUE_CARD,work,Describe a job,BEGINNER,ACTIVE,what|why'],
      [existing("IELTS_CUE", { type: "IELTS_PART_2_CUE_CARD", prompt: "Describe a job", instruction: "You should say:", bullets: ["what"], itemType: "BULLET" })],
    );
    expect(result.rows[0].diff).toEqual([{ field: "bullets", before: "what", after: "what | why" }]);
  });

  it("counts General coverage against the database and only warns", () => {
    const rows = ["GEN_1,GENERAL,GENERAL_OPEN_TOPIC,travel,Hi,BEGINNER,ACTIVE,"];
    expect(preview(rows, [], [["travel", 4]]).thinTopics).toEqual([]);
    const thin = preview(rows, [], [["travel", 2]]);
    expect(thin.thinTopics).toEqual([{ topic: "travel", count: 3 }]);
    expect(canCommit(thin)).toBe(true);
  });

  it("cannot commit a file with nothing new or changed", () => {
    expect(canCommit(preview(["IELTS_SAME,IELTS,IELTS_PART_1,work,Do you work?,BEGINNER,ACTIVE,"], [existing("IELTS_SAME")]))).toBe(false);
  });
});

describe("toImportRows", () => {
  it("maps cleaned records to the RPC's snake_case rows", () => {
    const { records } = validateCsvBatch([{ name: "a.csv", text: `${header}\nIELTS_A,IELTS,IELTS_PART_2_CUE_CARD,work,Describe,BEGINNER,ACTIVE,x|y` }]);
    expect(toImportRows(records)[0]).toMatchObject({
      code: "IELTS_A", topic: "work", topic_name: "Work", bullets: ["x", "y"], item_type: "BULLET", group_type: "CUE_CARD_SET",
      instruction: "You should say:", source_file: "a.csv", source_row: 2,
    });
  });
});
