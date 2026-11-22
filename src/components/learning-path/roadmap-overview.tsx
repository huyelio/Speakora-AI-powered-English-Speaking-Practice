"use client";

import { Check, Flag, Lightbulb, Settings2, ArrowRight } from "lucide-react";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { useT } from "../../i18n/client";
import { roadmapGoalLabels } from "../../modules/learning-path/goals";
import type { LearningPathOverview, StepDto } from "../../modules/learning-path/types";
import { CurrentStepCard } from "./current-step-card";
import { stepHref } from "./labels";
import "./learning-path.css";

const width = 560;
const rowHeight = 168;
const top = 76;
const swing = [0, 150, 0, -150];

const requiredOf = (step: StepDto) => step.activities.filter((view) => view.activity.required);

type Finished = { activities: ReadonlySet<string>; steps: ReadonlySet<string> };
const nothing: Finished = { activities: new Set(), steps: new Set() };

/**
 * What became done since this browser last showed the roadmap, so the page can celebrate it once. Display only:
 * progress itself always comes from the server.
 */
function useJustFinished(overview: LearningPathOverview): Finished {
  const [finished, setFinished] = useState(nothing);
  const roadmapId = overview.roadmap?.id;
  useEffect(() => {
    if (!roadmapId) return;
    const key = `lp-seen:${roadmapId}`;
    const now = {
      activities: overview.steps.flatMap((step) => step.activities.filter((view) => view.status === "DONE").map((view) => view.activity.id)),
      steps: overview.steps.filter((step) => step.status === "COMPLETED").map((step) => step.id),
    };
    try {
      const saved = window.localStorage.getItem(key);
      if (saved) {
        const seen = JSON.parse(saved) as typeof now;
        setFinished({
          activities: new Set(now.activities.filter((id) => !seen.activities.includes(id))),
          steps: new Set(now.steps.filter((id) => !seen.steps.includes(id))),
        });
      }
      window.localStorage.setItem(key, JSON.stringify(now));
    } catch { /* No storage: nothing is celebrated, the page is otherwise the same. */ }
  }, [roadmapId, overview.steps]);
  return finished;
}

/**
 * The roadmap as a winding road: each step is a stop, the olive part of the road is how far the learner has come and
 * the current stop is ringed by its task progress. "Hôm nay học gì?" sits beside the road.
 */
