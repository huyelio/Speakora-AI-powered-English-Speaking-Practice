import { describe, expect, it } from "vitest";
import { cleanRecord, parseCsv, validateCsvBatch, validateGeneralCoverage } from "./csv";

const header = "code,mode,type,topic,prompt,difficulty,status,bullets,prep_seconds";

describe("parseCsv", () => {
  it("handles quotes, escaped quotes, CRLF, a BOM and blank lines, numbering rows from the header", () => {
    const rows = parseCsv('﻿Code,Prompt\r\nA_1,"Hello, ""you"""\r\n\r\nA_2,Bye\n');
    expect(rows).toEqual([
      { __row: 2, code: "A_1", prompt: 'Hello, "you"' },
      { __row: 3, code: "A_2", prompt: "Bye" },
    ]);
  });
});

describe("cleanRecord", () => {
  it("applies the importer defaults", () => {
    const { record, errors } = cleanRecord({ __row: 2, code: "ielts_cue_1", mode: "ielts", type: "IELTS_PART_2_CUE_CARD", topic: "work", prompt: "Describe a job", bullets: "what | why |" }, "a.csv");
    expect(errors).toEqual([]);
    expect(record).toMatchObject({
      code: "IELTS_CUE_1", mode: "IELTS", topicName: "Work", difficulty: "INTERMEDIATE", status: "DRAFT",
      bullets: ["what", "why"], itemType: "BULLET", instruction: "You should say:", groupType: "CUE_CARD_SET",
    });
  });

  it("collects every problem in a row instead of stopping at the first", () => {
    const { record, errors } = cleanRecord({ __row: 7, code: "1bad", mode: "X", type: "T", topic: "Bad Topic", prompt: "", prep_seconds: "-1" }, "a.csv");
    expect(record).toBeNull();
    expect(errors).toHaveLength(6);
    expect(errors).toContain("prep_seconds must be a non-negative integer");
  });
});

describe("validateCsvBatch", () => {
  it("reports every bad row with its row number and keeps the good ones", () => {
    const csv = [
      header,
      "IELTS_A,IELTS,IELTS_PART_1,work,Do you work?,BEGINNER,ACTIVE,,",
      "IELTS_B,IELTS,IELTS_PART_1,work,,BEGINNER,ACTIVE,,",
      "IELTS_C,NOPE,IELTS_PART_1,work,Hi,BEGINNER,ACTIVE,,",
      "IELTS_A,IELTS,IELTS_PART_1,work,Duplicate,BEGINNER,ACTIVE,,",
    ].join("\n");
    const batch = validateCsvBatch([{ name: "upload.csv", text: csv }]);
    expect(batch.records.map((record) => record.code)).toEqual(["IELTS_A"]);
    expect(batch.rowErrors.map((error) => [error.row, error.code])).toEqual([[3, "IELTS_B"], [4, "IELTS_C"], [5, "IELTS_A"]]);
    expect(batch.rowErrors[2].errors[0]).toMatch(/duplicate code in import batch \(first seen at upload\.csv:2\)/);
    expect(batch.batchErrors).toEqual([]);
    expect(batch.thinGeneralTopics).toEqual([]);
  });

  it("reports missing columns as batch errors and thin General topics separately", () => {
    expect(validateCsvBatch([{ name: "x.csv", text: "code,prompt\nA_1,Hi" }]).batchErrors).toEqual(["x.csv: missing required column(s): mode, type, topic"]);
    const general = validateCsvBatch([{ name: "g.csv", text: `${header}\nGEN_1,GENERAL,GENERAL_OPEN_TOPIC,travel,Hi,BEGINNER,ACTIVE,,` }]);
    expect(general.batchErrors).toEqual([]);
    expect(general.thinGeneralTopics).toEqual([{ topic: "travel", count: 1 }]);
  });
});

describe("validateGeneralCoverage", () => {
  const row = (topic: string, status = "ACTIVE", mode = "GENERAL") => ({ mode, topic, status });

  it("returns a summary for five active General questions in one topic", () => {
    expect(validateGeneralCoverage(Array.from({ length: 5 }, () => row("travel")))).toEqual([{ topic: "travel", count: 5 }]);
  });

  it("rejects an active General topic with fewer than five questions", () => {
    expect(() => validateGeneralCoverage([row("travel")])).toThrow("travel has 1 active question; minimum is 5");
  });

  it("ignores non-General and non-active records", () => {
    expect(validateGeneralCoverage([row("travel", "ACTIVE", "IELTS"), row("travel", "DRAFT")])).toEqual([]);
  });
});
