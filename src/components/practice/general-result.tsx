"use client";

import Link from "next/link";
import React, { useId, useState } from "react";
import { ArrowRight, AudioLines, BookOpenCheck, Check, ChevronDown, Flame, Gauge, Lightbulb, MessageSquareText, Sparkles, Target, Trophy, Volume2 } from "lucide-react";
import type { AnswerReview, GeneralResultExperience, PracticeResult } from "../../modules/practice/types";
import { useT } from "../../i18n/client";
import { defaultT, type Translate } from "../../i18n/translate";
import { AuthorizedAudio } from "./authorized-audio";
import "./general-result.css";

type General = Extract<PracticeResult, { mode: "GENERAL" }>;
type Pronunciation = General["pronunciation"];
type Word = Pronunciation["wordDetails"][number];
type CriterionKey = keyof NonNullable<General["criteria"]>;

/** One AI correction quote, which the assessment schema requires to appear in a transcript. */
export type TranscriptFix = { key: CriterionKey; label: string; summary: string; original: string; corrected: string | null };
export type TranscriptSegment = { text: string; fix?: number; word?: boolean };

export type GeneralResultProps = {
  result: General;
  answers: AnswerReview[];
  principalKind: "user" | "guest";
  experience?: GeneralResultExperience | null;
  onRestart?: () => void;
};

const MAX_WORDS = 3;

