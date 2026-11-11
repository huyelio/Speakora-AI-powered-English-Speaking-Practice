import { beforeEach, describe, expect, it, vi } from "vitest";

const { checkAdmin, rpc } = vi.hoisted(() => ({ checkAdmin: vi.fn(), rpc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("../../../../../../modules/admin/auth", () => ({ checkAdmin }));
vi.mock("../../../../../../lib/supabase/server", () => ({ getSupabaseAdminClient: () => ({ rpc }) }));

import { POST } from "./route";

const userId = "6f2d4b9e-1c3a-4d5e-8f70-123456789abc";
const call = (body: unknown, id = userId) => POST(
  new Request(`http://localhost/api/admin/learners/${id}/lock`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  { params: Promise.resolve({ id }) },
);

describe("POST /api/admin/learners/[id]/lock", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkAdmin.mockResolvedValue({ kind: "admin", admin: { userId: "admin-1" } });
  });

  it("is closed to learners", async () => {
    checkAdmin.mockResolvedValue({ kind: "forbidden" });
    expect((await call({ reason: "spam" })).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("requires a reason before touching the database", async () => {
    const response = await call({ reason: "x" });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "INVALID_INPUT", details: { fields: { reason: expect.any(String) } } } });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("locks as the acting admin", async () => {
    rpc.mockResolvedValue({ data: { locked: true }, error: null });
    const response = await call({ reason: "Spam trong hội thoại" });
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("admin_lock_user", { p_actor: "admin-1", p_user_id: userId, p_reason: "Spam trong hội thoại" });
  });

  it("returns 409 when the account is already locked or belongs to an admin", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "ALREADY_LOCKED" } });
    expect((await call({ reason: "again please" })).status).toBe(409);
    rpc.mockResolvedValueOnce({ data: null, error: { message: "CANNOT_LOCK_SELF" } });
    const self = await call({ reason: "myself" });
    expect(self.status).toBe(409);
    expect(await self.json()).toMatchObject({ error: { code: "CANNOT_LOCK_SELF" } });
  });
});
