// These RPCs are reads even though PostgREST sends them using POST.
const readRpcPaths = new Set([
  "/rest/v1/rpc/get_general_topic_availability",
  "/rest/v1/rpc/get_learner_topic_history",
  "/rest/v1/rpc/get_learner_xp_total",
]);

/** Retry transport failures only; never replay writes or conceal database errors. */
export const fetchWithReadRetry: typeof fetch = async (input, init) => {
  const request = input instanceof Request ? input : null;
  const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
  const url = new URL(request?.url ?? String(input));
  const isRead = method === "GET" || method === "HEAD"
    || (method === "POST" && readRpcPaths.has(url.pathname));
  const signal = init?.signal ?? request?.signal;

  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(request ? request.clone() : input, init);
    } catch (error) {
      const isNetworkFailure = error instanceof TypeError && error.message === "fetch failed";
      if (!isRead || !isNetworkFailure || signal?.aborted || attempt >= 2) throw error;
      await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
    }
  }
};
