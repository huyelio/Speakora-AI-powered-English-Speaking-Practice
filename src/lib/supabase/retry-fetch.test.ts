import { describe, expect, it, vi } from "vitest";
import { createRetryingFetch } from "./retry-fetch";

const ok = () => new Response("ok");

describe("createRetryingFetch", () => {
  it("retries a GET whose connection failed, then returns the response", async () => {
    const base = vi.fn().mockRejectedValueOnce(new TypeError("fetch failed")).mockResolvedValueOnce(ok());
    const response = await createRetryingFetch(base, 3, 0)("https://example.test/rest/v1/profiles");
    expect(await response.text()).toBe("ok");
    expect(base).toHaveBeenCalledTimes(2);
  });

  it("gives up after the last attempt", async () => {
    const base = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    await expect(createRetryingFetch(base, 3, 0)("https://example.test")).rejects.toThrow("fetch failed");
    expect(base).toHaveBeenCalledTimes(3);
  });

  it("never retries a write", async () => {
    const base = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    await expect(createRetryingFetch(base, 3, 0)("https://example.test/rest/v1/rpc/x", { method: "POST" })).rejects.toThrow();
    expect(base).toHaveBeenCalledTimes(1);
  });

  it("does not retry an HTTP error response", async () => {
    const base = vi.fn().mockResolvedValue(new Response("nope", { status: 500 }));
    const response = await createRetryingFetch(base, 3, 0)("https://example.test");
    expect(response.status).toBe(500);
    expect(base).toHaveBeenCalledTimes(1);
  });
});
