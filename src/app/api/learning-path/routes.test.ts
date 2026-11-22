import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getRequestUser: vi.fn(),
  previewRoadmap: vi.fn(),
  confirmRoadmap: vi.fn(),
  updateRoadmapMinutes: vi.fn(),
  syncCompletions: vi.fn(),
  reconcileTodayPlan: vi.fn(),
  acknowledgeActivity: vi.fn(),
  acknowledgeReview: vi.fn(),
  launchSpeaking: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("../../../lib/supabase/auth-server", () => ({ getRequestUser: mocks.getRequestUser }));
vi.mock("../../../modules/learning-path/repository", () => mocks);

import { RoadmapError } from "../../../modules/learning-path/errors";
import { POST as acknowledge } from "./activities/[activityId]/acknowledge/route";
import { POST as launch } from "./activities/[activityId]/launch/route";
import { POST as confirm } from "./confirm/route";
import { POST as preview } from "./preview/route";
import { POST as reviews } from "./reviews/route";
import { PATCH as settings } from "./settings/route";
import { POST as sync } from "./sync/route";

const user = "10000000-0000-4000-8000-000000000001";
const stepId = "6f2d4b9e-1c3a-4d5e-8f70-123456789abc";
const requestId = "7f2d4b9e-1c3a-4d5e-8f70-123456789abc";
const body = (value: unknown) => new Request("http://localhost/api/learning-path", { method: "POST", body: JSON.stringify(value) });
const params = (activityId: string) => ({ params: Promise.resolve({ activityId }) });
const settingsBody = { goalCode: "DAILY_COMMUNICATION", contentLevel: "A1", minutesPerDay: 15 };

