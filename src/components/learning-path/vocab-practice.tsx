"use client";

import { ArrowRight, Check, RotateCcw, Volume2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n/client";
import {
  buildQuestion, buildRound, isCorrect,
  type PracticeQuestion, type PracticeWord, type VocabAnswers,
} from "../../modules/learning-path/vocab-practice";
import type { RoadmapReward } from "../../modules/learning-path/types";
import { roadmapApi } from "./api";
import { playAnswerTone, useCelebrate } from "./celebration";

function canSpeak() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** A model pronunciation from the browser; nothing is fetched or stored. */
function speak(text: string) {
  if (!canSpeak()) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  utterance.rate = 0.85;
  window.speechSynthesis.speak(utterance);
}

function SpeakButton({ text }: { text: string }) {
  const t = useT();
  return <button type="button" className="lp-speak" aria-label={t("Nghe cách đọc {0}", text)} onClick={() => speak(text)}><Volume2 aria-hidden="true" size={16} /></button>;
}

/**
 * The step's words, then a short practice: one question per word (meaning or listening), wrong answers come back at
 * the end. Only a passed practice is sent; the server checks it again before recording VOCAB as done.
 */
export function VocabPractice({ stepId, activityId, words, canPractice, reviewSourceSessionId }: {
  stepId: string; activityId: string; words: PracticeWord[]; canPractice: boolean;
  /** Review mode: the practice is saved as the review of this suggestion, not as the activity. */
  reviewSourceSessionId?: string;
}) {
  const t = useT();
  const router = useRouter();
  const celebrate = useCelebrate();
  const [queue, setQueue] = useState<PracticeQuestion[] | null>(null);
  const [answers, setAnswers] = useState<VocabAnswers>({});
  const [choice, setChoice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const advanceTimer = useRef<number | null>(null);

  const question = queue?.[0] ?? null;
  const learned = Object.keys(answers).length;
  const answered = choice !== null && question !== null;
  const right = answered && isCorrect(question, choice);

  useEffect(() => () => { if (advanceTimer.current) window.clearTimeout(advanceTimer.current); }, []);
  // A listening question plays as soon as it appears; the start or "Tiếp" click counts as the user gesture.
  useEffect(() => { if (question?.kind === "LISTEN" && choice === null) speak(question.word.en); }, [question, choice]);

  function start() {
    setAnswers({});
    setChoice(null);
    setError("");
    setQueue(buildRound(words, canSpeak()));
  }

  async function save(sheet: VocabAnswers) {
    setSaving(true);
    try {
      const result = reviewSourceSessionId
        ? await roadmapApi<{ reward?: RoadmapReward }>("/reviews", { stepId, activityId, sourceSessionId: reviewSourceSessionId, answers: sheet })
        : await roadmapApi<{ reward?: RoadmapReward }>(`/activities/${activityId}/acknowledge`, { stepId, answers: sheet });
      if (result.reward) celebrate?.(result.reward);
      // This component stays mounted through the refresh, so leave the saving state here instead of waiting for it.
      setSaved(true);
      setSaving(false);
      setQueue(null);
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("Không thể lưu tiến độ. Vui lòng thử lại."));
      setSaving(false);
    }
  }

  function next(nextAnswers: VocabAnswers, wasRight: boolean) {
    if (!queue || !question) return;
    // A missed word returns at the end as a meaning question, so the learner sees its meaning again.
    const rest = wasRight ? queue.slice(1) : [...queue.slice(1), buildQuestion(question.word, words, "MEANING")];
    setChoice(null);
    setQueue(rest);
    if (rest.length === 0) void save(nextAnswers);
  }

  function pick(option: string) {
    if (!question || choice !== null) return;
    setChoice(option);
    const correct = isCorrect(question, option);
    playAnswerTone(correct);
    if (!correct) return;
    const nextAnswers = { ...answers, [question.word.en]: option };
    setAnswers(nextAnswers);
    advanceTimer.current = window.setTimeout(() => next(nextAnswers, true), 700);
  }

  if (!queue) {
    return (
      <>
        <ul className="lp-words">
          {words.map((word) => (
            <li key={word.en}><strong lang="en">{word.en}<SpeakButton text={word.en} /></strong><span>{word.vi}</span><em lang="en">{word.example}</em></li>
          ))}
        </ul>
        {saved && <p className="lp-quiz-saved" role="status"><Check aria-hidden="true" size={18} />{t("Đã lưu: bạn đã luyện xong {0} từ của bước này.", words.length)}</p>}
        {canPractice && !saved && (
          <div className="lp-activity-actions">
            <button className="a5-btn" type="button" onClick={start}>
              {reviewSourceSessionId ? t("Ôn lại {0} từ này", words.length) : t("Luyện {0} từ này", words.length)}<ArrowRight aria-hidden="true" size={18} />
            </button>
            <p className="lp-muted">{t("Trả lời đúng hết các từ để hoàn thành phần từ vựng. Từ trả lời sai sẽ được hỏi lại.")}</p>
          </div>
        )}
      </>
    );
  }

  const percent = Math.round((learned / words.length) * 100);
  return (
    <div className="lp-quiz">
      <div className="lp-quiz-top">
        <p>{t("Đã thuộc {0}/{1} từ", learned, words.length)}</p>
        <button type="button" className="a5-text-link" onClick={() => setQueue(null)} disabled={saving}>{t("Dừng luyện")}</button>
      </div>
      <div className="lp-quiz-bar" role="progressbar" aria-valuemin={0} aria-valuemax={words.length} aria-valuenow={learned}><span style={{ width: `${percent}%` }} /></div>

      {question ? (
        <div className={`lp-quiz-card${answered ? (right ? " is-right" : " is-wrong") : ""}`} key={`${question.word.en}-${queue.length}`}>
          {question.kind === "MEANING" ? <>
            <p className="lp-quiz-kicker">{t("Chọn từ tiếng Anh có nghĩa là")}</p>
            <p className="lp-quiz-prompt">{question.word.vi}</p>
          </> : <>
            <p className="lp-quiz-kicker">{t("Nghe rồi chọn từ bạn nghe được")}</p>
            <button type="button" className="lp-quiz-listen" onClick={() => speak(question.word.en)}><Volume2 aria-hidden="true" size={28} />{t("Nghe lại")}</button>
          </>}
          <div className="lp-quiz-options" role="group" aria-label={t("Đáp án")}>
            {question.options.map((option) => {
              const state = !answered ? "" : isCorrect(question, option) ? " is-correct" : option === choice ? " is-wrong" : " is-dim";
              return <button key={option} type="button" lang="en" className={`lp-quiz-option${state}`} disabled={answered} onClick={() => pick(option)}>
                {option}{state === " is-correct" && <Check aria-hidden="true" size={18} />}{state === " is-wrong" && <X aria-hidden="true" size={18} />}
              </button>;
            })}
          </div>
          <div className="lp-quiz-feedback" aria-live="polite">
            {answered && <>
              <p className={right ? "is-right" : "is-wrong"}>{right ? t("Chính xác!") : t("Chưa đúng, từ cần chọn là {0}. Từ này sẽ được hỏi lại.", question.word.en)}</p>
              <p className="lp-quiz-example"><span lang="en">{question.word.en}</span> · {question.word.vi} · <em lang="en">{question.word.example}</em><SpeakButton text={question.word.example} /></p>
              {!right && <button type="button" className="a5-btn" onClick={() => next(answers, false)}>{t("Tiếp")}<ArrowRight aria-hidden="true" size={18} /></button>}
            </>}
          </div>
        </div>
      ) : (
        <div className="lp-quiz-card lp-quiz-done" aria-live="polite">
          <p className="lp-quiz-prompt"><Check aria-hidden="true" size={28} />{saving ? t("Đang lưu…") : t("Bạn đã luyện xong {0} từ!", words.length)}</p>
          {error && <>
            <p className="lp-error" role="alert">{error}</p>
            <div className="lp-activity-actions">
              <button type="button" className="a5-btn" onClick={() => void save(answers)}>{t("Thử lưu lại")}</button>
              <button type="button" className="a5-btn a5-btn-ghost" onClick={start}><RotateCcw aria-hidden="true" size={16} />{t("Luyện lại từ đầu")}</button>
            </div>
          </>}
        </div>
      )}
    </div>
  );
}