export function GeneralResult({ result, answers, experience, onRestart }: GeneralResultProps) {
  const t = useT();
  const pronunciation = result.pronunciation;
  const fixes = transcriptFixes(result, t);
  const words = pronunciation.available ? pronunciation.wordDetails.slice(0, MAX_WORDS) : [];
  const wordTexts = words.map((word) => word.word);
  const [filter, setFilter] = useState<"all" | "words" | "fixes">("all");
  const [tab, setTab] = useState(0);
  const [active, setActive] = useState<number | null>(() => firstFixIn(answers[0], fixes));
  const answer = answers[tab];
  const shownFix = active === null ? null : fixes[active];
  const pauses = pronunciation.longPauseCount ?? 0;
  const tabsId = useId();

  function selectAnswer(index: number) {
    setTab(index);
    setActive(firstFixIn(answers[index], fixes));
  }

  function onTabKey(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (index + step + answers.length) % answers.length;
    selectAnswer(next);
    document.getElementById(`${tabsId}-tab-${next}`)?.focus();
  }

  return (
    <div className="stage result-stage gr">
      <header className="gr-head gr-in" style={rise(0)}>
        <div className="gr-summary">
          <span className="a5-badge"><Check size={16} aria-hidden="true" />{t("Hoàn thành {0} câu", answers.length || pronunciation.totalAnswerCount)}</span>
          <h1>{generalHeadline(pronunciation, t)}</h1>
          <p className="gr-lede">{firstSentence(result.overallFeedback).first}</p>
        </div>
        <div className="gr-next">
          <span className="gr-next-kicker"><Target size={16} aria-hidden="true" />{t("Lần tới, hãy thử")}</span>
          <p className="gr-next-text">{generalPriority(result, t)}</p>
          <div className="gr-next-actions">
            {experience?.nextTopic
              ? <Link className="a5-btn" href={`/topics/${experience.nextTopic.slug}`}>{t("Luyện tiếp: {0}", experience.nextTopic.name)}<ArrowRight size={18} aria-hidden="true" /></Link>
              : <Link className="a5-btn" href="/speaking?tab=topics">{t("Luyện chủ đề khác")}<ArrowRight size={18} aria-hidden="true" /></Link>}
            {experience?.nextTopic && <Link className="a5-text-link" href="/speaking?tab=topics">{t("Chọn chủ đề khác")}</Link>}
            {onRestart && <button type="button" className="a5-btn a5-btn-ghost" onClick={onRestart}>{t("Luyện phiên mới")}</button>}
          </div>
        </div>
      </header>

      {(words.length > 0 || pronunciation.available || fixes.length > 0) && <div className="gr-tiles" role="group" aria-label={t("Tóm tắt kết quả")}>
        {words.length > 0 && <button type="button" className="gr-tile tone-orange gr-in" style={rise(1)} aria-pressed={filter === "words"} onClick={() => setFilter(filter === "words" ? "all" : "words")}>
          <span className="gr-tile-num">{words.length}</span>
          <span><strong>{t("từ cần luyện phát âm", words.length)}</strong><small>{t("Bấm để chỉ đánh dấu các từ này")}</small></span>
        </button>}
        {pronunciation.available && <div className="gr-tile tone-teal gr-in" style={rise(2)}>
          <span className="gr-tile-num">{pauses}</span>
          <span><strong>{t("khoảng dừng dài", pauses)}</strong><small>{rhythmDetail(pronunciation, t)}</small></span>
        </div>}
        {fixes.length > 0 && <button type="button" className="gr-tile tone-olive gr-in" style={rise(3)} aria-pressed={filter === "fixes"} onClick={() => setFilter(filter === "fixes" ? "all" : "fixes")}>
          <span className="gr-tile-num">{fixes.length}</span>
          <span><strong>{t("câu nên sửa", fixes.length)}</strong><small>{t("Bấm để chỉ đánh dấu các câu này")}</small></span>
        </button>}
      </div>}

      {answer && <section className="gr-stage gr-in" style={rise(4)} aria-labelledby="general-review-heading">
        <div className="gr-stage-main">
          <h2 id="general-review-heading" className="sr-only">{t("Xem lại câu trả lời")}</h2>
          <div className="gr-tabs" role="tablist" aria-label={t("Câu trả lời")}>
            {answers.map((item, index) => <button key={item.answerId} id={`${tabsId}-tab-${index}`} type="button" role="tab"
              aria-selected={tab === index} aria-controls={`${tabsId}-panel`} tabIndex={tab === index ? 0 : -1}
              onClick={() => selectAnswer(index)} onKeyDown={(event) => onTabKey(event, index)}>
              {t("Câu")} {item.sequenceNo}{fixesIn(item, fixes).length > 0 && <i aria-label={t("có câu nên sửa")} />}
            </button>)}
          </div>
          <div className="gr-panel" key={tab} id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-tab-${tab}`}>
            <p className="gr-prompt" lang="en">{answer.promptText}</p>
            <MarkedTranscript text={answer.transcript} fixes={filter === "words" ? [] : fixes} words={filter === "fixes" ? [] : wordTexts} active={active} onSelect={setActive} />
            <div className="gr-panel-foot">
              <AuthorizedAudio className="gr-listen" endpoint={answer.audioUrl} />
              <Legend fixes={fixes.length > 0} words={words.length > 0} />
            </div>
          </div>
        </div>
        <aside className="gr-stage-side" aria-live="polite">
          {shownFix ? <FixCard key={active} fix={shownFix} index={active!} />
            : <p className="gr-empty">{fixes.length > 0 ? t("Bấm vào một đoạn được tô để xem bản sửa.") : t("Không có câu nào cần sửa trong câu trả lời này.")}</p>}
          {words.length > 0 && <div className="gr-side-words"><small>{t("Nghe từ cần luyện")}</small><div className="gr-chips">{words.map((word) => <WordChip key={word.word} word={word.word} />)}</div></div>}
        </aside>
      </section>}

      <div className="gr-more gr-in" style={rise(5)}>
        <Disclosure icon={<MessageSquareText size={20} />} title={t("Nhận xét tổng quan")}><p>{result.overallFeedback}</p></Disclosure>
        <Disclosure id="general-pronunciation" icon={<AudioLines size={20} />} title={t("Phát âm từng âm tiết")} tone="rose"
          meta={words.length > 0 ? <span className="gr-pill">{t("{0} từ", words.length)}</span> : undefined}>
          <PronunciationDetail value={pronunciation} words={words} />
        </Disclosure>
        <Disclosure icon={<Gauge size={20} />} title={t("Nhịp nói và độ liền mạch")} tone="teal"><Delivery value={pronunciation} /></Disclosure>
        <Disclosure icon={<Sparkles size={20} />} title={t("Nhận xét theo tiêu chí")} tone="olive"><Criteria result={result} fixes={fixes} /></Disclosure>
        <Disclosure icon={<BookOpenCheck size={20} />} title={t("Mang theo cho lần luyện sau")} tone="mustard"><Coaching result={result} /></Disclosure>
        <Disclosure icon={<Trophy size={20} />} title={t("Tiến bộ sau phiên luyện")}
          meta={experience ? <span className="gr-pill">+{experience.rewards.sessionXp} XP</span> : undefined}>
          <Progress experience={experience ?? null} />
        </Disclosure>
      </div>
    </div>
  );
}

// ── Derived copy ────────────────────────────────────────────────────────────

export function generalHeadline(value: Pronunciation, t: Translate = defaultT) {
  const clear = value.clarity === "CLEAR" || (value.clarity === undefined && value.status === "CLEAR");
  if (!value.available) return t("Bạn đã hoàn thành trọn vẹn phần luyện nói.");
  if (clear && value.fluency === "ATTENTION") return t("Bạn nói khá rõ, nhưng còn hơi ngập ngừng.");
  if (!clear && value.fluency === "CLEAR") return t("Bạn giữ nhịp khá tốt, nhưng một vài từ chưa rõ.");
  if (clear && value.fluency === "CLEAR") return t("Bạn nói khá rõ và giữ nhịp tự nhiên.");
  return t("Bạn đã truyền đạt được ý, giờ hãy làm lời nói rõ và liền mạch hơn.");
}

export function generalPriority(result: General, t: Translate = defaultT) {
  const pronunciation = result.pronunciation;
  if ((pronunciation.longPauseCount ?? 0) > 0) return t("Hạn chế dừng quá lâu giữa các ý. Thử nối 2–3 câu liên tục trước khi dừng.");
  if (pronunciation.wordDetails.length > 0) return t("Luyện lại các từ chưa rõ, rồi dùng từng từ trong một câu ngắn.");
  if ((pronunciation.fillerCount ?? 0) > 0) return t("Thay từ đệm bằng một nhịp nghỉ ngắn để câu nói gọn và tự tin hơn.");
  if ((pronunciation.repetitionCount ?? 0) > 0) return t("Nói chậm lại một nhịp để tránh lặp từ hoặc cụm từ liền nhau.");
  return result.nextSteps[0] ?? result.improvements[0] ?? t("Giữ nhịp nói hiện tại và thử mở rộng mỗi câu trả lời thêm một ý.");
}

function rhythmDetail(value: Pronunciation, t: Translate) {
  const fillers = value.fillerCount ?? 0;
  return value.wpm != null ? t("{0} từ/phút · {1} từ đệm", value.wpm, fillers) : t("{0} từ đệm", fillers);
}

export function firstSentence(text: string) {
  const trimmed = text.trim();
  const first = trimmed.match(/^.*?[.!?](?:\s|$)/u)?.[0].trim();
  if (!first || first.length === trimmed.length) return { first: trimmed, rest: "" };
  return { first, rest: trimmed.slice(first.length).trim() };
}

export function transcriptFixes(result: General, t: Translate = defaultT): TranscriptFix[] {
  if (!result.criteria) return [];
  const rows: Array<[CriterionKey, string]> = [
    ["fluencyCoherence", t("Độ trôi chảy & mạch lạc")],
    ["lexicalResource", t("Từ vựng")],
    ["grammaticalRangeAccuracy", t("Ngữ pháp")],
  ];
  return rows.flatMap(([key, label]) => {
    const criterion = result.criteria![key];
    return criterion.example ? [{ key, label, summary: criterion.summary, original: criterion.example.original, corrected: criterion.example.corrected }] : [];
  });
}

// ── Transcript marking ──────────────────────────────────────────────────────

function quoteNeedle(quote: string) {
  return quote.trim().replace(/[.!?]+$/u, "").toLowerCase();
}

function fixesIn(answer: AnswerReview | undefined, fixes: TranscriptFix[]) {
  if (!answer) return [];
  const text = answer.transcript.toLowerCase();
  return fixes.flatMap((fix, index) => {
    const needle = quoteNeedle(fix.original);
    return needle && text.includes(needle) ? [index] : [];
  });
}

function firstFixIn(answer: AnswerReview | undefined, fixes: TranscriptFix[]) {
  return fixesIn(answer, fixes)[0] ?? null;
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Splits a transcript into plain text, correction quotes (by fix index) and words to practise. */
export function transcriptSegments(text: string, fixes: TranscriptFix[], words: string[]): TranscriptSegment[] {
  const lower = text.toLowerCase();
  const ranges = fixes.flatMap((fix, index) => {
    const needle = quoteNeedle(fix.original);
    const start = needle ? lower.indexOf(needle) : -1;
    return start < 0 ? [] : [{ start, end: start + needle.length, fix: index }];
  }).sort((a, b) => a.start - b.start);
  const wordPattern = words.length > 0
    ? new RegExp(`(?<![\\p{L}\\p{N}'])(${words.map(escapeRegExp).join("|")})(?![\\p{L}\\p{N}'])`, "giu")
    : null;
  const out: TranscriptSegment[] = [];
  const pushText = (chunk: string, fix?: number) => {
    if (!chunk) return;
    if (!wordPattern) { out.push(fix === undefined ? { text: chunk } : { text: chunk, fix }); return; }
    let last = 0;
    for (const match of chunk.matchAll(wordPattern)) {
      const at = match.index ?? 0;
      if (at > last) out.push(fix === undefined ? { text: chunk.slice(last, at) } : { text: chunk.slice(last, at), fix });
      out.push(fix === undefined ? { text: match[0], word: true } : { text: match[0], fix, word: true });
      last = at + match[0].length;
    }
    if (last < chunk.length) out.push(fix === undefined ? { text: chunk.slice(last) } : { text: chunk.slice(last), fix });
  };
  let position = 0;
  for (const range of ranges) {
    if (range.start < position) continue; // overlapping quotes: keep the first
    pushText(text.slice(position, range.start));
    pushText(text.slice(range.start, range.end), range.fix);
    position = range.end;
  }
  pushText(text.slice(position));
  return out;
}

function MarkedTranscript({ text, fixes, words, active, onSelect }: {
  text: string; fixes: TranscriptFix[]; words: string[]; active: number | null; onSelect: (fix: number | null) => void;
}) {
  const t = useT();
  const segments = transcriptSegments(text, fixes, words);
  const nodes: React.ReactNode[] = [];
  for (let index = 0; index < segments.length;) {
    const segment = segments[index];
    if (segment.fix === undefined) {
      nodes.push(segment.word ? <WordMark key={index} word={segment.text} /> : <React.Fragment key={index}>{segment.text}</React.Fragment>);
      index += 1;
      continue;
    }
    const fix = segment.fix;
    const group: TranscriptSegment[] = [];
    while (index < segments.length && segments[index].fix === fix) group.push(segments[index++]);
    const toggle = () => onSelect(active === fix ? null : fix);
    nodes.push(<mark key={`fix-${index}`} className={`gr-fix fix-${fixes[fix].key}${active === fix ? " is-active" : ""}`}
      role="button" tabIndex={0} aria-pressed={active === fix} aria-label={t("Câu nên sửa: {0}", fixes[fix].label)}
      onClick={toggle} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggle(); } }}>
      {/* Words inside a quote are styled only, so the mark holds no nested button. */}
      {group.map((part, partIndex) => part.word ? <span key={partIndex} className="gr-word is-static">{part.text}</span> : <React.Fragment key={partIndex}>{part.text}</React.Fragment>)}
      <sup aria-hidden="true">{fix + 1}</sup>
    </mark>);
  }
  return <p className="gr-transcript" lang="en">{nodes}</p>;
}

function Legend({ fixes, words }: { fixes: boolean; words: boolean }) {
  const t = useT();
  if (!fixes && !words) return null;
  return <p className="gr-legend">
    {fixes && <span><span className="gr-fix is-sample fix-grammaticalRangeAccuracy" aria-hidden="true">abc</span>{t("Câu nên sửa (bấm để xem bản sửa)")}</span>}
    {words && <span><span className="gr-word is-sample" aria-hidden="true">abc</span>{t("Từ cần luyện theo phân tích audio (bấm để nghe)")}</span>}
  </p>;
}

function FixCard({ fix, index }: { fix: TranscriptFix; index: number }) {
  return <div className={`gr-fixcard fix-${fix.key}`}>
    <span className="gr-fixcard-tag">{index + 1} · {fix.label}</span>
    <p className="gr-before" lang="en">{fix.original}</p>
    {fix.corrected && <p className="gr-after" lang="en">{fix.corrected}</p>}
    <p className="gr-fixcard-why">{firstSentence(fix.summary).first}</p>
  </div>;
}

// ── Listening: a model pronunciation from the browser (no stored audio) ─────

function speak(text: string, onEnd: () => void) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "en-US";
  utterance.rate = 0.85;
  utterance.onend = onEnd;
  utterance.onerror = onEnd;
  window.speechSynthesis.speak(utterance);
  return true;
}

function useSpeak() {
  const [playing, setPlaying] = useState(false);
  return { playing, play: (text: string) => { setPlaying(speak(text, () => setPlaying(false))); } };
}

function WordMark({ word }: { word: string }) {
  const t = useT();
  const { playing, play } = useSpeak();
  return <button type="button" className={`gr-word${playing ? " is-playing" : ""}`} aria-label={t("Nghe cách đọc {0}", word)} onClick={() => play(word)}>{word}</button>;
}

function WordChip({ word }: { word: string }) {
  const t = useT();
  const { playing, play } = useSpeak();
  return <button type="button" className={`gr-chip${playing ? " is-playing" : ""}`} aria-label={t("Nghe cách đọc {0}", word)} onClick={() => play(word)}>
    {playing ? <span className="gr-bars" aria-hidden="true"><i /><i /><i /></span> : <Volume2 size={15} aria-hidden="true" />}
    <strong lang="en">{word}</strong>
  </button>;
}

// ── Collapsed details ───────────────────────────────────────────────────────

function Disclosure({ id, icon, title, meta, tone = "paper", children }: {
  id?: string; icon: React.ReactNode; title: string; meta?: React.ReactNode; tone?: "paper" | "mustard" | "teal" | "olive" | "rose"; children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const region = useId();
  return <section id={id} className={`gr-disc tone-${tone}${open ? " is-open" : ""}`}>
    <h2 className="gr-disc-heading">
      <button type="button" className="gr-disc-head" aria-expanded={open} aria-controls={region} onClick={() => setOpen(!open)}>
        <span className="gr-disc-icon" aria-hidden="true">{icon}</span>
        <span className="gr-disc-title">{title}</span>
        {meta}
        <ChevronDown className="gr-disc-chev" size={20} aria-hidden="true" />
      </button>
    </h2>
    <div className="gr-disc-body" id={region} role="region" aria-label={title} inert={!open}>
      <div className="gr-disc-inner"><div className="gr-disc-content">{children}</div></div>
    </div>
  </section>;
}

const reasonLabels: Record<NonNullable<Word["practiceReason"]>, Parameters<Translate>[0]> = {
  MISSING_SOUND: "Chú ý âm còn thiếu",
  EXTRA_SOUND: "Chú ý âm đọc thừa",
  SYLLABLE_ATTENTION: "Có âm tiết cần luyện",
  WORD_ATTENTION: "Cần luyện cách đọc cả từ",
};

function PronunciationDetail({ value, words }: { value: Pronunciation; words: Word[] }) {
  const t = useT();
  if (!value.available) return <p className="gr-muted">{t("Phiên này chưa có dữ liệu phân tích audio. Hãy hoàn thành một phiên mới hoặc luyện từng từ ở mục Phát âm.")}</p>;
  if (words.length === 0) {
    return <p className="gr-muted">{value.status === "ATTENTION" ? t("Chưa xác định được từ cụ thể cần luyện từ các bản ghi đã phân tích.") : t.dynamic(value.summary)}</p>;
  }
  return <div className="gr-pron">
    <p className="gr-muted">{t("Bấm vào từ để nghe cách đọc mẫu. Ô cam là âm tiết bạn đọc khác chuẩn: dòng trên là cách đọc chuẩn, dòng gạch là cách bạn đọc.")}</p>
    {words.map((word) => <div className="gr-syl-row" key={word.word}>
      <div className="gr-syl-word"><WordChip word={word.word} />{word.practiceReason && <small>{t(reasonLabels[word.practiceReason])}</small>}</div>
      {word.syllables.length === 0 ? <p className="gr-muted">{t("Chưa có chi tiết âm tiết.")}</p> : <ol className="gr-syl" aria-label={t("Âm tiết của {0}", word.word)}>
        {word.syllables.map((syllable, index) => <li key={index} className={syllable.status === "ATTENTION" ? "is-attention" : "is-clear"} style={rise(index)}>
          <span lang="en">{syllable.text || "—"}</span>
          <small>
            <span>{t("Chuẩn:")} <span lang="en">{syllable.expectedIpa ? `/${syllable.expectedIpa.replace(/^\/|\/$/g, "")}/` : t("Chưa có dữ liệu")}</span></span>
            {syllable.status === "ATTENTION" && syllable.detectedIpa !== syllable.expectedIpa && <span className="gr-heard">{t("Bạn đọc:")} <span lang="en">{syllable.detectedIpa ? `/${syllable.detectedIpa.replace(/^\/|\/$/g, "")}/` : t("Chưa có dữ liệu")}</span></span>}
            {syllable.isMissing && <span>{t("Thiếu âm")}</span>}
            {syllable.isExtra && <span>{t("Thừa âm")}</span>}
          </small>
        </li>)}
      </ol>}
    </div>)}
  </div>;
}

function Delivery({ value }: { value: Pronunciation }) {
  const t = useT();
  if (!value.available) return <p className="gr-muted">{t("Chưa có đủ dữ liệu audio để nhận xét cách bạn thể hiện.")}</p>;
  const pauses = value.longPauseCount ?? 0;
  const fillers = value.fillerCount ?? 0;
  const repetitions = value.repetitionCount ?? 0;
  const insight = pauses > 0
    ? t("Bạn có {0} khoảng dừng dài. Thử nối 2–3 câu ngắn trước khi dừng.", pauses)
    : value.fluency === "CLEAR"
      ? t("Bạn giữ nhịp nói khá liền mạch và không có khoảng dừng dài đáng chú ý.")
      : t("Nhịp nói còn hơi ngập ngừng. Thử chuẩn bị ý theo cụm trước khi bắt đầu.");
  return <div className="gr-delivery">
    <p>{insight}</p>
    <dl>
      {value.wpm != null && <div style={rise(0)}><dt>{t("Tốc độ nói")}</dt><dd>{value.wpm} <small>{t("từ/phút")}</small></dd></div>}
      <div className={pauses > 0 ? "is-warn" : undefined} style={rise(1)}><dt>{t("Khoảng dừng dài")}</dt><dd>{pauses}</dd></div>
      <div className={fillers > 0 ? "is-warn" : undefined} style={rise(2)}><dt>{t("Từ đệm")}</dt><dd>{fillers}</dd></div>
      <div className={repetitions > 0 ? "is-warn" : undefined} style={rise(3)}><dt>{t("Lặp liền nhau")}</dt><dd>{repetitions}</dd></div>
    </dl>
    {value.examples && value.examples.length > 0 && <p className="gr-muted">{t("Bạn có thể chú ý thêm:")} <span lang="en">{value.examples.join(", ")}</span></p>}
  </div>;
}

function Criteria({ result, fixes }: { result: General; fixes: TranscriptFix[] }) {
  const t = useT();
  if (!result.criteria) return <p className="gr-muted">{t("Chưa có nhận xét theo tiêu chí cho phiên này.")}</p>;
  const rows: Array<[CriterionKey, string]> = [
    ["fluencyCoherence", t("Độ trôi chảy & mạch lạc")],
    ["lexicalResource", t("Từ vựng")],
    ["grammaticalRangeAccuracy", t("Ngữ pháp")],
  ];
  return <div className="gr-criteria">{rows.map(([key, label], index) => {
    const criterion = result.criteria![key];
    const fix = fixes.find((item) => item.key === key);
    return <article key={key} style={rise(index)}>
      <h3>{label}</h3>
      <p>{criterion.summary}</p>
      {fix && <div className="gr-beforeafter">
        <p className="gr-before" lang="en">{fix.original}</p>
        {fix.corrected && <p className="gr-after" lang="en">{fix.corrected}</p>}
      </div>}
    </article>;
  })}</div>;
}

function Coaching({ result }: { result: General }) {
  const t = useT();
  const { playing, play } = useSpeak();
  const groups: Array<[string, string[], React.ReactNode, string]> = [
    [t("Điểm mạnh"), result.strengths, <Check key="icon" size={16} />, "olive"],
    [t("Cần cải thiện"), result.improvements, <Target key="icon" size={16} />, "rose"],
    [t("Bước tiếp theo"), result.nextSteps, <ArrowRight key="icon" size={16} />, "teal"],
  ];
  const visible = groups.filter(([, items]) => items.length > 0);
  return <div className="gr-coach">
    {visible.length > 0 && <div className="gr-coach-groups">{visible.map(([title, items, icon, tone]) => <div key={title} className={`tone-${tone}`}>
      <h3><span aria-hidden="true">{icon}</span>{title}</h3>
      <ul>{items.map((item, index) => <li key={index}>{item}</li>)}</ul>
    </div>)}</div>}
    {result.usefulPhrase && <figure className="gr-phrase">
      <figcaption><Lightbulb size={16} aria-hidden="true" />{t("Gợi ý cho lần sau")}</figcaption>
      <blockquote lang="en">{result.usefulPhrase}</blockquote>
      <button type="button" className="gr-listen" onClick={() => play(result.usefulPhrase)} aria-pressed={playing}><Volume2 size={15} aria-hidden="true" />{t("Nghe")}</button>
    </figure>}
  </div>;
}

function Progress({ experience }: { experience: GeneralResultExperience | null }) {
  const t = useT();
  if (!experience) return <p className="gr-muted">{t("Tiến độ thưởng hiện chưa tải được. Hãy tải lại trang để cập nhật.")}</p>;
  const { rewards, dailyGoal, streak, nextTopic } = experience;
  const percent = Math.min(100, Math.round((dailyGoal.completed / Math.max(1, dailyGoal.target)) * 100));
  return <div className="gr-progress">
    <ul>
      <li><Trophy size={18} aria-hidden="true" /><strong>+{rewards.sessionXp} XP</strong><small>{t("{0} XP · Cấp {1}", rewards.totalXp, rewards.level)}</small></li>
      <li role="status"><span className="gr-ring" style={{ "--pct": percent } as React.CSSProperties} aria-hidden="true" /><strong>{dailyGoal.completed}/{dailyGoal.target}</strong>
        <small>{dailyGoal.achieved ? t("Đã đạt mục tiêu hôm nay") : t("câu trong mục tiêu hôm nay")}</small></li>
      <li><Flame size={18} aria-hidden="true" /><strong>{streak.current}</strong><small>{t("ngày liên tiếp")}</small></li>
    </ul>
    {nextTopic && <p className="gr-muted">{recommendationReason(nextTopic.reason, t)}</p>}
  </div>;
}

function recommendationReason(reason: NonNullable<GeneralResultExperience["nextTopic"]>["reason"], t: Translate) {
  const labels: Record<typeof reason, string> = {
    LEVEL_MATCH: t("Phù hợp với trình độ hiện tại của bạn."),
    NEW_TOPIC: t("Chủ đề mới để mở rộng vốn diễn đạt."),
    WEAKNESS_MATCH: t("Giúp luyện thêm điểm cần cải thiện vừa được ghi nhận."),
    LEVEL_UP: t("Thử thách tiếp theo khi bạn đã sẵn sàng nâng trình độ."),
  };
  return labels[reason];
}

function rise(index: number): React.CSSProperties {
  return { "--i": index } as React.CSSProperties;
}
