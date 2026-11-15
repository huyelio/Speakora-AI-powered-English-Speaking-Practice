"use client";

import { Check, ChevronRight, Eye, LoaderCircle, Mic, PencilLine, RotateCcw, TriangleAlert, Volume2, X } from "lucide-react";
import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { useT } from "../../i18n/client";
import { msg } from "../../i18n/translate";
import type { GrammarLessonContent, GrammarQuizQuestion, PatternForm } from "../../modules/grammar/types";
import { fetchTtsObjectUrl } from "../audio/tts-client";
import "./grammar.css";

const formLabels: Record<PatternForm, string> = {
  AFFIRMATIVE: msg("Khẳng định"),
  NEGATIVE: msg("Phủ định"),
  QUESTION: msg("Dạng câu hỏi"),
};

/** Plays one sentence at a time and keeps fetched audio for the life of the page. */
function useSentencePlayer(audioUrl: ((sentenceId: string) => string) | undefined) {
  const cache = useRef(new Map<string, string>());
  const current = useRef<HTMLAudioElement | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    current.current?.pause();
    cache.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  async function play(sentenceId: string) {
    if (!audioUrl) return;
    setError(null);
    current.current?.pause();
    try {
      let url = cache.current.get(sentenceId);
      if (!url) {
        setLoading(sentenceId);
        url = await fetchTtsObjectUrl(audioUrl(sentenceId));
        cache.current.set(sentenceId, url);
      }
      const audio = new Audio(url);
      current.current = audio;
      await audio.play();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : null);
    } finally {
      setLoading(null);
    }
  }

  return { enabled: Boolean(audioUrl), loading, error, play };
}

type Player = ReturnType<typeof useSentencePlayer>;

function PlayButton({ player, sentenceId, label }: { player: Player; sentenceId: string; label: string }) {
  if (!player.enabled) return null;
  const busy = player.loading === sentenceId;
  return (
    <button type="button" className="gl-play" aria-label={label} title={label} disabled={busy} onClick={() => void player.play(sentenceId)}>
      {busy ? <LoaderCircle aria-hidden className="gl-spin" size={18} /> : <Volume2 aria-hidden size={18} />}
    </button>
  );
}

/** Self-check only: which options to colour once the learner picks one. Nothing is sent or stored. */
export function quizOptionStates(question: GrammarQuizQuestion, chosen: number | null): ("right" | "wrong" | undefined)[] {
  return question.options.map((_, optionIndex) => chosen === null ? undefined
    : optionIndex === question.answerIndex ? "right" : optionIndex === chosen ? "wrong" : undefined);
}