export function RoadmapOverview({ overview }: { overview: LearningPathOverview }) {
  const t = useT();
  const finished = useJustFinished(overview);
  const { roadmap, steps, progress, review } = overview;
  if (!roadmap) return null;
  const currentIndex = steps.findIndex((step) => step.id === overview.currentStepId);
  const current = currentIndex >= 0 ? steps[currentIndex] : null;

  // One stop per step plus the finish flag; the road is a smooth curve through them.
  const points = [...steps.map((_, index) => index), steps.length]
    .map((index) => ({ x: width / 2 + swing[index % swing.length], y: top + index * rowHeight }));
  const height = points[points.length - 1].y + top;
  const road = points.map((point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const previous = points[index - 1];
    return `C ${previous.x} ${previous.y + rowHeight / 2} ${point.x} ${point.y - rowHeight / 2} ${point.x} ${point.y}`;
  }).join(" ");
  const walked = (current ? currentIndex : steps.length) / steps.length;
  const finish = points[steps.length];

  return (
    <div className="lp-overview">
      <section className="lp-header">
        <p>
          <strong>{t.dynamic(roadmapGoalLabels[roadmap.goalCode])}</strong>
          <span>{t("Nội dung {0}", roadmap.contentLevel)}</span>
          <span>{t("{0} phút/ngày", roadmap.minutesPerDay)}</span>
        </p>
        <Link className="a5-btn a5-btn-ghost" href="/learning-path/settings"><Settings2 aria-hidden="true" size={18} />{t("Điều chỉnh")}</Link>
      </section>

      <div className="lp-trail-layout">
        <ol className="lp-trail" style={{ height, maxWidth: width }} aria-label={t("Lộ trình của bạn")}>
          <svg className="lp-road" viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
            <path className="lp-road-base" d={road} vectorEffect="non-scaling-stroke" />
            <path className="lp-road-dash" d={road} vectorEffect="non-scaling-stroke" />
            <path className="lp-road-walked" d={road} pathLength={1} vectorEffect="non-scaling-stroke" style={{ "--walked": 1 - walked } as React.CSSProperties} />
          </svg>

          {steps.map((step, index) => {
            const isCurrent = step.id === overview.currentStepId;
            const done = step.status === "COMPLETED";
            const point = points[index];
            const side = point.x > width / 2 || (point.x === width / 2 && index % swing.length === 2) ? "is-left" : "is-right";
            const required = requiredOf(step);
            const doneCount = required.filter((view) => view.status === "DONE").length;
            const state = done ? t("Hoàn thành bước học") : isCurrent ? t("{0}/{1} việc", doneCount, required.length) : t("Sắp tới");
            const justCompleted = finished.steps.has(step.id);
            return (
              <li key={step.id} className={`lp-step is-${step.status.toLowerCase()}${isCurrent ? " is-current" : ""}${justCompleted ? " is-just-completed" : ""}`}
                style={{ left: `${(point.x / width) * 100}%`, top: point.y, "--i": index } as React.CSSProperties}>
                {isCurrent && <span className="lp-here" aria-hidden="true">{t("Bạn ở đây")}</span>}
                <Link className="lp-node" href={stepHref(step.id)} aria-current={isCurrent ? "step" : undefined}
                  aria-label={`${t("Bước {0}: {1}", step.orderIndex, t.dynamic(step.title))} · ${state}${step.reviewSuggested ? ` · ${t("nên ôn lại")}` : ""}`}>
                  {isCurrent && (
                    <svg className="lp-ring" viewBox="0 0 120 120" aria-hidden="true">
                      <circle cx="60" cy="60" r="55" />
                      <circle className="lp-ring-value" cx="60" cy="60" r="55" pathLength={1}
                        style={{ "--left": required.length ? 1 - doneCount / required.length : 1 } as React.CSSProperties} />
                    </svg>
                  )}
                  <span className="lp-node-face">{done ? <Check size={34} strokeWidth={3} aria-hidden="true" /> : step.orderIndex}</span>
                  {step.reviewSuggested && <span className="lp-node-review" aria-hidden="true"><Lightbulb size={14} /></span>}
                </Link>
                <span className={`lp-stop-label ${side}`} aria-hidden="true">
                  <small>{t("Bước {0}", step.orderIndex)}</small>
                  <strong>{t.dynamic(step.title)}</strong>
                  <em>{state}</em>
                </span>
                {justCompleted && (
                  <span className="lp-burst" aria-hidden="true">
                    {Array.from({ length: 14 }, (_, piece) => <i key={piece} style={{ "--i": piece } as React.CSSProperties} />)}
                  </span>
                )}
              </li>
            );
          })}
          <li className="lp-step lp-finish" aria-hidden="true"
            style={{ left: `${(finish.x / width) * 100}%`, top: finish.y, "--i": steps.length } as React.CSSProperties}>
            <span className="lp-node"><span className="lp-node-face"><Flag size={26} /></span></span>
            <span className="lp-stop-label is-right"><strong>{t("Cuối lộ trình")}</strong></span>
          </li>
        </ol>

        <aside className="lp-trail-side">
          <p className="lp-progress-label">{t("Đã xong {0}/{1} bước", progress.completedSteps, progress.totalSteps)}</p>
          {current ? (
            <CurrentStepCard key={current.id} step={current} review={review} plan={overview.today} t={t} justDone={finished.activities} />
          ) : (
            <section className="a5-panel lp-done">
              <h2>{t("Bạn đã hoàn thành các bước học của lộ trình này")}</h2>
              <p>{t("Hãy luyện lại bước bạn muốn, hoặc luyện tập tự do theo chủ đề.")}</p>
              <Link className="a5-btn" href="/speaking">{t("Luyện tập tự do")}<ArrowRight aria-hidden="true" size={20} /></Link>
            </section>
          )}
        </aside>
      </div>
      {finished.steps.size > 0 && <p className="lp-toast" role="status"><Check size={18} aria-hidden="true" />{t("Hoàn thành bước học")}</p>}
    </div>
  );
}
