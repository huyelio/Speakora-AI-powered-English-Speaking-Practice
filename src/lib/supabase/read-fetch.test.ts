import { afterEach, expect, it, vi } from "vitest";
import { fetchWithReadRetry } from "./read-fetch";

afterEach(() => vi.unstubAllGlobals());

const resetError = () => new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });

it.each([
  ["GET", "/rest/v1/profiles"],
  ["POST", "/rest/v1/rpc/get_general_topic_availability"],
  ["POST", "/rest/v1/rpc/get_learner_topic_history"],
  ["POST", "/rest/v1/rpc/get_learner_xp_total"],
])("recovers a %s read at %s after a connection reset", async (method, path) => {
  let attempts = 0;
  vi.stubGlobal("fetch", async (_input: unknown, init?: RequestInit) => {
    expect(init?.body).toBe(method === "POST" ? '{"p_user_id":"owner"}' : undefined);
    if (++attempts === 1) throw resetError();
    return new Response('{"available":true}');
  });
  const result = await fetchWithReadRetry(`https://example.test${path}`, {
    method, body: method === "POST" ? '{"p_user_id":"owner"}' : undefined,
  });
  expect(await result.json()).toEqual({ available: true });
  expect(attempts).toBe(2);
});

it.each(["POST", "PATCH", "DELETE"])("never replays a %s mutation after a network failure", async (method) => {
  let attempts = 0;
  vi.stubGlobal("fetch", async () => { attempts++; throw resetError(); });
  await expect(fetchWithReadRetry("https://example.test/rest/v1/rpc/create_session", { method })).rejects.toThrow("fetch failed");
  expect(attempts).toBe(1);
});

it("bounds retries when the network stays unavailable", async () => {
  let attempts = 0;
  vi.stubGlobal("fetch", async () => { attempts++; throw resetError(); });
  await expect(fetchWithReadRetry("https://example.test/rest/v1/profiles")).rejects.toThrow("fetch failed");
  expect(attempts).toBe(3);
});

it("returns database errors without retrying or hiding them", async () => {
  let attempts = 0;
  vi.stubGlobal("fetch", async () => { attempts++; return new Response('{"code":"PGRST202"}', { status: 404 }); });
  const result = await fetchWithReadRetry("https://example.test/rest/v1/rpc/get_learner_topic_history", { method: "POST" });
  expect(result.status).toBe(404);
  expect(await result.json()).toEqual({ code: "PGRST202" });
  expect(attempts).toBe(1);
});

it("does not retry cancellation", async () => {
  let attempts = 0;
  vi.stubGlobal("fetch", async () => { attempts++; throw new DOMException("Cancelled", "AbortError"); });
  await expect(fetchWithReadRetry("https://example.test/rest/v1/profiles")).rejects.toMatchObject({ name: "AbortError" });
  expect(attempts).toBe(1);
});
