"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { roadmapApi } from "./api";

/**
 * Asks the server to record speaking completions it can verify, then refreshes when something changed. Page GETs stay
 * read-only; this POST takes no client data, so it cannot mark anything done by itself.
 */
export function ProgressSync() {
  const router = useRouter();
  useEffect(() => {
    let cancelled = false;
    roadmapApi<{ updated: number }>("/sync")
      .then((result) => { if (!cancelled && result.updated > 0) router.refresh(); })
      .catch(() => { /* Sync is retried on the next visit; the page still shows the saved state. */ });
    return () => { cancelled = true; };
  }, [router]);
  return null;
}
