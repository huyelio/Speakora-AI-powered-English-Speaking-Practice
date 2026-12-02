import { beforeEach, describe, expect, it, vi } from "vitest";

const { getGeneralQuestionCandidates, getSupabaseAdminClient, rpc } = vi.hoisted(() => ({
  getGeneralQuestionCandidates: vi.fn(),
  getSupabaseAdminClient: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("../../lib/supabase/server", () => ({ getSupabaseAdminClient }));
vi.mock("../topics/repository", () => ({ getGeneralQuestionCandidates }));

import {
  createGeneralPracticeSession,
  createPracticeSession,
  InsufficientTopicQuestionsError,
  mapClientPracticeSession,
} from "./repository";

describe("createPracticeSession", () => {
  let recentQuery: Record<string, ReturnType<typeof vi.fn>>;
  beforeEach(() => {
    vi.clearAllMocks();
    const setQuery = { select: vi.fn(), eq: vi.fn() };
    setQuery.select.mockReturnValue(setQuery);
    setQuery.eq.mockResolvedValue({ data: [ieltsSet("set-1"), ieltsSet("set-2")], error: null });
    recentQuery = { select: vi.fn(), eq: vi.fn(), not: vi.fn(), order: vi.fn(), limit: vi.fn() };
    for (const key of ["select", "eq", "not", "order"]) recentQuery[key].mockReturnValue(recentQuery);
    recentQuery.limit.mockResolvedValue({ data: [{ test_set_id: "set-1" }], error: null });
    getSupabaseAdminClient.mockReturnValue({
      from: vi.fn((table: string) => (table === "ielts_test_sets" ? setQuery : recentQuery)),
      rpc,
    });
    rpc.mockResolvedValue({
      data: [{
        session_id: "ielts-session",
        session_question_id: "sq-1",
        sequence_no: 1,
        prompt_snapshot: { prompt_items: [] },
      }],
      error: null,
    });
  });

  it("draws all five questions from one set the user has not used recently", async () => {
    await createPracticeSession({ kind: "user", userId: "verified-user" });

    expect(recentQuery.eq).toHaveBeenCalledWith("user_id", "verified-user");
    expect(rpc).toHaveBeenCalledWith("create_ielts_practice_session", {
      p_token_hash: null,
      p_question_ids: [
        expect.stringMatching(/^set-2-p1-/),
        expect.stringMatching(/^set-2-p1-/),
        "set-2-cue",
        expect.stringMatching(/^set-2-p3-/),
        expect.stringMatching(/^set-2-p3-/),
      ],
      p_user_id: "verified-user",
      p_guest_session_id: null,
      p_test_set_id: "set-2",
    });
  });

  it("passes the guest session as the owner, never a token, without reading history", async () => {
    await createPracticeSession({ kind: "guest", guestSessionId: "guest-1" });

    expect(recentQuery.select).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalledWith("create_ielts_practice_session", expect.objectContaining({
      p_token_hash: null,
      p_user_id: null,
      p_guest_session_id: "guest-1",
      p_test_set_id: expect.stringMatching(/^set-/),
    }));
  });

  it("turns the database guest refusals into GuestSessionError", async () => {
    for (const code of ["GUEST_EXPIRED", "GUEST_LIMIT", "GUEST_NOT_ALLOWED"] as const) {
      rpc.mockResolvedValueOnce({ data: null, error: { message: code } });
      await expect(createPracticeSession({ kind: "guest", guestSessionId: "guest-1" })).rejects.toMatchObject({ name: "GuestSessionError", code });
    }
  });
});

describe("createGeneralPracticeSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSupabaseAdminClient.mockReturnValue({ rpc });
  });

  it("creates Quick Check atomically from the ordered fixed bank questions", async () => {
    getGeneralQuestionCandidates.mockResolvedValue({ candidates: [
      { ...candidate("q3", null), code: "GENERAL_TRAVEL_I_005", difficulty: "INTERMEDIATE" },
      { ...candidate("q2", null), code: "GENERAL_TRAVEL_I_001", difficulty: "INTERMEDIATE" },
      { ...candidate("q1", null), code: "GENERAL_TRAVEL_B_001" },
    ], recentQuestionIds: [] });
    rpc.mockResolvedValue({ data: [{ session_id: "check-1", session_question_id: "sq-1", sequence_no: 1, prompt_snapshot: { topic: { slug: "travel", name: "Travel" } } }], error: null });
    const result = await createGeneralPracticeSession({ kind: "user", userId: "user-1" }, "topic-1", 3, "QUICK_CHECK");
    expect(rpc).toHaveBeenCalledWith("create_general_practice_session", {
      p_user_id: "user-1", p_guest_session_id: null, p_topic_id: "topic-1", p_question_ids: ["q1", "q2", "q3"], p_session_kind: "QUICK_CHECK",
    });
    expect(result.sessionId).toBe("check-1");
  });

  it("selects unseen then least-recently answered candidates before the atomic RPC", async () => {
    getGeneralQuestionCandidates.mockResolvedValue({
      candidates: [
        candidate("q1", "2026-08-20T00:00:00Z"),
        candidate("q2", "2026-08-21T00:00:00Z"),
        candidate("q3", null),
        candidate("q4", null),
        candidate("q5", null),
        candidate("q6", null),
      ],
      recentQuestionIds: ["q1", "q2"],
    });
    rpc.mockResolvedValue({
      data: ["q3", "q4", "q5", "q6", "q1"].map((id, index) => ({
        session_id: "session-1",
        session_question_id: `sq-${index + 1}`,
        sequence_no: index + 1,
        prompt_snapshot: {
          id,
          code: id.toUpperCase(),
          prompt_text: `Prompt ${id}`,
          instruction_text: null,
          prep_seconds: 0,
          answer_seconds: 60,
          question_type: "GENERAL_OPEN_TOPIC",
          topic: { slug: "travel", name: "Travel" },
          prompt_items: [],
        },
      })),
      error: null,
    });

    const result = await createGeneralPracticeSession({ kind: "user", userId: "user-1" }, "topic-1", 5);

    expect(getGeneralQuestionCandidates).toHaveBeenCalledWith("user-1", "topic-1");
    expect(rpc).toHaveBeenCalledWith("create_general_practice_session", {
      p_user_id: "user-1",
      p_guest_session_id: null,
      p_topic_id: "topic-1",
      p_question_ids: ["q3", "q4", "q5", "q6", "q1"],
    });
    expect(result).toMatchObject({
      sessionId: "session-1",
      topic: { slug: "travel", name: "Travel" },
    });
    expect(result.questions.map((question) => question.id)).toEqual(["q3", "q4", "q5", "q6", "q1"]);
  });

  it("passes a custom questionCount through selection and RPC", async () => {
    getGeneralQuestionCandidates.mockResolvedValue({
      candidates: [
        candidate("q1", null),
        candidate("q2", null),
        candidate("q3", null),
      ],
      recentQuestionIds: [],
    });
    rpc.mockResolvedValue({
      data: ["q1", "q2", "q3"].map((id, index) => ({
        session_id: "session-2",
        session_question_id: `sq-${index + 1}`,
        sequence_no: index + 1,
        prompt_snapshot: {
          id,
          code: id.toUpperCase(),
          prompt_text: `Prompt ${id}`,
          instruction_text: null,
          prep_seconds: 0,
          answer_seconds: 60,
          question_type: "GENERAL_OPEN_TOPIC",
          topic: { slug: "travel", name: "Travel" },
          prompt_items: [],
        },
      })),
      error: null,
    });

    await createGeneralPracticeSession({ kind: "user", userId: "user-1" }, "topic-1", 3);

    expect(rpc).toHaveBeenCalledWith("create_general_practice_session", {
      p_user_id: "user-1",
      p_guest_session_id: null,
      p_topic_id: "topic-1",
      p_question_ids: ["q1", "q2", "q3"],
    });
  });

  it("throws InsufficientTopicQuestionsError when the topic cannot fill the request", async () => {
    getGeneralQuestionCandidates.mockResolvedValue({
      candidates: [candidate("q1", null), candidate("q2", null)],
      recentQuestionIds: [],
    });

    await expect(createGeneralPracticeSession({ kind: "user", userId: "user-1" }, "topic-1", 5)).rejects.toBeInstanceOf(
      InsufficientTopicQuestionsError,
    );
    expect(rpc).not.toHaveBeenCalled();
  });
});

