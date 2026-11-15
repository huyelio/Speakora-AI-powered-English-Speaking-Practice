"use client";

import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import React from "react";
import type {
  AnswerReview,
  CriterionFeedback,
  GeneralResultExperience,
  PracticeResult,
} from "../../modules/practice/types";
import { AuthorizedAudio } from "./authorized-audio";
import { GeneralResult } from "./general-result";
import { useT } from "../../i18n/client";

type ResultViewProps = {
  result: PracticeResult;
  answers: AnswerReview[];
  principalKind: "user" | "guest";
  experience?: GeneralResultExperience | null;
  onRestart?: () => void;
  onContinue?: () => void;
  isContinuing?: boolean;
};

export function ResultView(props: ResultViewProps) {
  const t = useT();
  if (props.result.mode === "GENERAL" && props.result.quickCheck) {
    const check = props.result.quickCheck;
    return <section className="quick-check-result" aria-labelledby="quick-check-result-title">
      <span className="quick-result-icon"><CheckCircle2 size={32} aria-hidden="true" /></span>
      <p className="eyebrow">{t("SPEAKORA HIỂU BẠN HƠN RỒI")}</p>
      <h1 id="quick-check-result-title">{t("Điểm bắt đầu của bạn")}</h1>
      <div className="quick-cefr-result"><span>{t("CEFR ước tính")}</span><strong>{check.estimatedCefr}</strong></div>
      <p className="quick-result-feedback">{check.feedback}</p>
      <div className="quick-result-recommendation"><h2>{t("Gợi ý dành cho bạn")}</h2><p>{check.recommendation}</p></div>
      <p className="preference-hint">{t("Ước tính từ 3 câu trả lời, giúp bạn chọn điểm bắt đầu phù hợp.")}</p>
      {props.principalKind === "guest" ? <>
        {/* A guest result never moves into an account (UC-09 3c); it is purged with the guest session. */}
        <p className="preference-hint">{t("Kết quả này chỉ lưu trong 24 giờ trên trình duyệt này và không chuyển vào tài khoản.")}</p>
        <div className="quick-result-actions">
          <Link className="primary" href="/auth/sign-up">{t("Tạo tài khoản để học tiếp")}</Link>
          {props.onRestart ? <button type="button" className="secondary" onClick={props.onRestart}>{t("Làm lại")}</button> : null}
        </div>
      </> : props.onContinue ? <button type="button" className="primary" disabled={props.isContinuing} onClick={props.onContinue}>{props.isContinuing ? t("Đang lưu…") : t("Bắt đầu học")}</button> : <Link className="primary" href="/onboarding">{t("Tiếp tục thiết lập")}</Link>}
    </section>;
  }
  switch (props.result.mode) {
    case "IELTS":
      return <IeltsResult {...props} result={props.result} />;
    case "GENERAL":
      return <GeneralResult {...props} result={props.result} />;
    default:
      return assertNever(props.result);
  }
}

function IeltsResult({ result, ...props }: ResultViewProps & {
  result: Extract<PracticeResult, { mode: "IELTS" }>;
}) {
  const t = useT();
  return (
    <ResultLayout result={result} {...props}>
      <div className="band-card">
        <span>{t("Band ước tính bởi AI")}</span>
        <strong>{result.estimatedBand.toFixed(1)}</strong>
      </div>
      <Criteria result={result} includePronunciationDisclosure />
      <p className="disclosure">
        {t("Band trên là ước tính của AI dựa trên transcript, không phải điểm IELTS chính thức. Phát âm chưa được chấm vì kết quả này không phân tích trực tiếp tín hiệu âm thanh.")}
      </p>
    </ResultLayout>
  );
}

function ResultLayout({
  result,
  answers,
  onRestart,
  children,
}: ResultViewProps & { children: React.ReactNode }) {
  const t = useT();
  return (
    <div className="stage result-stage">
      <p className="eyebrow">{t("HOÀN THÀNH PHIÊN LUYỆN")}</p>
      {children}
      <article className="feedback-card">
        <h2>{t("Nhận xét tổng quan")}</h2>
        <p>{result.overallFeedback}</p>
      </article>
      <div className="feedback-grid result-lists">
        <Feedback title={t("Điểm mạnh")} items={result.strengths} />
        <Feedback title={t("Cần cải thiện")} items={result.improvements} />
        <Feedback title={t("Gợi ý luyện tập tiếp theo")} items={result.nextSteps} />
      </div>
      <section className="answer-review">
        <h2>{t("Xem lại câu trả lời")}</h2>
        {answers.map((answer) => (
          <article className="feedback-card" key={answer.answerId}>
            <p className="eyebrow">{t("CÂU")} {answer.sequenceNo} · {answer.questionType.replaceAll("_", " ")}</p>
            <h3>{answer.promptText}</h3>
            <AuthorizedAudio endpoint={answer.audioUrl} />
            <h4>{t("Transcript gốc")}</h4>
            <p className="transcript">{answer.transcript}</p>
          </article>
        ))}
      </section>
      {onRestart && <button className="primary" onClick={onRestart}>{t("Luyện phiên mới")}</button>}
    </div>
  );
}

function Criteria({ result, includePronunciationDisclosure = false, collapseExamples = false }: {
  result: PracticeResult;
  includePronunciationDisclosure?: boolean;
  collapseExamples?: boolean;
}) {
  const t = useT();
  return (
    <section aria-labelledby="criteria-heading" className="criteria-section">
      <h2 id="criteria-heading">{t("Đánh giá theo tiêu chí")}</h2>
      <div className="feedback-grid criteria-grid">
        {result.criteria && (
          <>
            <Criterion title={t("Độ trôi chảy & mạch lạc")} value={result.criteria.fluencyCoherence} collapseExample={collapseExamples} />
            <Criterion title={t("Từ vựng")} value={result.criteria.lexicalResource} collapseExample={collapseExamples} />
            <Criterion title={t("Ngữ pháp")} value={result.criteria.grammaticalRangeAccuracy} collapseExample={collapseExamples} />
          </>
        )}
        {includePronunciationDisclosure && (
          <Criterion
            title={t("Phát âm — Chưa đánh giá")}
            value={{ summary: t("Tiêu chí này cần phân tích trực tiếp âm thanh và không thể suy ra đáng tin cậy từ transcript."), example: null }}
          />
        )}
      </div>
    </section>
  );
}

function Criterion({ title, value, collapseExample = false }: { title: string; value: CriterionFeedback; collapseExample?: boolean }) {
  const t = useT();
  const example = value.example && <p className="criterion-example"><strong>{t("Ví dụ:")}</strong> “{value.example.original}”{value.example.corrected && <> → “{value.example.corrected}”</>}</p>;
  return (
    <article className="feedback-card">
      <h3>{title}</h3>
      <p>{value.summary}</p>
      {example && (collapseExample ? <details><summary>{t("Xem ví dụ")}</summary>{example}</details> : example)}
    </article>
  );
}

function Feedback({ title, items }: { title: string; items: string[] }) {
  return (
    <article className="feedback-card">
      <h2>{title}</h2>
      <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </article>
  );
}

function assertNever(value: never): never {
  throw new Error(`Unsupported practice result: ${JSON.stringify(value)}`);
}
