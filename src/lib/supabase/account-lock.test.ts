import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSupabaseAdminClient, maybeSingle, eq, getClaims, isAccountLockedMock } = vi.hoisted(() => ({
  getSupabaseAdminClient: vi.fn(),
  maybeSingle: vi.fn(),
  eq: vi.fn(),
  getClaims: vi.fn(),
  isAccountLockedMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("./server", () => ({ getSupabaseAdminClient }));

import { isAccountLocked } from "./account-lock";

describe("isAccountLocked", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const query = { select: vi.fn(() => query), eq, maybeSingle };
    eq.mockReturnValue(query);
    getSupabaseAdminClient.mockReturnValue({ from: vi.fn(() => query) });
  });

  it("reads the lock by primary key", async () => {
    maybeSingle.mockResolvedValue({ data: { user_id: "u1" }, error: null });
    await expect(isAccountLocked("u1")).resolves.toBe(true);
    expect(eq).toHaveBeenCalledWith("user_id", "u1");
    maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(isAccountLocked("u2")).resolves.toBe(false);
  });

  it("fails open and logs when the lookup errors (decision 2026-11-04)", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    maybeSingle.mockResolvedValue({ data: null, error: { message: "timeout" } });
    await expect(isAccountLocked("u3")).resolves.toBe(false);
    getSupabaseAdminClient.mockImplementation(() => { throw new Error("SECRET_KEY missing"); });
    await expect(isAccountLocked("u4")).resolves.toBe(false);
    expect(log).toHaveBeenCalledTimes(2);
  });
});

describe("getRequestUser", () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.doMock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));
    vi.doMock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getClaims } }) }));
    vi.doMock("./config", () => ({ getSupabaseConfiguration: () => ({ url: "http://x", publishableKey: "k" }) }));
    vi.doMock("./account-lock", () => ({ isAccountLocked: isAccountLockedMock }));
  });

  it("treats a locked account as signed out", async () => {
    getClaims.mockResolvedValue({ data: { claims: { sub: "u1" } }, error: null });
    isAccountLockedMock.mockResolvedValue(true);
    const { getRequestUser } = await import("./auth-server");
    await expect(getRequestUser()).resolves.toBeNull();
  });

  it("returns the user when not locked, and never looks up a lock without a user", async () => {
    getClaims.mockResolvedValue({ data: { claims: { sub: "u1" } }, error: null });
    isAccountLockedMock.mockResolvedValue(false);
    const first = await import("./auth-server");
    await expect(first.getRequestUser()).resolves.toEqual({ id: "u1" });

    vi.resetModules();
    isAccountLockedMock.mockClear();
    getClaims.mockResolvedValue({ data: null, error: null });
    const second = await import("./auth-server");
    await expect(second.getRequestUser()).resolves.toBeNull();
    expect(isAccountLockedMock).not.toHaveBeenCalled();
  });
});
