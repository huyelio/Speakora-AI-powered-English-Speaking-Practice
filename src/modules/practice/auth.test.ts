import { beforeEach, describe, expect, it, vi } from "vitest";

const { getRequestUser, findActiveGuestSession } = vi.hoisted(() => ({
  getRequestUser: vi.fn(),
  findActiveGuestSession: vi.fn(),
}));

vi.mock("../../lib/supabase/auth-server", () => ({ getRequestUser }));
vi.mock("../guest/session", () => ({ findActiveGuestSession }));

import { createGuestCredentials, hashToken } from "../guest/token";
import { authorizeSessionRecord, resolveSessionPrincipal } from "./auth";

const withCookie = (value: string) => new Request("http://localhost", { headers: { cookie: `theme=a5; speakora_guest=${value}` } });

describe("session principals", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("authorizes only the matching authenticated user owner", () => {
    const owner = { user_id: "u1", guest_session_id: null };

    expect(authorizeSessionRecord(owner, { kind: "user", userId: "u1" })).toBe(true);
    expect(authorizeSessionRecord(owner, { kind: "user", userId: "u2" })).toBe(false);
    expect(authorizeSessionRecord(owner, { kind: "guest", guestSessionId: "u1" })).toBe(false);
  });

  it("authorizes a guest by guest session, and never a legacy per-session token row", () => {
    const owner = { user_id: null, guest_session_id: "g1" };

    expect(authorizeSessionRecord(owner, { kind: "guest", guestSessionId: "g1" })).toBe(true);
    expect(authorizeSessionRecord(owner, { kind: "guest", guestSessionId: "g2" })).toBe(false);
    expect(authorizeSessionRecord(owner, { kind: "user", userId: "g1" })).toBe(false);
    expect(authorizeSessionRecord({ user_id: null, guest_session_id: null }, { kind: "guest", guestSessionId: "g1" })).toBe(false);
  });

  it("prefers the signed-in user over a leftover guest cookie", async () => {
    getRequestUser.mockResolvedValue({ id: "verified-user" });

    await expect(resolveSessionPrincipal(withCookie("guest-token"))).resolves.toEqual({ kind: "user", userId: "verified-user" });
    expect(findActiveGuestSession).not.toHaveBeenCalled();
  });

  it("resolves a guest from the cookie only when its guest session is active", async () => {
    getRequestUser.mockResolvedValue(null);
    findActiveGuestSession.mockResolvedValueOnce("g1");
    await expect(resolveSessionPrincipal(withCookie("guest-token"))).resolves.toEqual({ kind: "guest", guestSessionId: "g1" });
    expect(findActiveGuestSession).toHaveBeenCalledWith("guest-token");

    findActiveGuestSession.mockResolvedValueOnce(null); // expired, purging or unknown
    await expect(resolveSessionPrincipal(withCookie("guest-token"))).resolves.toBeNull();
  });

  it("ignores a bearer header: guest identity is the HttpOnly cookie only", async () => {
    getRequestUser.mockResolvedValue(null);
    findActiveGuestSession.mockResolvedValue(null);
    await expect(resolveSessionPrincipal(new Request("http://localhost", { headers: { authorization: "Bearer guest-token" } }))).resolves.toBeNull();
    expect(findActiveGuestSession).toHaveBeenCalledWith("");
  });
});

describe("guest session token", () => {
  it("stores only a SHA-256 of the token", () => {
    const credentials = createGuestCredentials();

    expect(credentials.hash).not.toBe(credentials.token);
    expect(credentials.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(credentials.token)).toBe(credentials.hash);
  });
});
