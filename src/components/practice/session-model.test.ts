import { expect, it } from "vitest";
import type { ClientPracticeSession, SessionQuestion } from "../../modules/practice/types";
import {
  AsyncRequestEpoch,
  avatarStateFor,
  nextQuestionIndexFromUpload,
  recoverGuestSession,
  retainObjectUrlIfCurrent,
  stageForSession,
} from "./session-model";

const question: SessionQuestion = {
  sessionQuestionId: "sq-1",
  sequenceNo: 1,
  id: "question-1",
  code: "IELTS_1",
  promptText: "Tell me about your home.",
  instructionText: null,
  prepSeconds: 0,
  answerSeconds: 30,
  questionType: "IELTS_PART_1",
  topic: null,
  promptItems: [],
};

it("resumes a stored guest session, which holds no token (the guest cookie is HttpOnly)", () => {
  const stored: ClientPracticeSession = {
    sessionId: "session-1", mode: "GENERAL", sessionKind: "QUICK_CHECK", status: "IN_PROGRESS",
    questions: [question], currentQuestionIndex: 1, topic: { slug: "daily-routine", name: "Daily Routine" },
  };
  expect(recoverGuestSession(JSON.stringify(stored))).toEqual(stored);
});

it("does not resume a payload saved with a per-session bearer token before 2026-11-16", () => {
  expect(recoverGuestSession(JSON.stringify({
    sessionId: "session-1",
    token: "raw-guest-token",
    questions: [question],
    index: 1,
  }))).toBeNull();
});

it("rejects malformed guest recovery data", () => {
  expect(recoverGuestSession("not-json")).toBeNull();
  expect(recoverGuestSession(JSON.stringify({ sessionId: "session-1" }))).toBeNull();
});

it("resumes completed answer sets in processing instead of replacing an answer", () => {
  const session: ClientPracticeSession = {
    sessionId: "session-1",
    mode: "IELTS",
    status: "IN_PROGRESS",
    questions: [question],
    currentQuestionIndex: 1,
    topic: null,
  };

  expect(stageForSession(session)).toBe("processing");
});

it("rejects a stale TTS object URL and revokes it", async () => {
  const epoch = new AsyncRequestEpoch();
  const staleRequest = epoch.begin();
  epoch.invalidate();
  const url = URL.createObjectURL(new Blob(["late audio"]));

  expect(retainObjectUrlIfCurrent(epoch, staleRequest, url)).toBe(false);
  await expect(fetch(url)).rejects.toThrow();
});

it("keeps the practice avatar speaking only while question audio is actually playing", () => {
  expect(avatarStateFor({ stage: "practice", recorderState: "idle", ttsPlaying: true })).toBe("speaking");
  expect(avatarStateFor({ stage: "practice", recorderState: "idle", ttsPlaying: false })).toBe("idle");
  expect(avatarStateFor({ stage: "practice", recorderState: "review", ttsPlaying: false })).toBe("idle");
  expect(avatarStateFor({ stage: "practice", recorderState: "recording", ttsPlaying: true })).toBe("listening");
  expect(avatarStateFor({ stage: "processing", recorderState: "idle", ttsPlaying: false })).toBe("thinking");
});

it("uses the authoritative next question index returned by answer registration", () => {
  expect(nextQuestionIndexFromUpload({ nextQuestionIndex: 3 }, 5)).toBe(3);
  expect(() => nextQuestionIndexFromUpload({ nextQuestionIndex: 6 }, 5))
    .toThrow("Phản hồi gửi câu trả lời không hợp lệ");
});
