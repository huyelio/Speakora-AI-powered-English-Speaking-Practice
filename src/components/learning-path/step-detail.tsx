import { ArrowLeft, ArrowRight, ExternalLink, Trophy } from "lucide-react";
import Link from "next/link";
import React from "react";
import type { Translate } from "../../i18n/translate";
import { scenarioCards } from "../../modules/conversation/catalog";
import { isLibraryGrammar, type LegacyGrammarActivity } from "../../modules/learning-path/catalog/types";
import type { ActivityDto, StepDto } from "../../modules/learning-path/types";
import { topicDisplayName } from "../../modules/topics/display-name";
import { AcknowledgeButton, PronunciationReviewLaunch, ReviewDoneButton, SpeakingLaunch } from "./activity-actions";
import { assessmentStatusLabels, reviewTagLabels, stepStatusLabels } from "./labels";
import { StepGrammar } from "./step-grammar";
import { StepTasks } from "./step-tasks";
import { VocabPractice } from "./vocab-practice";
import "./learning-path.css";

/**
 * Error-based review (report §3.6): the latest speaking feedback points at this task. Knowledge is reviewed and
 * confirmed again; speaking needs a new session. Before the task is done, finishing it counts as the review, so the
 * box only explains. A review never locks the step or undoes a completion.
 */
function ReviewBox({ view, step, t }: { view: ActivityDto; step: StepDto; t: Translate }) {
  const review = view.review;
  if (!review) return null;
  const { activity } = view;
  const done = view.status === "DONE";
  return (
    <section className="lp-review-box" aria-label={t("Ôn lại theo nhận xét bài nói")}>
      <p><strong>{t("Ôn lại theo nhận xét bài nói")}</strong> · {t("Bài nói gần nhất cho thấy bạn nên củng cố {0}.", t.dynamic(reviewTagLabels[review.tag]))}</p>
      {!done && activity.type !== "SPEAKING" && <p className="lp-muted">{t("Hoàn thành phần này cũng được tính là đã ôn.")}</p>}
      {done && activity.type === "VOCAB" && <p className="lp-muted">{t("Luyện lại các từ bên dưới; trả lời đúng hết là đã ôn xong.")}</p>}
      {done && activity.type === "GRAMMAR_TIP" && (
        <>
          <p className="lp-muted">{t("Đọc lại bài bên dưới rồi xác nhận đã ôn.")}</p>
          <ReviewDoneButton stepId={step.id} activityId={activity.id} sourceSessionId={review.sourceSessionId} />
        </>
      )}
      {activity.type === "SPEAKING" && (
        <div className="lp-activity-actions">
          {review.assessmentStatus === "WAITING_ASSESSMENT" && <p className="lp-muted">{t("Bài ôn đang được chấm. Kết quả thường có sau ít phút.")}</p>}
          {review.sessionId && review.assessmentStatus === "ASSESSMENT_FAILED" && (
            <Link className="a5-btn a5-btn-ghost" href={`/practice/${review.sessionId}`}>{t("Mở bài ôn")}</Link>
          )}
          {(!review.sessionId || review.inProgress) && (
            <SpeakingLaunch stepId={step.id} activityId={activity.id} review={{ sourceSessionId: review.sourceSessionId, tag: review.tag }}
              label={review.inProgress ? t("Tiếp tục bài ôn") : t("Luyện lại để ôn")} />
          )}
        </div>
      )}
    </section>
  );
}

/**
 * A pronunciation review (report §3.6): the weak words of the latest speaking session. "Luyện các từ này" opens a
 * word pronunciation session when the words are in the topic's word bank; otherwise the words are only listed.
 */
function PronunciationReviewBox({ view, step, t }: { view: ActivityDto; step: StepDto; t: Translate }) {
  const review = view.review;
  if (!review || review.tag !== "PRONUNCIATION" || !step.roadmapActive) return null;
  const words = (review.words ?? []).map((entry) => entry.word);
  return (
    <section className="lp-review-box" aria-label={t("Ôn phát âm theo bài nói")}>
      <p><strong>{t("Ôn phát âm theo bài nói")}</strong> · {t("Các lượt luyện gần đây cho thấy bạn nên luyện lại các từ: {0}.", words.join(", "))}</p>
      {review.practiceAvailable
        ? <PronunciationReviewLaunch stepId={step.id} />
        : <p className="lp-muted">{t("Các từ này chưa có bài luyện phát âm trong kho. Hãy chú ý chúng ở lần nói sau.")}</p>}
    </section>
  );
}

function RequiredBody({ view, step, t }: { view: ActivityDto; step: StepDto; t: Translate }) {
  return <>{step.roadmapActive && <ReviewBox view={view} step={step} t={t} />}<TaskBody view={view} step={step} t={t} /></>;
}