describe("learning path API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getRequestUser.mockResolvedValue({ id: user });
    mocks.reconcileTodayPlan.mockResolvedValue(false);
  });

  it("refuses signed-out (or locked) requests before any work (TC-20)", async () => {
    mocks.getRequestUser.mockResolvedValue(null);
    const responses = await Promise.all([
      preview(body(settingsBody)), confirm(body({ ...settingsBody, requestId })), settings(body({ minutesPerDay: 10, expectedRevision: 1 })), sync(),
      acknowledge(body({ stepId }), params("A1_GREETINGS_VOCAB")), launch(body({ stepId, requestId }), params("A1_GREETINGS_SPEAKING")),
    ]);
    for (const response of responses) {
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ code: "UNAUTHENTICATED" });
    }
    for (const fn of [mocks.previewRoadmap, mocks.confirmRoadmap, mocks.updateRoadmapMinutes, mocks.syncCompletions, mocks.acknowledgeActivity, mocks.launchSpeaking]) {
      expect(fn).not.toHaveBeenCalled();
    }
  });

  it("validates settings, request ids and minutes", async () => {
    for (const response of await Promise.all([
      preview(body({ ...settingsBody, minutesPerDay: 12 })),
      preview(body({ ...settingsBody, goalCode: "IELTS" })),
      confirm(body({ ...settingsBody, requestId: "nope" })),
      settings(body({ minutesPerDay: 10, expectedRevision: 0 })),
      launch(body({ stepId, requestId, repeat: "yes" }), params("A1_GREETINGS_SPEAKING")),
      acknowledge(body({ stepId, answers: ["hello"] }), params("A1_GREETINGS_VOCAB")),
      acknowledge(body({ stepId, answers: { hello: 1 } }), params("A1_GREETINGS_VOCAB")),
      acknowledge(body({ stepId, answers: {} }), params("A1_GREETINGS_VOCAB")),
      preview(new Request("http://localhost", { method: "POST", body: "{" })),
    ])) {
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ code: "INVALID_INPUT" });
    }
    expect((await acknowledge(body({ stepId }), params("../etc"))).status).toBe(404);
  });

  it("passes the signed-in user and parsed input to the module", async () => {
    mocks.confirmRoadmap.mockResolvedValue({ roadmapId: "r1", revision: 1, replayed: false });
    const response = await confirm(body({ ...settingsBody, requestId: requestId.toUpperCase(), expectedRevision: 2 }));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(mocks.confirmRoadmap).toHaveBeenCalledWith(user, { ...settingsBody, requestId, expectedRevision: 2 });

    mocks.launchSpeaking.mockResolvedValue({ sessionId: "s1", nextUrl: "/practice/s1" });
    await launch(body({ stepId, requestId, repeat: true }), params("A1_GREETINGS_SPEAKING"));
    expect(mocks.launchSpeaking).toHaveBeenCalledWith(user, { stepId, requestId, repeat: true, activityId: "A1_GREETINGS_SPEAKING" });

    mocks.acknowledgeActivity.mockResolvedValue({ status: "DONE" });
    await acknowledge(body({ stepId }), params("A1_GREETINGS_GRAMMAR"));
    expect(mocks.acknowledgeActivity).toHaveBeenCalledWith(user, stepId, "A1_GREETINGS_GRAMMAR", undefined);
    await acknowledge(body({ stepId, answers: { hello: "hello" } }), params("A1_GREETINGS_VOCAB"));
    expect(mocks.acknowledgeActivity).toHaveBeenCalledWith(user, stepId, "A1_GREETINGS_VOCAB", { hello: "hello" });

    const reward = { stepId, activityId: "A1_GREETINGS_SPEAKING", activityXp: 10, stepXp: 30, stepCompleted: true, totalXp: 40, level: 1, previousLevel: 1 };
    mocks.syncCompletions.mockResolvedValue({ updated: 1, rewards: [reward] });
    expect(await (await sync()).json()).toEqual({ updated: 1, rewards: [reward] });
    expect(mocks.syncCompletions).toHaveBeenCalledWith(user);
    // Today's plan is reconciled after the completions; a change counts as an update, a failure does not break sync.
    expect(mocks.reconcileTodayPlan).toHaveBeenCalledWith(user);
    mocks.syncCompletions.mockResolvedValue({ updated: 0, rewards: [] });
    mocks.reconcileTodayPlan.mockResolvedValue(true);
    expect(await (await sync()).json()).toEqual({ updated: 1, rewards: [] });
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.reconcileTodayPlan.mockRejectedValue(new Error("plan conflict"));
    expect(await (await sync()).json()).toEqual({ updated: 0, rewards: [] });
  });

  it("reads review requests: the suggestion's source session, the activity and VOCAB answers", async () => {
    const sourceSessionId = "8f2d4b9e-1c3a-4d5e-8f70-123456789abc";
    for (const response of await Promise.all([
      reviews(body({ stepId, activityId: "A1_GREETINGS_GRAMMAR" })),
      reviews(body({ stepId, activityId: "../x", sourceSessionId })),
      reviews(body({ stepId, activityId: "A1_GREETINGS_VOCAB", sourceSessionId, answers: {} })),
      launch(body({ stepId, requestId, review: { sourceSessionId, tag: "TRAVEL" } }), params("A1_GREETINGS_SPEAKING")),
    ])) {
      expect(response.status).toBe(400);
    }
    expect(mocks.acknowledgeReview).not.toHaveBeenCalled();

    mocks.acknowledgeReview.mockResolvedValue({ recorded: true });
    expect(await (await reviews(body({ stepId, activityId: "A1_GREETINGS_VOCAB", sourceSessionId, answers: { hello: "hello" } }))).json()).toEqual({ recorded: true });
    expect(mocks.acknowledgeReview).toHaveBeenCalledWith(user, { stepId, activityId: "A1_GREETINGS_VOCAB", sourceSessionId, answers: { hello: "hello" } });

    mocks.launchSpeaking.mockResolvedValue({ sessionId: "s2", nextUrl: "/practice/s2" });
    await launch(body({ stepId, requestId, review: { sourceSessionId, tag: "FLUENCY" } }), params("A1_GREETINGS_SPEAKING"));
    expect(mocks.launchSpeaking).toHaveBeenCalledWith(user, {
      stepId, requestId, repeat: false, review: { sourceSessionId, tag: "FLUENCY" }, activityId: "A1_GREETINGS_SPEAKING",
    });
  });

  it("maps known errors to their status and hides unknown ones", async () => {
    mocks.acknowledgeActivity.mockRejectedValue(new RoadmapError("INVALID_ACTIVITY_TYPE"));
    expect((await acknowledge(body({ stepId }), params("A1_GREETINGS_SPEAKING"))).status).toBe(400);
    mocks.updateRoadmapMinutes.mockRejectedValue(new RoadmapError("CONFLICT_REVISION"));
    const conflict = await settings(body({ minutesPerDay: 10, expectedRevision: 1 }));
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({ code: "CONFLICT_REVISION" });

    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.syncCompletions.mockRejectedValue(new Error("connection reset with secret detail"));
    const failure = await sync();
    expect(failure.status).toBe(500);
    expect(JSON.stringify(await failure.json())).not.toContain("secret");
  });
});
