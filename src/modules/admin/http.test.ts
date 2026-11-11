import { beforeEach, describe, expect, it, vi } from "vitest";

const { getRequestUser, getSupabaseAdminClient, maybeSingle } = vi.hoisted(() => ({
  getRequestUser: vi.fn(),
  getSupabaseAdminClient: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("../../lib/supabase/auth-server", () => ({ getRequestUser }));
vi.mock("../../lib/supabase/server", () => ({ getSupabaseAdminClient }));

import { adminRequest } from "./http";
import { AdminError, fromRpcError } from "./errors";

describe("adminRequest", () => {
  const eq = vi.fn();
  const from = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    const query = { select: vi.fn(() => query), eq, maybeSingle };
    eq.mockReturnValue(query);
    from.mockReturnValue(query);
    getSupabaseAdminClient.mockReturnValue({ from });
  });

  it("returns 401 without a signed-in user and never runs the handler", async () => {
    getRequestUser.mockResolvedValue(null);
    const work = vi.fn();
    const response = await adminRequest(work);
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: "UNAUTHORIZED" } });
    expect(work).not.toHaveBeenCalled();
  });

  it("returns 403 for a learner without the ADMIN role", async () => {
    getRequestUser.mockResolvedValue({ id: "learner-1" });
    maybeSingle.mockResolvedValue({ data: null, error: null });
    const work = vi.fn();
    const response = await adminRequest(work);
    expect(response.status).toBe(403);
    expect(from).toHaveBeenCalledWith("user_roles");
    expect(eq).toHaveBeenCalledWith("user_id", "learner-1");
    expect(work).not.toHaveBeenCalled();
  });

  it("runs the handler for an admin with no-store JSON", async () => {
    getRequestUser.mockResolvedValue({ id: "admin-1" });
    maybeSingle.mockResolvedValue({ data: { role: "ADMIN" }, error: null });
    const response = await adminRequest(async (admin) => ({ who: admin.userId }), 201);
    expect(response.status).toBe(201);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ who: "admin-1" });
  });

  it("maps AdminError to its status and hides unexpected errors behind 500", async () => {
    getRequestUser.mockResolvedValue({ id: "admin-1" });
    maybeSingle.mockResolvedValue({ data: { role: "ADMIN" }, error: null });
    const conflict = await adminRequest(async () => { throw new AdminError("VERSION_CONFLICT", "x", 409, { at: 1 }); });
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toEqual({ error: { code: "VERSION_CONFLICT", message: "x", details: { at: 1 } } });

    vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = await adminRequest(async () => { throw new Error("db password leaked here"); });
    expect(failure.status).toBe(500);
    expect(JSON.stringify(await failure.json())).not.toContain("password");
  });

  it("fails closed when the role lookup errors", async () => {
    getRequestUser.mockResolvedValue({ id: "admin-1" });
    maybeSingle.mockResolvedValue({ data: null, error: { message: "boom" } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const work = vi.fn();
    expect((await adminRequest(work)).status).toBe(500);
    expect(work).not.toHaveBeenCalled();
  });
});

describe("fromRpcError", () => {
  it("maps the bare codes raised by admin RPCs", () => {
    expect(fromRpcError({ message: "VERSION_CONFLICT" }, "x")).toMatchObject({ code: "VERSION_CONFLICT", status: 409 });
    expect(fromRpcError({ message: "NOT_FOUND" }, "x")).toMatchObject({ status: 404 });
    expect(fromRpcError({ message: "DUPLICATE_CODE" }, "x")).toMatchObject({ status: 409 });
    expect(fromRpcError({ message: "INVALID_REFERENCE" }, "x")).toMatchObject({ status: 400 });
    const other = fromRpcError({ message: "relation does not exist" }, "Unable to save.");
    expect(other).not.toBeInstanceOf(AdminError);
    expect(other.message).toBe("Unable to save.");
  });
});
