"use client";

import React, { useState } from "react";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useT } from "../../i18n/client";
import type { GrammarLessonSnapshot } from "../../modules/grammar/types";
import { ttsUrl } from "../audio/tts-client";
import { GrammarLesson } from "./grammar-lesson";

/** Library page of one lesson. "Đã học" here never touches the roadmap; the quiz and speaking parts are optional. */
export function GrammarLessonPage({ lesson, learnedAt }: { lesson: GrammarLessonSnapshot; learnedAt: string | null }) {
  const t = useT();
  const [learned, setLearned] = useState(Boolean(learnedAt));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function markLearned() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/grammar/items/${lesson.itemId}/learned`, { method: "POST" });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        setError(t.dynamic(typeof payload?.error === "string" ? payload.error : null) ?? t("Không thể lưu. Hãy thử lại."));
        return;
      }
      setLearned(true);
    } catch {
      setError(t("Không thể lưu. Hãy thử lại."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grammar-page">
      <Link className="a5-text-link gl-back" href="/grammar"><ArrowLeft aria-hidden size={16} />{t("Tất cả bài ngữ pháp")}</Link>
      <div className="a5-panel">
        <GrammarLesson
          lesson={lesson}
          audioUrl={(sentenceId) => ttsUrl("grammar", lesson.itemId, sentenceId)}
          footer={learned ? (
            <p className="gl-learned" role="status"><CheckCircle2 aria-hidden size={18} />{t("Đã học")}</p>
          ) : (
            <>
              <button type="button" className="a5-btn" disabled={busy} onClick={() => void markLearned()}>{busy ? t("Đang lưu...") : t("Mình đã học xong")}</button>
              {error ? <span className="gl-error" role="alert">{error}</span> : null}
            </>
          )}
        />
      </div>
    </div>
  );
}
