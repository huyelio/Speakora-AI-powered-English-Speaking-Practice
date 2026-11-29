"use client";

import { ArrowRight, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useRef, useState } from "react";
import { useT } from "../../i18n/client";
import type { ReviewSkillTag } from "../../modules/learning-path/catalog/types";
import type { RoadmapReward } from "../../modules/learning-path/types";
import { roadmapApi } from "./api";
import { useCelebrate } from "./celebration";

/** "Mình đã học xong" for VOCAB / GRAMMAR_TIP. It records participation only, not mastery. */
export function AcknowledgeButton({ stepId, activityId }: { stepId: string; activityId: string }) {
  const t = useT();
  const router = useRouter();
  const celebrate = useCelebrate();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function acknowledge() {
    setPending(true);
    setError("");
    try {
      const result = await roadmapApi<{ reward?: RoadmapReward }>(`/activities/${activityId}/acknowledge`, { stepId });
      if (result.reward) celebrate?.(result.reward);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("Không thể lưu tiến độ. Vui lòng thử lại."));
      setPending(false);
    }
  }

  return (
    <div className="lp-activity-actions">
      <button className="a5-btn" type="button" disabled={pending} onClick={() => void acknowledge()}>
        <Check aria-hidden="true" size={18} />{pending ? t("Đang lưu…") : t("Mình đã học xong")}
      </button>
      {error && <p className="lp-error" role="alert">{error}</p>}
    </div>
  );
}

/**
 * Opens the assigned speaking session. The server picks the questions and binds the session to this activity;
 * the request id is kept across retries so a lost response cannot create a second session.
 */
export function SpeakingLaunch({ stepId, activityId, label, repeat = false, review }: {
  stepId: string; activityId: string; label: string; repeat?: boolean; review?: { sourceSessionId: string; tag: ReviewSkillTag };
}) {
  const t = useT();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef<string | null>(null);

  async function launch() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      requestId.current ??= crypto.randomUUID();
      const result = await roadmapApi<{ nextUrl: string }>(`/activities/${activityId}/launch`, { stepId, requestId: requestId.current, repeat, ...(review ? { review } : {}) });
      router.push(result.nextUrl);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("Không thể tạo phiên. Hãy thử lại."));
      setPending(false);
    }
  }

  return (
    <>
      <button className={repeat ? "a5-btn a5-btn-ghost" : "a5-btn"} type="button" disabled={pending} onClick={() => void launch()}>
        {pending ? t("Đang chuẩn bị phiên…") : label}{!repeat && <ArrowRight aria-hidden="true" size={20} />}
      </button>
      {error && <p className="lp-error" role="alert">{error}</p>}
    </>
  );
}

/** "Mình đã ôn xong" for a grammar review: a separate record, the original completion stays as it is. */
export function ReviewDoneButton({ stepId, activityId, sourceSessionId }: { stepId: string; activityId: string; sourceSessionId: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function done() {
    setPending(true);
    setError("");
    try {
      await roadmapApi("/reviews", { stepId, activityId, sourceSessionId });
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("Không thể lưu tiến độ. Vui lòng thử lại."));
      setPending(false);
    }
  }

  return (
    <div className="lp-activity-actions">
      <button className="a5-btn" type="button" disabled={pending} onClick={() => void done()}>
        <Check aria-hidden="true" size={18} />{pending ? t("Đang lưu…") : t("Mình đã ôn xong")}
      </button>
      {error && <p className="lp-error" role="alert">{error}</p>}
    </div>
  );
}

/**
 * "Luyện các từ này" for a pronunciation review: opens a word pronunciation session of the suggested words. The
 * review is recorded on a later sync once that session is completed.
 */
export function PronunciationReviewLaunch({ stepId }: { stepId: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    if (pending) return;
    setPending(true);
    setError("");
    try {
      const result = await roadmapApi<{ nextUrl: string }>("/reviews/pronunciation", { stepId });
      router.push(result.nextUrl);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("Không thể tạo phiên. Hãy thử lại."));
      setPending(false);
    }
  }

  return (
    <div className="lp-activity-actions">
      <button className="a5-btn" type="button" disabled={pending} onClick={() => void start()}>
        {pending ? t("Đang chuẩn bị phiên…") : t("Luyện các từ này")}<ArrowRight aria-hidden="true" size={20} />
      </button>
      {error && <p className="lp-error" role="alert">{error}</p>}
    </div>
  );
}
