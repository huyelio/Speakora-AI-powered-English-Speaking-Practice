import { ArrowRight, Check, Hourglass, Lightbulb } from "lucide-react";
import Link from "next/link";
import React from "react";
import type { Translate } from "../../i18n/translate";
import type { PlanItem, TodayPlan } from "../../modules/learning-path/today-plan";
import type { ActivityDto, ReviewDto, StepDto } from "../../modules/learning-path/types";
import { activityTaskLabels, stepHref } from "./labels";
import "./learning-path.css";

function taskLabel(view: ActivityDto, t: Translate) {
  return view.activity.type === "SPEAKING"
    ? t("Luyện nói ({0} câu)", view.activity.source.questionCodes.length)
    : t.dynamic(activityTaskLabels[view.activity.type]);
}

/** One task's state in a word or two; the step page and the today card use the same wording. */
export function taskState(view: ActivityDto, t: Translate) {
  if (view.status === "DONE") return t("Xong");
  if (view.assessmentStatus === "WAITING_ASSESSMENT") return t("Đang chấm bài");
  if (view.assessmentStatus === "ASSESSMENT_FAILED") return t("Chấm bài lỗi, cần thử lại");
  if (view.assessmentStatus === "ASSESSMENT_AVAILABLE") return t("Đã có phản hồi");
  if (view.status === "IN_PROGRESS") return t("Đang làm dở");
  return "";
}

function nextLabel(view: ActivityDto, t: Translate) {
  if (view.activity.type !== "SPEAKING") return t.dynamic(activityTaskLabels[view.activity.type]);
  if (view.assessmentStatus === "ASSESSMENT_FAILED") return t("Xem bài nói");
  return view.status === "IN_PROGRESS" && view.assessmentStatus === null ? t("Tiếp tục luyện nói") : t("Luyện nói");
}

function planLabel(item: PlanItem, t: Translate) {
  const task = t.dynamic(activityTaskLabels[item.activityType]);
  return item.kind === "REVIEW" ? t("Ôn lại: {0}", task.toLowerCase()) : task;
}

/**
 * "Hôm nay học gì?" as today's plan (report §3.4.2): at most four tasks that fit the daily minutes, a review first,
 * then the current step, then the next one. Done tasks stay ticked; one button opens the next planned task. When
 * nothing planned is left, the learner may still choose to go over the estimate.
 */
function PlanCard({ step, plan, review, t, footer, justDone }: {
  step: StepDto; plan: TodayPlan; review: ReviewDto | null; t: Translate; footer?: React.ReactNode; justDone?: ReadonlySet<string>;
}) {
  const items = plan.items.filter((item) => item.state !== "CANCELLED");
  const next = items.find((item) => item.state === "PLANNED");
  const nextView = next?.kind === "ACTIVITY" ? step.activities.find((view) => view.activity.id === next.activityId) : undefined;
  const anyDone = items.some((item) => item.state === "DONE");
  const waiting = step.activities.some((view) => view.activity.required && view.status !== "DONE" && view.assessmentStatus === "WAITING_ASSESSMENT");
  const reviewPlanned = items.some((item) => item.kind === "REVIEW");

  return (
    <section className="a5-panel lp-today-card" aria-labelledby="lp-today-title">
      <p className="lp-eyebrow">{t("Hôm nay học gì?")}</p>
      <h2 id="lp-today-title">{t("Bước {0}: {1}", step.orderIndex, t.dynamic(step.title))}</h2>

      {items.length > 0 && (
        <ol className="lp-checklist">
          {items.map((item, index) => {
            const done = item.state === "DONE";
            return (
              <li key={item.key} className={[done && "is-done", justDone?.has(item.activityId) && "is-just-done"].filter(Boolean).join(" ") || undefined}>
                <span className="lp-check" aria-hidden="true">{done ? <Check size={16} /> : index + 1}</span>
                <Link href={stepHref(item.stepId, item.activityId)}>{planLabel(item, t)}</Link>
                {item.stepId !== step.id && <span className="lp-plan-step">{t("Bước {0}", item.stepOrder)}</span>}
                {done && <span className="lp-check-state">{t("Xong")}</span>}
              </li>
            );
          })}
        </ol>
      )}

      <div className="lp-today-actions">
        {next ? (
          <Link className="a5-btn" href={stepHref(next.stepId, next.activityId)}>
            {next.kind === "REVIEW" ? t("Ôn lại ngay") : nextView ? nextLabel(nextView, t) : planLabel(next, t)}<ArrowRight aria-hidden="true" size={20} />
          </Link>
        ) : anyDone ? (
          <p className="lp-plan-done"><Check aria-hidden="true" size={18} />{t("Xong kế hoạch hôm nay")}</p>
        ) : plan.extra ? (
          <p className="lp-muted">{t("Hôm nay chưa có việc vừa thời gian bạn chọn.")}</p>
        ) : waiting ? (
          <p className="lp-muted">{t("Bài nói đang được chấm. Bước này sẽ hoàn thành khi có kết quả.")}</p>
        ) : null}
        {!next && plan.extra && (
          <Link className="a5-btn a5-btn-ghost" href={stepHref(plan.extra.stepId, plan.extra.activityId)}>
            {anyDone ? t("Học thêm: {0}", planLabel(plan.extra, t)) : t("Học vượt dự kiến: {0}", planLabel(plan.extra, t))}
          </Link>
        )}
        {footer}
      </div>

      {review && !reviewPlanned && (
        <p className="lp-review-note">
          <Lightbulb aria-hidden="true" size={18} />
          <span>{t("Gợi ý ôn: {0} của Bước {1}, theo nhận xét bài nói gần nhất.", t.dynamic(activityTaskLabels[review.targetType]).toLowerCase(), review.stepOrder)}</span>
          <Link className="a5-text-link" href={stepHref(review.stepId, review.targetActivityId)}>{t("Xem lại")}</Link>
        </p>
      )}
    </section>
  );
}

