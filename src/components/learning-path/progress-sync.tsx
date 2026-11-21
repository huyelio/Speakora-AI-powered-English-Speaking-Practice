"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import type { RoadmapReward } from "../../modules/learning-path/types";
import { roadmapApi } from "./api";
import { useCelebrate } from "./celebration";

/**
 * Asks the server to record speaking completions it can verify, then refreshes when something changed. Page GETs stay
 * read-only; this POST takes no client data, so it cannot mark anything done by itself. On a step page, each speaking
 * completion it records is celebrated with its XP.
 */
export function ProgressSync() {
  const router = useRouter();
  const celebrate = useCelebrate();
  useEffect(() => {
    let cancelled = false;
    roadmapApi<{ updated: number; rewards?: RoadmapReward[] }>("/sync")
      .then((result) => {
        if (cancelled || result.updated === 0) return;
        for (const reward of result.rewards ?? []) celebrate?.(reward);
        router.refresh();
      })
      .catch(() => { /* Sync is retried on the next visit; the page still shows the saved state. */ });
    return () => { cancelled = true; };
  }, [router, celebrate]);
  return null;
}
