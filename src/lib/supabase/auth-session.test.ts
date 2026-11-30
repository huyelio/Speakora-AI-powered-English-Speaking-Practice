import { beforeEach, expect, it, vi } from "vitest";
import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { NextRequest } from "next/server";
import { fetchWithReadRetry } from "./read-fetch";

const mocks = vi.hoisted(() => ({ getUser: vi.fn(), createServerClient: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@supabase/ssr", () => ({ createServerClient: mocks.createServerClient }));
vi.mock("next/headers", () => ({ cookies: async () => ({ getAll: () => [], set: vi.fn() }) }));
vi.mock("./config", () => ({ getSupabaseConfiguration: () => ({ url: "https://example.test", publishableKey: "public" }) }));
import { createAuthServerClient, getRequestUser } from "./auth-server";
import { updateAuthSession } from "./auth-middleware";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.createServerClient.mockReturnValue({ auth: { getUser: mocks.getUser } });
});

it("uses network read retries in both cookie-backed auth clients", async () => {
  mocks.getUser.mockResolvedValue({ data: { user: { id: "owner" } }, error: null });
  await createAuthServerClient();
  await updateAuthSession(new NextRequest("http://localhost/vocabulary"));
  expect(mocks.createServerClient.mock.calls).toHaveLength(2);
  for (const [, , options] of mocks.createServerClient.mock.calls) {
    expect(options.global.fetch).toBe(fetchWithReadRetry);
  }
});

it.each([
  new AuthRetryableFetchError("fetch failed", 0),
  new AuthApiError("Unavailable", 503, "unexpected_failure"),
  new AuthApiError("Rate limited", 429, "over_request_rate_limit"),
  new Error("Unexpected verification failure"),
])("does not interpret temporary auth failure as signed out: %s", async (error) => {
  mocks.getUser.mockResolvedValue({ data: { user: null }, error });
  await expect(getRequestUser()).rejects.toMatchObject({ cause: error });
  const response = await updateAuthSession(new NextRequest("http://localhost/vocabulary"));
  expect(response.status).toBe(503);
  expect(response.headers.get("location")).toBeNull();
  expect(response.cookies.getAll()).toEqual([]);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("retry-after")).toBe("3");
});

it.each([
  new AuthSessionMissingError(),
  new AuthApiError("Invalid JWT", 401, "bad_jwt"),
  new AuthApiError("Invalid refresh token", 400, "refresh_token_not_found"),
])("still redirects genuinely unauthenticated requests: %s", async (error) => {
  mocks.getUser.mockResolvedValue({ data: { user: null }, error });
  expect(await getRequestUser()).toBeNull();
  const response = await updateAuthSession(new NextRequest("http://localhost/vocabulary"));
  expect(response.status).toBe(307);
  expect(response.headers.get("location")).toBe("http://localhost/auth/sign-in?next=%2Fvocabulary");
});

it("preserves cookies refreshed before a temporary verification failure", async () => {
  mocks.createServerClient.mockImplementation((_url, _key, options) => {
    options.cookies.setAll([{ name: "refreshed-session", value: "new-token", options: { httpOnly: true, path: "/" } }]);
    return { auth: { getUser: mocks.getUser } };
  });
  mocks.getUser.mockResolvedValue({ data: { user: null }, error: new AuthRetryableFetchError("fetch failed", 0) });
  const response = await updateAuthSession(new NextRequest("http://localhost/vocabulary"));
  expect(response.status).toBe(503);
  expect(response.cookies.get("refreshed-session")?.value).toBe("new-token");
  expect(response.headers.get("location")).toBeNull();
});

it("keeps a verified learner on the requested page", async () => {
  mocks.getUser.mockResolvedValue({ data: { user: { id: "owner" } }, error: null });
  expect(await getRequestUser()).toEqual({ id: "owner" });
  const response = await updateAuthSession(new NextRequest("http://localhost/vocabulary"));
  expect(response.headers.get("location")).toBeNull();
  expect(response.headers.get("x-middleware-next")).toBe("1");
});
