import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { validateCsvBatch, parseCsv } from "./csv";
import {
  clusterCsvRows,
  duplicateReason,
  exampleClustersFromCsv,
  ieltsGenerationInput,
  nextGroupNumber,
  normalize,
  similarity,
  toCsv,
  validateIeltsCluster,
  type IeltsClusterDraft,
} from "./ielts-generate";

const draft = (): IeltsClusterDraft => ({
  cueCard: {
    topic: "favourite-books",
    prompt: "Describe a book that changed the way you think.",
    bullets: ["what the book was", "when you read it", "why you chose it", "what it was about", "explain how it changed your thinking"],
  },
  part3: [
    { topic: "reading-habits", questions: ["Do people read less than before?", "Why do children like stories?", "Are e-books better than paper books?", "Should schools require reading, too?", "How will reading change in future?"] },
    { topic: "books-and-society", questions: ["Can books change society?", "Why are some books banned?", "Do bestsellers deserve their fame?", "Should governments fund libraries?", "Is reading fiction a waste of time?"] },
  ],
});

describe("validateIeltsCluster", () => {
  it("accepts the requested shape and trims whitespace", () => {
    const value = draft();
    value.cueCard.prompt = `  ${value.cueCard.prompt}  `;
    expect(validateIeltsCluster(value).cueCard.prompt).toBe("Describe a book that changed the way you think.");
  });

  it("rejects a cue card without 'explain' last, wrong counts and repeated questions", () => {
    const noExplain = draft();
    noExplain.cueCard.bullets[4] = "who wrote it";
    expect(() => validateIeltsCluster(noExplain)).toThrow(/explain/);
    const short = draft();
    short.part3[1].questions.pop();
    expect(() => validateIeltsCluster(short)).toThrow(/5 questions/);
    const repeated = draft();
    repeated.part3[1].questions[0] = repeated.part3[0].questions[0];
    expect(() => validateIeltsCluster(repeated)).toThrow(/repeat/);
    expect(() => validateIeltsCluster({})).toThrow();
  });
});

describe("duplicate checks", () => {
  it("flags near-identical cue cards and existing Part 3 questions", () => {
    expect(similarity("Describe a book that changed the way you think.", "Describe a book which changed the way you think")).toBeGreaterThan(0.9);
    expect(similarity("Describe a book that changed the way you think.", "Describe a park you often visit.")).toBeLessThan(0.2);
    expect(duplicateReason(draft(), { cueCards: ["Describe a book which changed the way you think."], part3: new Set() })).toMatch(/too close/);
    expect(duplicateReason(draft(), { cueCards: [], part3: new Set([normalize("Can books change society")]) })).toMatch(/already exists/);
    expect(duplicateReason(draft(), { cueCards: ["Describe a park you often visit."], part3: new Set() })).toBeNull();
  });
});

describe("CSV output", () => {
  it("continues the cluster numbering", () => {
    expect(nextGroupNumber(["IELTS_T01_P1_001", "IELTS_G002_P23", "IELTS_G010_P2_001"])).toBe(11);
    expect(nextGroupNumber([])).toBe(1);
  });

  it("writes rows the question import accepts, as one REVIEW cue-card cluster", () => {
    const rows = clusterCsvRows(validateIeltsCluster(draft()), 7);
    const batch = validateCsvBatch([{ name: "generated.csv", text: toCsv(rows) }]);
    expect(batch.rowErrors).toEqual([]);
    expect(batch.batchErrors).toEqual([]);
    expect(batch.records).toHaveLength(11);
    expect(batch.records[0]).toMatchObject({ code: "IELTS_G007_P2_001", type: "IELTS_PART_2_CUE_CARD", bullets: draft().cueCard.bullets, sequence: 1 });
    expect(batch.records.at(-1)).toMatchObject({ code: "IELTS_G007_P3_010", topic: "books-and-society", sequence: 11 });
    expect(new Set(batch.records.map((record) => `${record.groupCode}|${record.groupType}|${record.status}|${record.sourceName}`)))
      .toEqual(new Set(["IELTS_G007_P23|CUE_CARD_SET|REVIEW|AI_GENERATED"]));
  });
});

describe("examples from the bank", () => {
  it("reads the five existing sets as cue card plus Part 3 by sub-topic", () => {
    const examples = exampleClustersFromCsv(parseCsv(readFileSync(resolve(process.cwd(), "raw_data/IELTS Test.csv"), "utf8")));
    expect(examples.map((example) => example.setCode)).toEqual(["T01", "T02", "T03", "T04", "T05"]);
    expect(examples[0].cueCard.bullets).toHaveLength(5);
    expect(examples[0].part3.map((entry) => entry.questions.length)).toEqual([5, 5]);
    expect(ieltsGenerationInput({ examples, usedCueCards: ["Describe X."], topicHint: "music" })).toMatch(/Already used:\n- Describe X\.[\s\S]*about: music/);
  });
});