it("recovers the first unanswered ordered question when durable answers contain a hole", () => {
  const session = {
    id: "session-1",
    status: "IN_PROGRESS",
    mode: "GENERAL",
    userId: "user-1",
    guestSessionId: null,
    questionCount: 2,
    topicId: "topic-1",
    difficulty: "BEGINNER",
  } as const;
  const dto = mapClientPracticeSession(session, [
    sessionQuestion(2, [{ id: "answer-2" }]),
    sessionQuestion(1, []),
  ]);

  expect(dto.questions.map((question) => question.sequenceNo)).toEqual([1, 2]);
  expect(dto.currentQuestionIndex).toBe(0);
});

it("advances past an already answered later question after filling an earlier hole", () => {
  const session = {
    id: "session-1",
    status: "IN_PROGRESS",
    mode: "GENERAL",
    userId: "user-1",
    guestSessionId: null,
    questionCount: 3,
    topicId: "topic-1",
    difficulty: "BEGINNER",
  } as const;
  const dto = mapClientPracticeSession(session, [
    sessionQuestion(3, []),
    sessionQuestion(1, [{ id: "answer-1" }]),
    sessionQuestion(2, [{ id: "answer-2" }]),
  ]);

  expect(dto.currentQuestionIndex).toBe(2);
});

function candidate(id: string, lastAnsweredAt: string | null) {
  return {
    id,
    code: id.toUpperCase(),
    topicId: "topic-1",
    difficulty: "BEGINNER" as const,
    lastAnsweredAt,
  };
}

function ieltsSet(id: string) {
  const question = (suffix: string, type: string, sequence: number) => ({
    id: `${id}-${suffix}`, code: `${id}-${suffix}`.toUpperCase(), status: "ACTIVE", sequence_in_group: sequence, topic_id: "topic", question_types: { code: type },
  });
  return {
    id,
    code: `IELTS_${id.toUpperCase()}`,
    ielts_test_set_groups: [
      { part: "PART_1", question_groups: { id: `${id}-g1`, questions: [question("p1-a", "IELTS_PART_1", 1), question("p1-b", "IELTS_PART_1", 2)] } },
      { part: "PART_2_3", question_groups: { id: `${id}-g23`, questions: [
        question("cue", "IELTS_PART_2_CUE_CARD", 1), question("p3-a", "IELTS_PART_3", 2), question("p3-b", "IELTS_PART_3", 3),
      ] } },
    ],
  };
}

function sessionQuestion(sequenceNo: number, answers: unknown[]) {
  return {
    id: `sq-${sequenceNo}`,
    sequence_no: sequenceNo,
    user_answers: answers,
    prompt_snapshot: {
      id: `q-${sequenceNo}`,
      code: `GENERAL_${sequenceNo}`,
      prompt_text: `Question ${sequenceNo}`,
      instruction_text: null,
      prep_seconds: 0,
      answer_seconds: 60,
      question_type: "GENERAL_OPEN_TOPIC",
      topic: { slug: "travel", name: "Travel" },
      prompt_items: [],
    },
  };
}
