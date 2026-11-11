import { browserT } from "../../i18n/translate";

export class RoadmapApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) { super(message); }
}

/** Calls a learning-path route; failures carry the server's Vietnamese message (translated when known) and code. */
export async function roadmapApi<T>(path: string, body?: unknown, method = "POST"): Promise<T> {
  const response = await fetch(`/api/learning-path${path}`, {
    method, cache: "no-store", headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  const t = browserT();
  if (!response.ok) throw new RoadmapApiError(t.dynamic(data.error ?? "Không thể xử lý yêu cầu. Hãy thử lại."), response.status, data.code);
  return data as T;
}