function TaskBody({ view, step, t }: { view: ActivityDto; step: StepDto; t: Translate }) {
  const { activity } = view;
  if (activity.type === "VOCAB") {
    // A done activity with an open review practises again as the review.
    const reviewing = view.status === "DONE" && view.review !== null && step.roadmapActive;
    // Keyed by status so the practice starts fresh once the server reports the activity as done.
    return <VocabPractice key={`${view.status}-${reviewing}`} stepId={step.id} activityId={activity.id} words={activity.preview.words}
      canPractice={view.canAcknowledge || reviewing} reviewSourceSessionId={reviewing ? view.review!.sourceSessionId : undefined} />;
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
  const othersLeft = step.activities.some((other) => other.activity.required && other.activity.id !== activity.id && other.status !== "DONE");
  const prompts = step.speakingPrompts ?? [];
  return (
    <>
      <p>{t("Bạn sẽ trả lời {0} câu, chủ đề {1}:", activity.source.questionCodes.length,
        t.dynamic(topicDisplayName(activity.source.topicSlug, activity.source.topicSlug)))}</p>
      {prompts.length > 0 && <ul className="lp-prompts">{prompts.map((prompt) => <li key={prompt} lang="en">{prompt}</li>)}</ul>}
      {view.assessmentStatus && <p className={`lp-assessment is-${view.assessmentStatus.toLowerCase()}`}>{t.dynamic(assessmentStatusLabels[view.assessmentStatus])}</p>}
      {view.assessmentStatus === "WAITING_ASSESSMENT" && (
        <p className="lp-muted">{othersLeft
          ? t("Kết quả thường có sau ít phút. Bạn có thể học tiếp phần khác trong lúc chờ.")
          : t("Kết quả thường có sau ít phút. Bước sẽ hoàn thành khi có kết quả, bạn có thể quay lại sau.")}</p>
      )}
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

/**
 * One step: the step's name in a sidebar with its tasks (step-tasks.tsx lays the page out), a "step done" banner with
 * the next step above the selected task, and the optional extras as links under the tasks. Task bodies are rendered
 * here, on the server, and handed to the tabs.
 */
export function StepDetail({ step, t }: { step: StepDto; t: Translate }) {
  const required = step.activities.filter((view) => view.activity.required);
  const optional = step.activities.filter((view) => !view.activity.required);
  const completed = step.status === "COMPLETED";

  // head, notices and extras are keyed: StepTasks (a client component) places them among siblings, and React warns
  // about server-made elements there that have no key.
  const head = (
    <header key="head" className="lp-side-head">
      <Link className="a5-text-link lp-back" href="/learning-path"><ArrowLeft aria-hidden="true" size={16} />{t("Lộ trình học")}</Link>
      <span className="lp-step-no">{t("Bước {0}", step.orderIndex)} · {t.dynamic(stepStatusLabels[step.status])}</span>
      <h1>{t.dynamic(step.title)}</h1>
    </header>
  );

  const notices = (
    <>
      {!step.roadmapActive && <p key="archived" className="a5-panel lp-muted">{t("Bước này thuộc lộ trình cũ. Bạn vẫn xem được tiến độ đã lưu.")}</p>}
      {completed && step.roadmapActive && (
        <section key="done" className="lp-step-done" aria-labelledby="lp-step-done-title">
          <span className="lp-step-done-icon" aria-hidden="true"><Trophy size={28} /></span>
          <div>
            <h2 id="lp-step-done-title">{t("Bạn đã hoàn thành bước này")}</h2>
            <p>{step.nextStep ? t("Bước tiếp theo đang chờ bạn. Bạn vẫn có thể ôn lại các việc bên dưới.") : t("Đây là bước cuối của lộ trình. Bạn vẫn có thể ôn lại các việc bên dưới.")}</p>
          </div>
          <div className="lp-step-done-actions">
            {step.nextStep ? (
              <Link className="a5-btn" href={`/learning-path/steps/${step.nextStep.id}`}>
                {t("Sang Bước {0}: {1}", step.nextStep.orderIndex, t.dynamic(step.nextStep.title))}<ArrowRight aria-hidden="true" size={20} />
              </Link>
            ) : null}
            <Link className={step.nextStep ? "a5-btn a5-btn-ghost" : "a5-btn"} href="/learning-path">{t("Về lộ trình")}</Link>
          </div>
        </section>
      )}
    </>
  );

  const extras = optional.length > 0 && (
    <section key="extras" className="lp-extras" aria-labelledby="lp-extras-title">
      <h2 id="lp-extras-title">{t("Luyện thêm")} <small>{t("Không bắt buộc")}</small></h2>
      <ul>
        {optional.map((view) => { const { activity } = view; return (
          <li key={activity.id} id={activity.id}>
            {activity.type === "PRONUNCIATION" && (
              <>
                <Link href={`/vocabulary/topics/${activity.source.topicSlug}`}>
                  {t("Phát âm: {0}", activity.preview.words.join(", "))}<ExternalLink aria-hidden="true" size={14} />
                </Link>
                <PronunciationReviewBox view={view} step={step} t={t} />
              </>
            )}
            {activity.type === "ROLEPLAY" && (
              <Link href={`/conversation/session?scenario=${encodeURIComponent(activity.source.scenarioKey)}`}>
                {t("Hội thoại AI: {0}", t.dynamic(scenarioCards.find((card) => card.key === activity.source.scenarioKey)?.title ?? activity.source.scenarioKey))}<ExternalLink aria-hidden="true" size={14} />
              </Link>
            )}
          </li>
        ); })}
      </ul>
    </section>
  );

  return (
    <div className="lp-step-detail">
      <StepTasks step={step} head={head} notices={notices} extras={extras}
        panels={Object.fromEntries(required.map((view) => [view.activity.id, <RequiredBody key={view.activity.id} view={view} step={step} t={t} />]))} />
    </div>
  );
}
