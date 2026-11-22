import { beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { query, getAssessment, getSupabaseAdminClient } = vi.hoisted(() => {
  const query: Record<string, ReturnType<typeof vi.fn>> = {};
  for (const method of ["select", "eq", "in", "or", "order"]) query[method] = vi.fn(() => query);
  query.limit = vi.fn();
  return {
    query,
    getAssessment: vi.fn(),
    getSupabaseAdminClient: vi.fn(() => ({ from: vi.fn(() => query) })),
  };
});

vi.mock("../../lib/supabase/server", () => ({ getSupabaseAdminClient }));
vi.mock("../practice/repository", () => ({ getAssessment }));

import { getEnglishSkills } from "./english-skills";

const criterion = (level?: string) => ({ summary: "Ổn.", example: null, ...(level ? { level } : {}) });
const general = (levels: [string?, string?, string?], pronunciationLevel?: string) => ({
  mode: "GENERAL", overallFeedback: "Tốt.", strengths: [], improvements: [], nextSteps: [], usefulPhrase: "x", recommendationTags: [],
  criteria: { fluencyCoherence: criterion(levels[0]), lexicalResource: criterion(levels[1]), grammaticalRangeAccuracy: criterion(levels[2]) },
  pronunciation: { available: true, summary: "", practiceWords: [], status: "CLEAR", analyzedAnswerCount: 3, totalAnswerCount: 3, wordDetails: [],
    ...(pronunciationLevel ? { level: pronunciationLevel } : {}) },
});

beforeEach(() => {
  vi.clearAllMocks();
});

it("takes the four speaking skills from the latest graded General session, as CEFR levels only", async () => {
  query.limit.mockResolvedValue({ data: [{ id: "general-1", mode: "GENERAL", completed_at: "2026-11-19T03:00:00Z" }], error: null });
  getAssessment.mockResolvedValue(general(["B1", "A2", "B2"], "C1"));

  const skills = await getEnglishSkills("learner-1");

  const at = { status: "ASSESSED", source: "Luyện nói", assessedAt: "2026-11-19T03:00:00Z", sessionId: "general-1" };
  expect(skills).toEqual([
    { ...at, key: "fluency", label: "Lưu loát", value: "B1" },
    { ...at, key: "vocabulary", label: "Từ vựng", value: "A2" },
    { ...at, key: "grammar", label: "Ngữ pháp", value: "B2" },
    { ...at, key: "pronunciation", label: "Phát âm", value: "C1" },
  ]);
  // Quick Check gives one overall level, so it is left out.
  expect(query.eq.mock.calls).toEqual([["user_id", "learner-1"], ["status", "COMPLETED"]]);
  expect(query.in).toHaveBeenCalledWith("mode", ["GENERAL", "IELTS"]);
  expect(query.or).toHaveBeenCalledWith("session_kind.is.null,session_kind.neq.QUICK_CHECK");
  expect(query.order.mock.calls).toEqual([["completed_at", { ascending: false }], ["id", { ascending: false }]]);
  expect(getAssessment).toHaveBeenCalledWith("general-1", "GENERAL");
});

it("fills each skill from the newest session that measured it, and leaves old results without levels unassessed", async () => {
  query.limit.mockResolvedValue({
    data: [
      { id: "ielts-new", mode: "IELTS", completed_at: "2026-11-19T05:00:00Z" },
      { id: "general-mid", mode: "GENERAL", completed_at: "2026-11-10T05:00:00Z" },
      { id: "general-old", mode: "GENERAL", completed_at: "2026-11-01T05:00:00Z" },
    ],
    error: null,
  });
  getAssessment.mockImplementation(async (id: string) => id === "ielts-new"
    // A partial result: only fluency carries a level.
    ? { mode: "IELTS", estimatedBand: 6, overallFeedback: "x", strengths: [], improvements: [], nextSteps: [],
        criteria: { fluencyCoherence: criterion("B2"), lexicalResource: criterion(), grammaticalRangeAccuracy: criterion() } }
    : id === "general-mid"
    // Graded before per-criterion levels existed: says nothing.
    ? general([undefined, undefined, undefined])
    : general(["A1", "A2", "B1"], "B2"));

  const skills = await getEnglishSkills("learner-1");

  expect(skills.map((skill) => [skill.key, skill.status === "ASSESSED" ? `${skill.value} ${skill.source} ${skill.sessionId}` : skill.status])).toEqual([
    ["fluency", "B2 Luyện thi IELTS ielts-new"],
    ["vocabulary", "A2 Luyện nói general-old"],
    ["grammar", "B1 Luyện nói general-old"],
    // IELTS answers are not analyzed by Azure, so pronunciation comes from the older General session.
    ["pronunciation", "B2 Luyện nói general-old"],
  ]);

  getAssessment.mockResolvedValue(general([undefined, undefined, undefined]));
  expect((await getEnglishSkills("learner-1")).every((skill) => skill.status === "NOT_ASSESSED")).toBe(true);
});

it("returns four unassessed skills when the learner has no graded speaking session", async () => {
  query.limit.mockResolvedValue({ data: [], error: null });

  expect(await getEnglishSkills("new-learner")).toEqual([
    { key: "fluency", label: "Lưu loát", status: "NOT_ASSESSED" },
    { key: "vocabulary", label: "Từ vựng", status: "NOT_ASSESSED" },
    { key: "grammar", label: "Ngữ pháp", status: "NOT_ASSESSED" },
    { key: "pronunciation", label: "Phát âm", status: "NOT_ASSESSED" },
  ]);
  expect(getAssessment).not.toHaveBeenCalled();
});

it("does not disguise a database failure as an unassessed learner", async () => {
  query.limit.mockResolvedValue({ data: null, error: { message: "database offline" } });
  await expect(getEnglishSkills("learner-1")).rejects.toThrow("Unable to load English skills.");

  query.limit.mockResolvedValue({ data: [{ id: "general-1", mode: "GENERAL", completed_at: "2026-11-19T03:00:00Z" }], error: null });
  getAssessment.mockRejectedValue(new Error("bad row"));
  await expect(getEnglishSkills("learner-1")).rejects.toThrow("Unable to load English skills.");
});
