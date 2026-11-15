import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const {
  createGeneralPracticeSession,
  createGuestSession,
  createPracticeSession,
  findActiveGuestSession,
  getRequestUser,
} = vi.hoisted(() => ({
  createGeneralPracticeSession: vi.fn(),
  createGuestSession: vi.fn(),
  createPracticeSession: vi.fn(),
  findActiveGuestSession: vi.fn(),
  getRequestUser: vi.fn(),
}));

vi.mock("../../../../lib/supabase/auth-server", () => ({ getRequestUser }));
vi.mock("../../../../modules/guest/session", () => ({ createGuestSession, findActiveGuestSession }));
vi.mock("../../../../modules/practice/repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../../../modules/practice/repository")>();
  return { ...actual, createGeneralPracticeSession, createPracticeSession };
});

import { GuestSessionError, InsufficientTopicQuestionsError } from "../../../../modules/practice/repository";
import { POST } from "./route";

const topicId = "11111111-1111-4111-8111-111111111111";
const user = { kind: "user", userId: "verified-user" } as const;
const guest = { kind: "guest", guestSessionId: "guest-1" } as const;
const generalResult = {
  sessionId: "general-session",
  topic: { slug: "travel", name: "Travel" },
  questions: [{ sessionQuestionId: "sq-1", sequenceNo: 1 }],
};

