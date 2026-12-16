const RETRYABLE_METHODS = new Set(["GET", "HEAD"]);

/**
 * Retries a read whose connection failed before any response came back (a flaky network to Supabase).
 * Writes are never retried here: replaying them is the job of the idempotency keys and RPCs.
 */
export function createRetryingFetch(baseFetch: typeof fetch = fetch, attempts = 3, delayMs = 300): typeof fetch {
  return async (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (!RETRYABLE_METHODS.has(method)) return baseFetch(input, init);

    for (let attempt = 1; ; attempt++) {
      try {
        return await baseFetch(input, init);
      } catch (error) {
        if (attempt >= attempts || init?.signal?.aborted) throw error;
        await new Promise((resolve) => setTimeout(resolve, delayMs * attempt));
      }
    }
  };
}
