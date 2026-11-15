import { ArrowLeft, Check, ExternalLink } from "lucide-react";
import Link from "next/link";
import React from "react";
import type { Translate } from "../../i18n/translate";
import { scenarioCards } from "../../modules/conversation/catalog";
import { isLibraryGrammar, type LegacyGrammarActivity } from "../../modules/learning-path/catalog/types";
import type { ActivityDto, StepDto } from "../../modules/learning-path/types";
import { topicDisplayName } from "../../modules/topics/display-name";
import { AcknowledgeButton, SpeakingLaunch } from "./activity-actions";
import { ActivityFold } from "./activity-fold";
import { activityTaskLabels, assessmentStatusLabels, stepStatusLabels } from "./labels";
import { StepGrammar } from "./step-grammar";
import { VocabPractice } from "./vocab-practice";
import "./learning-path.css";

function RequiredBody({ view, step, t }: { view: ActivityDto; step: StepDto; t: Translate }) {
  const { activity } = view;
  if (activity.type === "VOCAB") {
    // Keyed by status so the practice starts fresh once the server reports the activity as done.
    return <VocabPractice key={view.status} stepId={step.id} activityId={activity.id} words={activity.preview.words} canPractice={view.canAcknowledge} />;
  }
  if (activity.type === "GRAMMAR_TIP" && isLibraryGrammar(activity)) {
    const lesson = activity.preview?.lesson;
    return lesson
      ? <StepGrammar lesson={lesson} stepId={step.id} activityId={activity.id} canAcknowledge={view.canAcknowledge} />
      : <p className="lp-error">{t("Bài ngữ pháp của bước này chưa sẵn sàng.")}</p>;
  }
  if (activity.type === "GRAMMAR_TIP") {
    // Roadmaps confirmed before 2026-11-15 kept the hard-coded patterns.
    return (
      <>
        <ul className="lp-patterns">
          {(activity as LegacyGrammarActivity).preview.patterns.map((pattern) => (
            <li key={pattern.pattern}>
              <strong lang="en">{pattern.pattern}</strong>
              <span>{pattern.vi}</span>
              {pattern.examples.map((example) => <em key={example} lang="en">{example}</em>)}
            </li>
          ))}
        </ul>
        {view.canAcknowledge && <AcknowledgeButton stepId={step.id} activityId={activity.id} />}
      </>
    );
  }
  if (activity.type !== "SPEAKING") return null;

  // A launched session not yet submitted (also a repeat after DONE) is resumed, not replaced.
  const inProgress = view.latestSessionId !== null && view.assessmentStatus === null;
  const prompts = step.speakingPrompts ?? [];
  return (
    <>
      <p>{t("Bạn sẽ trả lời {0} câu, chủ đề {1}:", activity.source.questionCodes.length,
        t.dynamic(topicDisplayName(activity.source.topicSlug, activity.source.topicSlug)))}</p>
      {prompts.length > 0 && <ul className="lp-prompts">{prompts.map((prompt) => <li key={prompt} lang="en">{prompt}</li>)}</ul>}
      {view.assessmentStatus && <p className={`lp-assessment is-${view.assessmentStatus.toLowerCase()}`}>{t.dynamic(assessmentStatusLabels[view.assessmentStatus])}</p>}
      {view.assessmentStatus === "WAITING_ASSESSMENT" && <p className="lp-muted">{t("Kết quả thường có sau ít phút. Bạn có thể học tiếp phần khác trong lúc chờ.")}</p>}
      {view.assessmentStatus === "ASSESSMENT_FAILED" && <p className="lp-muted">{t("Mở phiên để thử chấm lại. Bước chưa hoàn thành khi chưa có kết quả.")}</p>}
      <div className="lp-activity-actions">
        {view.canLaunch && !view.latestSessionId && <SpeakingLaunch stepId={step.id} activityId={activity.id} label={t("Luyện nói")} />}
        {view.canLaunch && inProgress && <SpeakingLaunch stepId={step.id} activityId={activity.id} label={t("Tiếp tục luyện nói")} />}
        {view.latestSessionId && view.assessmentStatus && (
          <Link className="a5-btn" href={`/practice/${view.latestSessionId}`}>
            {view.assessmentStatus === "ASSESSMENT_AVAILABLE" ? t("Xem phản hồi") : t("Mở phiên")}
          </Link>
        )}
        {view.canLaunch && view.latestSessionId && !inProgress && <SpeakingLaunch stepId={step.id} activityId={activity.id} label={t("Luyện lại")} repeat />}
      </div>
    </>
  );
}