describe("POST /api/practice/sessions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getRequestUser.mockResolvedValue(null);
    findActiveGuestSession.mockResolvedValue(null);
    createGuestSession.mockResolvedValue({ id: "guest-1", token: "raw-token" });
  });

  it("creates an authenticated Quick Check with exactly three fixed questions", async () => {
    getRequestUser.mockResolvedValue({ id: "verified-user" });
    createGeneralPracticeSession.mockResolvedValue(generalResult);
    const response = await POST(jsonRequest({ sessionKind: "QUICK_CHECK", topicId }));
    expect(response.status).toBe(201);
    expect(createGeneralPracticeSession).toHaveBeenCalledWith(user, topicId, 3, "QUICK_CHECK");
    expect(await response.json()).toMatchObject({ sessionKind: "QUICK_CHECK", mode: "GENERAL" });
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(createGuestSession).not.toHaveBeenCalled();
  });

  it("lets a guest take the Quick Check: a new guest session, set as an HttpOnly cookie and never in the body", async () => {
    createGeneralPracticeSession.mockResolvedValue(generalResult);
    const response = await POST(jsonRequest({ sessionKind: "QUICK_CHECK", topicId }));
    expect(response.status).toBe(201);
    expect(createGeneralPracticeSession).toHaveBeenCalledWith(guest, topicId, 3, "QUICK_CHECK");
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^speakora_guest=raw-token;/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).toMatch(/Max-Age=86400/);
    expect(JSON.stringify(await response.json())).not.toContain("raw-token");
  });

  it("reuses the guest session of a valid cookie", async () => {
    findActiveGuestSession.mockResolvedValue("guest-1");
    createPracticeSession.mockResolvedValue({ sessionId: "ielts-session", questions: [] });
    const response = await POST(jsonRequest({ mode: "IELTS", questionCount: 5 }, "speakora_guest=old-token"));
    expect(response.status).toBe(201);
    expect(findActiveGuestSession).toHaveBeenCalledWith("old-token");
    expect(createGuestSession).not.toHaveBeenCalled();
    expect(createPracticeSession).toHaveBeenCalledWith(guest);
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("answers 429 once the guest has used its three sessions, and 401 when the guest session expired meanwhile", async () => {
    findActiveGuestSession.mockResolvedValue("guest-1");
    createGeneralPracticeSession.mockRejectedValueOnce(new GuestSessionError("GUEST_LIMIT"));
    const limited = await POST(jsonRequest({ sessionKind: "QUICK_CHECK", topicId }, "speakora_guest=t"));
    expect(limited.status).toBe(429);
    expect(await limited.json()).toMatchObject({ code: "GUEST_LIMIT" });

    createGeneralPracticeSession.mockRejectedValueOnce(new GuestSessionError("GUEST_EXPIRED"));
    const expired = await POST(jsonRequest({ sessionKind: "QUICK_CHECK", topicId }, "speakora_guest=t"));
    expect(expired.status).toBe(401);
    expect(await expired.json()).toMatchObject({ code: "GUEST_EXPIRED" });
  });

  it.each([
    { sessionKind: "QUICK_CHECK", mode: "IELTS", questionCount: 5 },
    { sessionKind: "QUICK_CHECK", questionCount: 5 },
    { sessionKind: "OTHER" },
  ])("rejects incompatible or unknown session kinds %j", async (body) => {
    const response = await POST(jsonRequest({ topicId, ...body }));
    expect(response.status).toBe(400);
    expect(createGeneralPracticeSession).not.toHaveBeenCalled();
    expect(createPracticeSession).not.toHaveBeenCalled();
  });

  it("requires an account for topic practice and creates no guest session for it", async () => {
    const response = await POST(jsonRequest({ mode: "GENERAL", topicId, questionCount: 5 }));
    expect(response.status).toBe(401);
    expect(createGeneralPracticeSession).not.toHaveBeenCalled();
    expect(createGuestSession).not.toHaveBeenCalled();
  });

  it("creates General practice for the verified user with topicId and questionCount", async () => {
    getRequestUser.mockResolvedValue({ id: "verified-user" });
    createGeneralPracticeSession.mockResolvedValue(generalResult);

    const response = await POST(jsonRequest({
      mode: "GENERAL",
      userId: "caller-controlled-user",
      topicId,
      difficulty: "INTERMEDIATE",
      questionCount: 3,
    }));

    expect(response.status).toBe(201);
    expect(createGeneralPracticeSession).toHaveBeenCalledWith(user, topicId, 3);
    expect(await response.json()).toEqual({ ...generalResult, mode: "GENERAL", status: "IN_PROGRESS" });
  });

  it("defaults General questionCount to five when omitted", async () => {
    getRequestUser.mockResolvedValue({ id: "verified-user" });
    createGeneralPracticeSession.mockResolvedValue(generalResult);

    const response = await POST(jsonRequest({ topicId }));

    expect(response.status).toBe(201);
    expect(createGeneralPracticeSession).toHaveBeenCalledWith(user, topicId, 5);
  });

  it("returns 400 when the topic does not have enough questions", async () => {
    getRequestUser.mockResolvedValue({ id: "verified-user" });
    createGeneralPracticeSession.mockRejectedValue(new InsufficientTopicQuestionsError(topicId, 5, 2));

    const response = await POST(jsonRequest({ mode: "GENERAL", topicId, questionCount: 5 }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Chủ đề này chỉ có 2 câu hỏi khả dụng; cần 5 câu." });
  });

  it("rejects invalid General questionCount values", async () => {
    getRequestUser.mockResolvedValue({ id: "verified-user" });

    const response = await POST(jsonRequest({ mode: "GENERAL", topicId, questionCount: 21 }));

    expect(response.status).toBe(400);
    expect(createGeneralPracticeSession).not.toHaveBeenCalled();
  });

  it("creates guest IELTS under a guest session, with no token in the response body", async () => {
    createPracticeSession.mockResolvedValue({ sessionId: "ielts-session", questions: [] });

    const response = await POST(jsonRequest({ mode: "IELTS", questionCount: 5 }));

    expect(response.status).toBe(201);
    expect(createPracticeSession).toHaveBeenCalledWith(guest);
    expect(await response.json()).toEqual({ sessionId: "ielts-session", mode: "IELTS", questions: [], status: "IN_PROGRESS" });
  });

  it("creates IELTS for the verified user without a guest session", async () => {
    getRequestUser.mockResolvedValue({ id: "verified-user" });
    createPracticeSession.mockResolvedValue({ sessionId: "ielts-session", questions: [] });

    const response = await POST(jsonRequest({ mode: "IELTS", questionCount: 5 }, "speakora_guest=leftover"));

    expect(response.status).toBe(201);
    expect(createGuestSession).not.toHaveBeenCalled();
    expect(findActiveGuestSession).not.toHaveBeenCalled();
    expect(createPracticeSession).toHaveBeenCalledWith(user);
  });

  it("still requires exactly five questions for IELTS sessions", async () => {
    const response = await POST(jsonRequest({ mode: "IELTS", questionCount: 3 }));

    expect(response.status).toBe(400);
    expect(createPracticeSession).not.toHaveBeenCalled();
  });
});

function jsonRequest(body: unknown, cookie?: string) {
  return new Request("http://localhost/api/practice/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
}
