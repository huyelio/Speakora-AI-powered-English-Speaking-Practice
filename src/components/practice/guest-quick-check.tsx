"use client";

import { ArrowRight, Clock, Mic, Sparkles } from "lucide-react";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { useT } from "../../i18n/client";
import type { ClientPracticeSession } from "../../modules/practice/types";
import { topicDisplayName } from "../../modules/topics/display-name";
import { Brand } from "../ui/brand";
import { GUEST_SESSION_STORAGE_KEY, PracticeSession } from "./practice-session";
import { recoverGuestSession } from "./session-model";
import "./guest-quick-check.css";

type Topic = { id: string; slug: string; name: string };

/**
 * Quick Check for a guest (UC-08): intro, topic choice, then the shared practice session. The guest is identified by
 * the HttpOnly cookie the server sets on the first session; the browser only keeps the session id and questions, so
 * a reload resumes the check.
 */
export function GuestQuickCheck({ topics }: { topics: Topic[] }) {
  const t = useT();
  const [topicId, setTopicId] = useState(() => (topics.find((topic) => topic.slug === "daily-routine") ?? topics[0])?.id ?? "");
  const [session, setSession] = useState<ClientPracticeSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(GUEST_SESSION_STORAGE_KEY);
      const recovered = raw ? recoverGuestSession(raw) : null;
      if (recovered?.sessionKind === "QUICK_CHECK") setSession(recovered);
    } catch {
      // Storage can be unavailable (private mode); the guest simply starts again.
    }
  }, []);

  async function start() {
    if (busy || !topicId) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/practice/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionKind: "QUICK_CHECK", topicId }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof body.error === "string" ? body.error : t("Không thể bắt đầu kiểm tra nhanh."));
      const next: ClientPracticeSession = { ...body, currentQuestionIndex: 0, topic: body.questions[0]?.topic ?? null };
      try { sessionStorage.setItem(GUEST_SESSION_STORAGE_KEY, JSON.stringify(next)); } catch { /* resume is best effort */ }
      setSession(next);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : t("Không thể bắt đầu. Hãy thử lại."));
    } finally {
      setBusy(false);
    }
  }

  function leave() {
    try { sessionStorage.removeItem(GUEST_SESSION_STORAGE_KEY); } catch { /* nothing to clear */ }
    setSession(null);
  }

  if (session) return <PracticeSession initialSession={session} principalKind="guest" onExit={leave} />;

  return (
    <main className="guest-check">
      <header className="guest-check-top"><Brand compact /></header>
      <section className="a5-panel guest-check-card" aria-labelledby="guest-check-title">
        <span className="a5-badge"><Sparkles aria-hidden size={15} />{t("Dùng thử, không cần tài khoản")}</span>
        <h1 id="guest-check-title">{t("Kiểm tra trình độ nói")}</h1>
        <p className="guest-check-lead">{t("Trả lời 3 câu hỏi ngắn bằng giọng nói. Speakora ước tính trình độ CEFR của bạn và gợi ý nên học gì trước.")}</p>
        <ul className="guest-check-facts">
          <li><Mic aria-hidden size={18} />{t("Cần micro. Bạn có thể nghe lại và ghi lại trước khi gửi.")}</li>
          <li><Clock aria-hidden size={18} />{t("Khoảng 3–5 phút. Kết quả được giữ 24 giờ trên trình duyệt này.")}</li>
        </ul>
        <p className="guest-check-note">{t("Mức CEFR chỉ là ước tính để tham khảo, không phải chứng chỉ.")}</p>

        {topics.length ? (
          <fieldset className="guest-check-topics" disabled={busy}>
            <legend>{t("Chọn chủ đề bạn muốn nói")}</legend>
            {topics.map((topic) => (
              <label key={topic.id} className="guest-check-topic" data-checked={topic.id === topicId ? "" : undefined}>
                <input type="radio" name="topic" value={topic.id} checked={topic.id === topicId} onChange={() => setTopicId(topic.id)} />
                {t.dynamic(topicDisplayName(topic.slug, topic.name))}
              </label>
            ))}
          </fieldset>
        ) : <p role="alert">{t("Chưa có bộ câu kiểm tra nhanh. Hãy quay lại sau.")}</p>}

        {error ? <p className="guest-check-error" role="alert">{t.dynamic(error)}</p> : null}
        <div className="guest-check-actions">
          <button type="button" className="a5-btn" disabled={busy || !topicId} onClick={() => void start()}>
            {busy ? t("Đang chuẩn bị…") : t("Bắt đầu kiểm tra")}<ArrowRight aria-hidden size={18} />
          </button>
          <span>{t("Đã có tài khoản?")} <Link className="a5-text-link" href="/auth/sign-in">{t("Đăng nhập")}</Link></span>
        </div>
      </section>
    </main>
  );
}