/**
 * "Hôm nay học gì?": today's plan when there is one; otherwise the current step's required activities as a
 * checklist with one button to the next thing to do and at most one review hint. Shared by the learning-path page
 * and the home page. `justDone` (activity ids) only plays the "vừa xong" effect.
 */
export function CurrentStepCard({ step, review, plan = null, t, footer, justDone }: {
  step: StepDto; review: ReviewDto | null; plan?: TodayPlan | null; t: Translate; footer?: React.ReactNode; justDone?: ReadonlySet<string>;
}) {
  if (plan) return <PlanCard step={step} plan={plan} review={review} t={t} footer={footer} justDone={justDone} />;
  const required = step.activities.filter((view) => view.activity.required)
    .sort((left, right) => left.activity.orderIndex - right.activity.orderIndex);
  const next = required.find((view) => view.status !== "DONE" && view.assessmentStatus !== "WAITING_ASSESSMENT");
  const waiting = required.some((view) => view.assessmentStatus === "WAITING_ASSESSMENT" && view.status !== "DONE");

  return (
    <section className="a5-panel lp-today-card" aria-labelledby="lp-today-title">
      <p className="lp-eyebrow">{t("Hôm nay học gì?")}</p>
      <h2 id="lp-today-title">{t("Bước {0}: {1}", step.orderIndex, t.dynamic(step.title))}</h2>
      <p className="lp-muted">{t.dynamic(step.objective)}</p>

      <ol className="lp-checklist">
        {required.map((view, index) => {
          const done = view.status === "DONE";
          return (
            <li key={view.activity.id} className={[done && "is-done", justDone?.has(view.activity.id) && "is-just-done"].filter(Boolean).join(" ") || undefined}>
              <span className="lp-check" aria-hidden="true">
                {done ? <Check size={16} /> : view.assessmentStatus === "WAITING_ASSESSMENT" ? <Hourglass size={15} /> : index + 1}
              </span>
              <Link href={stepHref(step.id, view.activity.id)}>{taskLabel(view, t)}</Link>
              {taskState(view, t) && <span className="lp-check-state">{taskState(view, t)}</span>}
            </li>
          );
        })}
      </ol>

      <div className="lp-today-actions">
        {next ? (
          <Link className="a5-btn" href={stepHref(step.id, next.activity.id)}>{nextLabel(next, t)}<ArrowRight aria-hidden="true" size={20} /></Link>
        ) : waiting ? (
          <p className="lp-muted">{t("Bài nói đang được chấm. Bước này sẽ hoàn thành khi có kết quả.")}</p>
        ) : null}
        {footer}
      </div>

      {review && (
        <p className="lp-review-note">
          <Lightbulb aria-hidden="true" size={18} />
          <span>{t("Gợi ý ôn: {0} của Bước {1}, theo nhận xét bài nói gần nhất.", t.dynamic(activityTaskLabels[review.targetType]).toLowerCase(), review.stepOrder)}</span>
          <Link className="a5-text-link" href={stepHref(review.stepId, review.targetActivityId)}>{t("Xem lại")}</Link>
        </p>
      )}
    </section>
  );
}
