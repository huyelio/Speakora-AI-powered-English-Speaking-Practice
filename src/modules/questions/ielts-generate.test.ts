import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseCsv, validateCsvBatch } from "./csv";
import {
  duplicateReason,
  exampleSetsFromCsv,
  ieltsGenerationInput,
  nextGroupNumber,
  normalize,
  setCsvRows,
  setPlansFromRows,
  similarity,
  toCsv,
  validateIeltsSet,
  type IeltsSetDraft,
} from "./ielts-generate";

const draft = (): IeltsSetDraft => ({
  part1: [
    { topic: "morning-routine", questions: ["What time do you usually get up?", "Do you eat breakfast every day?", "How do you get to work or school?", "Is your morning busy?", "Would you change anything about your mornings?"] },
    { topic: "rainy-days", questions: ["Does it rain a lot where you live?", "What do you do on rainy days?", "Did you like rain as a child?", "Do you carry an umbrella?", "Is rainy weather good for studying?"] },
  ],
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

describe("validateIeltsSet", () => {
  it("accepts the requested shape and trims whitespace", () => {
    const value = draft();
    value.cueCard.prompt = `  ${value.cueCard.prompt}  `;
    expect(validateIeltsSet(value).cueCard.prompt).toBe("Describe a book that changed the way you think.");
  });

  it("rejects a wrong Part 1, a cue card without 'explain' last, short Part 3 and repeated questions", () => {
    const oneTopic = draft();
    oneTopic.part1.pop();
    expect(() => validateIeltsSet(oneTopic)).toThrow(/part1 must have 2/);
    const noExplain = draft();
    noExplain.cueCard.bullets[4] = "who wrote it";
    expect(() => validateIeltsSet(noExplain)).toThrow(/explain/);
    const short = draft();
    short.part3[1].questions.pop();
    expect(() => validateIeltsSet(short)).toThrow(/5 questions/);
    const repeated = draft();
    repeated.part3[1].questions[0] = repeated.part1[0].questions[0];
    expect(() => validateIeltsSet(repeated)).toThrow(/repeat/);
    expect(() => validateIeltsSet({})).toThrow();
  });
});

describe("duplicate checks", () => {
  it("flags near-identical cue cards and existing Part 1 or Part 3 questions", () => {
    expect(similarity("Describe a book that changed the way you think.", "Describe a book which changed the way you think")).toBeGreaterThan(0.9);
    expect(similarity("Describe a book that changed the way you think.", "Describe a park you often visit.")).toBeLessThan(0.2);
    expect(duplicateReason(draft(), { cueCards: ["Describe a book which changed the way you think."], questions: new Set() })).toMatch(/too close/);
    expect(duplicateReason(draft(), { cueCards: [], questions: new Set([normalize("Can books change society")]) })).toMatch(/already exists/);
    expect(duplicateReason(draft(), { cueCards: [], questions: new Set([normalize("Do you eat breakfast every day")]) })).toMatch(/already exists/);
    expect(duplicateReason(draft(), { cueCards: ["Describe a park you often visit."], questions: new Set() })).toBeNull();
  });
});

describe("CSV output", () => {
  it("continues the set numbering", () => {
    expect(nextGroupNumber(["IELTS_T01_P1_001", "IELTS_G002_P23", "IELTS_G010_P1_001"])).toBe(11);
    expect(nextGroupNumber([])).toBe(1);
  });

  it("writes rows the question import accepts: two Part 1 clusters and one cue card cluster, all DRAFT", () => {
    const rows = setCsvRows(validateIeltsSet(draft()), 7);
    const batch = validateCsvBatch([{ name: "generated.csv", text: toCsv(rows) }]);
    expect(batch.rowErrors).toEqual([]);
    expect(batch.batchErrors).toEqual([]);
    expect(batch.records).toHaveLength(21);
    expect(batch.records[0]).toMatchObject({ code: "IELTS_G007_P1_001", groupCode: "IELTS_G007_P1_MORNING_ROUTINE", groupType: "TOPIC_SET", sequence: 1 });
    expect(batch.records[5]).toMatchObject({ code: "IELTS_G007_P1_006", groupCode: "IELTS_G007_P1_RAINY_DAYS", groupTitle: "Rainy Days", sequence: 1 });
    expect(batch.records[10]).toMatchObject({ code: "IELTS_G007_P2_001", type: "IELTS_PART_2_CUE_CARD", bullets: draft().cueCard.bullets, groupCode: "IELTS_G007_P23", sequence: 1 });
    expect(batch.records.at(-1)).toMatchObject({ code: "IELTS_G007_P3_010", topic: "books-and-society", groupType: "CUE_CARD_SET", sequence: 11 });
    expect(new Set(batch.records.map((record) => `${record.status}|${record.sourceName}`))).toEqual(new Set(["DRAFT|AI_GENERATED"]));
  });

  it("plans one draft set per generated set from the CSV", () => {
    const text = toCsv([...setCsvRows(draft(), 3), ...setCsvRows(draft(), 4)]);
    expect(setPlansFromRows(parseCsv(text))).toEqual([
      { code: "IELTS_G003", title: "G003 · Favourite Books", part1GroupCodes: ["IELTS_G003_P1_MORNING_ROUTINE", "IELTS_G003_P1_RAINY_DAYS"], part23GroupCode: "IELTS_G003_P23" },
      { code: "IELTS_G004", title: "G004 · Favourite Books", part1GroupCodes: ["IELTS_G004_P1_MORNING_ROUTINE", "IELTS_G004_P1_RAINY_DAYS"], part23GroupCode: "IELTS_G004_P23" },
    ]);
  });
});

describe("examples from the bank", () => {
  it("reads the five existing sets with Part 1, the cue card and Part 3 by topic", () => {
    const examples = exampleSetsFromCsv(parseCsv(readFileSync(resolve(process.cwd(), "raw_data/IELTS Test.csv"), "utf8")));
    expect(examples.map((example) => example.setCode)).toEqual(["T01", "T02", "T03", "T04", "T05"]);
    expect(examples[0].part1.map((entry) => entry.topic)).toEqual(["work-or-studies", "learning-english", "teachers"]);
    expect(examples[0].cueCard.bullets).toHaveLength(5);
    expect(examples[0].part3.map((entry) => entry.questions.length)).toEqual([5, 5]);
    const input = ieltsGenerationInput({ examples, usedCueCards: ["Describe X."], usedPart1Topics: ["hometown", "weather"], topicHint: "music" });
    expect(input).toMatch(/Already used cue cards:\n- Describe X\./);
    expect(input).toMatch(/Already used Part 1 topics: hometown, weather/);
    expect(input).toMatch(/cue card about: music/);
  });
});