/** What the folded line says about a task, so a closed task still tells the learner what is inside. */
function taskSummary(view: ActivityDto, t: Translate): string {
  const { activity } = view;
  if (activity.type === "VOCAB") return t("{0} từ", activity.preview.words.length);
  if (activity.type === "GRAMMAR_TIP") {
    return isLibraryGrammar(activity)
      ? activity.preview?.lesson?.title ?? ""
      : t("{0} mẫu câu", (activity as LegacyGrammarActivity).preview.patterns.length);
  }
  if (activity.type === "SPEAKING") return t("{0} câu", activity.source.questionCodes.length);
  return "";
}

/**
 * One step as a to-do list: the task to do now is open, finished and later tasks fold to one line (tap to open).
 * The optional extras follow in one small block.
 */
export function StepDetail({ step, t }: { step: StepDto; t: Translate }) {
  const required = step.activities.filter((view) => view.activity.required);
  const optional = step.activities.filter((view) => !view.activity.required);
  const doneCount = required.filter((view) => view.status === "DONE").length;
  // The task to do now: the first unfinished one in order. When all are done, everything stays folded.
  const currentId = required.find((view) => view.status !== "DONE")?.activity.id ?? null;

  return (
    <div className="lp-step-detail">
      <Link className="a5-text-link lp-back" href="/learning-path"><ArrowLeft aria-hidden="true" size={16} />{t("Lộ trình học")}</Link>
      <header className="a5-hub-head">
        <span className="a5-badge">{t("Bước {0}", step.orderIndex)} · {t.dynamic(stepStatusLabels[step.status])}</span>
        <h1>{t.dynamic(step.title)}</h1>
        <p>{t.dynamic(step.objective)}</p>
      </header>
      {!step.roadmapActive && <p className="a5-panel lp-muted">{t("Bước này thuộc lộ trình cũ. Bạn vẫn xem được tiến độ đã lưu.")}</p>}
      <p className="lp-muted">{t("Làm lần lượt {0} việc dưới đây để hoàn thành bước này.", required.length)} <strong>{t("Đã xong {0}/{1}.", doneCount, required.length)}</strong></p>

      <ol className="a5-panel lp-activities">
        {required.map((view, index) => {
          const done = view.status === "DONE";
          const current = view.activity.id === currentId;
          return (
            // Keyed by "is current" so finishing a task (router refresh) folds it and opens the next one.
            <ActivityFold key={`${view.activity.id}-${current}`} id={view.activity.id} defaultOpen={current}
              className={`lp-activity${done ? " is-done" : ""}${current ? " is-current" : ""}`}
              head={(
                <>
                  <span className="lp-check" aria-hidden="true">{done ? <Check size={16} /> : index + 1}</span>
                  <span className="lp-activity-title">
                    <span className="lp-activity-name">{t.dynamic(activityTaskLabels[view.activity.type])}</span>
                    <small>{taskSummary(view, t)}</small>
                  </span>
                  <span className="lp-activity-meta">
                    {done ? t("Xong") : current ? t("Làm tiếp · {0} phút", view.activity.estimatedMinutes) : t("{0} phút", view.activity.estimatedMinutes)}
                  </span>
                </>
              )}>
              <RequiredBody view={view} step={step} t={t} />
            </ActivityFold>
          );
        })}
      </ol>

      {optional.length > 0 && (
        <section className="a5-panel lp-extras" aria-labelledby="lp-extras-title">
          <h2 id="lp-extras-title">{t("Luyện thêm")}</h2>
          <p className="lp-muted">{t("Không bắt buộc và không tính vào tiến độ.")}</p>
          <ul>
            {optional.map(({ activity }) => (
              <li key={activity.id} id={activity.id}>
                {activity.type === "PRONUNCIATION" && (
                  <>
                    <span>{t("Phát âm: {0}", activity.preview.words.join(", "))}</span>
                    <Link className="a5-text-link" href={`/vocabulary/topics/${activity.source.topicSlug}`}>{t("Mở")}<ExternalLink aria-hidden="true" size={14} /></Link>
                  </>
                )}
                {activity.type === "ROLEPLAY" && (
                  <>
                    <span>{t("Hội thoại AI: {0}", t.dynamic(scenarioCards.find((card) => card.key === activity.source.scenarioKey)?.title ?? activity.source.scenarioKey))}</span>
                    <Link className="a5-text-link" href={`/conversation/session?scenario=${encodeURIComponent(activity.source.scenarioKey)}`}>{t("Mở")}<ExternalLink aria-hidden="true" size={14} /></Link>
                  </>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
