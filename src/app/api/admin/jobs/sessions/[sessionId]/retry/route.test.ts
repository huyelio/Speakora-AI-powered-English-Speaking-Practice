import { beforeEach, describe, expect, it, vi } from "vitest";

const { checkAdmin, rpc } = vi.hoisted(() => ({ checkAdmin: vi.fn(), rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("../../../../../../../modules/admin/auth", () => ({ checkAdmin }));
vi.mock("../../../../../../../lib/supabase/server", () => ({ getSupabaseAdminClient: () => ({ rpc }) }));

import { POST } from "./route";

const sessionId = "6f2d4b9e-1c3a-4d5e-8f70-123456789abc";
const call = (id: string) => POST(new Request(`http://localhost/api/admin/jobs/sessions/${id}/retry`, { method: "POST" }), { params: Promise.resolve({ sessionId: id }) });

describe("POST /api/admin/jobs/sessions/[sessionId]/retry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkAdmin.mockResolvedValue({ kind: "admin", admin: { userId: "admin-1" } });
  });

  it("is closed to learners", async () => {
    checkAdmin.mockResolvedValue({ kind: "forbidden" });
    expect((await call(sessionId)).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("rejects a malformed session id without calling the database", async () => {
    expect((await call("not-a-uuid")).status).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("returns the retried count as the acting admin", async () => {
    rpc.mockResolvedValue({ data: { retried: 3 }, error: null });
    const response = await call(sessionId);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ retried: 3 });
    expect(rpc).toHaveBeenCalledWith("admin_retry_session_jobs", { p_actor: "admin-1", p_session_id: sessionId });
  });

  it("answers 409 when the session has nothing left to retry", async () => {
    rpc.mockResolvedValue({ data: { retried: 0 }, error: null });
    const response = await call(sessionId);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "NOT_RETRYABLE" } });
  });
});