/** One question at a time, then a short tally. Answers live in this component only. */
function QuizPanel({ quiz }: { quiz: GrammarQuizQuestion[] }) {
  const t = useT();
  const [answers, setAnswers] = useState<(number | null)[]>(() => quiz.map(() => null));
  const [index, setIndex] = useState(0);
  const restart = () => { setAnswers(quiz.map(() => null)); setIndex(0); };

  if (index >= quiz.length) {
    const right = answers.filter((answer, at) => answer === quiz[at].answerIndex).length;
    return (
      <div className="gl-quiz-done" role="status">
        <p>{t("Bạn đúng {0}/{1} câu.", right, quiz.length)}</p>
        <button type="button" className="a5-btn a5-btn-ghost gl-small-btn" onClick={restart}><RotateCcw aria-hidden size={16} />{t("Làm lại")}</button>
      </div>
    );
  }

  const question = quiz[index];
  const chosen = answers[index];
  const states = quizOptionStates(question, chosen);
  const right = chosen === question.answerIndex;
  return (
    <div className="gl-quiz-item">
      <p className="gl-quiz-count">{t("Câu {0}/{1}", index + 1, quiz.length)} · {t("Tự kiểm tra, không lưu điểm")}</p>
      <p className="gl-quiz-prompt" lang="en">{question.prompt}</p>
      <div className="gl-quiz-options" role="group" aria-label={t("Câu {0}", index + 1)}>
        {question.options.map((option, optionIndex) => (
          <button key={optionIndex} type="button" lang="en" className="gl-option" data-state={states[optionIndex]} aria-pressed={chosen === optionIndex}
            disabled={chosen !== null} onClick={() => setAnswers((current) => current.map((answer, at) => (at === index ? optionIndex : answer)))}>
            {option}
          </button>
        ))}
      </div>
      {chosen !== null ? (
        <div className="gl-quiz-feedback" data-state={right ? "right" : "wrong"} role="status">
          {right ? <Check aria-hidden size={16} /> : <X aria-hidden size={16} />}
          <span>{right ? t("Chính xác!") : t("Chưa đúng. Đáp án: {0}", question.options[question.answerIndex] ?? "")}{question.explainVi ? ` ${question.explainVi}` : ""}</span>
          <button type="button" className="a5-btn a5-btn-ghost gl-small-btn" onClick={() => setIndex(index + 1)}>
            {index + 1 < quiz.length ? t("Câu tiếp") : t("Xem kết quả")}<ChevronRight aria-hidden size={16} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

type ExtraKey = "mistakes" | "quiz" | "speaking";

/**
 * One grammar lesson: explanation, patterns with their examples, then the optional parts ("Dễ sai", "Kiểm tra
 * nhanh", "Thử nói") as tabs whose labels say what they hold, so they are seen without making the lesson long.
 * The quiz is a self-check that never leaves the browser. `audioUrl` turns on the play buttons; `footer` holds the
 * page's own "Đã học" control.
 */
export function GrammarLesson({ lesson, audioUrl, footer, showTitle = true }: {
  lesson: GrammarLessonContent;
  audioUrl?: (sentenceId: string) => string;
  footer?: ReactNode;
  showTitle?: boolean;
}) {
  const t = useT();
  const player = useSentencePlayer(audioUrl);
  const [showSample, setShowSample] = useState(false);
  const [tab, setTab] = useState<ExtraKey | null>(null);
  const speaking = lesson.speakingPrompt;
  const extras: { key: ExtraKey; icon: ReactNode; label: string }[] = [];
  if (lesson.commonMistakes.length) extras.push({ key: "mistakes", icon: <TriangleAlert aria-hidden size={16} />, label: t("Dễ sai · {0}", lesson.commonMistakes.length) });
  if (lesson.quiz.length) extras.push({ key: "quiz", icon: <PencilLine aria-hidden size={16} />, label: t("Kiểm tra nhanh · {0} câu", lesson.quiz.length) });
  if (speaking) extras.push({ key: "speaking", icon: <Mic aria-hidden size={16} />, label: t("Thử nói") });
  const active = extras.find((extra) => extra.key === tab)?.key ?? extras[0]?.key ?? null;
  const tabId = (key: ExtraKey) => `gl-tab-${key}`;

  return (
    <article className="grammar-lesson">
      {showTitle ? (
        <header className="gl-head">
          <h2>{lesson.title}</h2>
          <span className="a5-badge">{lesson.cefrLevel}</span>
        </header>
      ) : null}

      {lesson.explanation ? <p className="gl-explanation">{lesson.explanation}</p> : null}

      {lesson.patterns.length ? (
        <ul className="gl-patterns" aria-label={t("Mẫu câu")}>
          {lesson.patterns.map((pattern) => (
            <li key={pattern.id}>
              <div className="gl-pattern">
                {pattern.form ? <span className="gl-form">{t.dynamic(formLabels[pattern.form])}</span> : null}
                <strong lang="en">{pattern.pattern}</strong>
                <span className="gl-meaning">{pattern.meaningVi}</span>
              </div>
              <ul className="gl-examples">
                {pattern.examples.map((example) => (
                  <li key={example.id}>
                    <PlayButton player={player} sentenceId={example.id} label={t("Nghe: {0}", example.en)} />
                    <span><em lang="en">{example.en}</em><small>{example.vi}</small></span>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      ) : null}

      {active ? (
        <section className="gl-extras">
          <div className="gl-tabs" role="tablist" aria-label={t("Luyện thêm với bài này")}>
            {extras.map((extra) => (
              <button key={extra.key} type="button" role="tab" id={tabId(extra.key)} aria-selected={active === extra.key}
                aria-controls={`${tabId(extra.key)}-panel`} className="gl-tab" onClick={() => setTab(extra.key)}>
                {extra.icon}{extra.label}
              </button>
            ))}
          </div>
          <div className="gl-tab-panel" role="tabpanel" id={`${tabId(active)}-panel`} aria-labelledby={tabId(active)}>
            {active === "mistakes" ? (
              <ul className="gl-mistakes">
                {lesson.commonMistakes.map((mistake, index) => (
                  <li key={index}>
                    <span className="gl-wrong" lang="en"><X aria-hidden size={16} /><s>{mistake.wrong}</s></span>
                    <span className="gl-right" lang="en"><Check aria-hidden size={16} />{mistake.correct}</span>
                    {mistake.noteVi ? <small>{mistake.noteVi}</small> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            {active === "quiz" ? (
              <QuizPanel quiz={lesson.quiz} />
            ) : null}
            {active === "speaking" && speaking ? (
              <div className="gl-speaking">
                <p lang="en" className="gl-speaking-question">{speaking.question}</p>
                <p className="gl-hint">{t("Hãy tự trả lời thành tiếng trước, rồi so với câu mẫu.")}</p>
                <div className="gl-row">
                  <PlayButton player={player} sentenceId={speaking.sample.id} label={t("Nghe câu mẫu")} />
                  <button type="button" className="a5-btn a5-btn-ghost gl-small-btn" aria-expanded={showSample} onClick={() => setShowSample((value) => !value)}>
                    <Eye aria-hidden size={18} />{showSample ? t("Ẩn câu mẫu") : t("Xem câu mẫu")}
                  </button>
                </div>
                {showSample ? (
                  <p className="gl-sample"><em lang="en">{speaking.sample.en}</em>{speaking.sample.vi ? <small>{speaking.sample.vi}</small> : null}</p>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      ) : null}

      {player.error ? <p className="gl-error" role="alert">{player.error}</p> : null}
      {footer ? <footer className="gl-footer">{footer}</footer> : null}
    </article>
  );
}
