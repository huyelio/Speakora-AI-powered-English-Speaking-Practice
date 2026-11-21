"use client";

import { ArrowRight, Check } from "lucide-react";
import React, { useCallback, useEffect, useState, type ReactNode } from "react";
import { useT } from "../../i18n/client";
import type { ActivityDto, RoadmapReward, StepDto } from "../../modules/learning-path/types";
import { CelebrationProvider } from "./celebration";
import { taskState } from "./current-step-card";
import { activityTaskLabels } from "./labels";
import { ProgressSync } from "./progress-sync";

/** The task to open when nothing else says which: the first unfinished one, else the first. */
const defaultTask = (required: readonly ActivityDto[]) => (required.find((view) => view.status !== "DONE") ?? required[0])?.activity.id ?? null;

/** ✓ done, ● started, ○ not started. */
const dotState = (view: ActivityDto) => (view.status === "DONE" ? "done" : view.status === "IN_PROGRESS" ? "doing" : "todo");

/**
 * The step page's layout: a sticky sidebar (the step's `head`, progress, the required tasks as a vertical list of
 * tabs, the optional `extras`) beside the selected task's panel, with `notices` above it. Below 860px the sidebar
 * dissolves into one column: head, the tasks as a row of pills, the panel, then the extras.
 * `#<activityId>` in the URL opens that task, so links from the today card still land on it. Completions inside a
 * panel open the reward overlay, which then moves on to the next unfinished task.
 */
export function StepTasks({ step, panels, head, notices, extras }: {
  step: StepDto; panels: Record<string, ReactNode>; head: ReactNode; notices?: ReactNode; extras?: ReactNode;
}) {
  const t = useT();
  const required = step.activities.filter((view) => view.activity.required);
  const [selected, setSelected] = useState(() => defaultTask(required));
  const doneCount = required.filter((view) => view.status === "DONE").length;

  const select = useCallback((id: string) => {
    setSelected(id);
    window.history.replaceState(null, "", `#${id}`);
  }, []);

  useEffect(() => {
    const follow = () => {
      const id = window.location.hash.slice(1);
      if (required.some((view) => view.activity.id === id)) setSelected(id);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
    // The ids of a step never change; only the first render and hash changes matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** The next unfinished task after `activityId` in the suggested order, wrapping round; null when none is left. */
  const nextAfter = useCallback((activityId: string) => {
    const index = required.findIndex((view) => view.activity.id === activityId);
    const ordered = [...required.slice(index + 1), ...required.slice(0, index)];
    return ordered.find((view) => view.status !== "DONE") ?? null;
  }, [required]);

  const describe = useCallback((reward: RoadmapReward) => {
    const view = required.find((entry) => entry.activity.id === reward.activityId);
    if (!view) return null;
    const next = nextAfter(reward.activityId);
    return {
      taskType: view.activity.type,
      stepOrder: step.orderIndex,
      nextTask: next ? { id: next.activity.id, type: next.activity.type } : null,
      nextStep: step.nextStep,
    };
  }, [required, nextAfter, step.orderIndex, step.nextStep]);

  const onContinue = useCallback((nextTaskId: string | null) => {
    if (nextTaskId) select(nextTaskId);
  }, [select]);

  return (
    <CelebrationProvider describe={describe} onContinue={onContinue}>
      {step.roadmapActive && <ProgressSync />}
      <div className="lp-step-layout">
        <aside className="lp-step-side">
          {head}
          <div className="lp-side-progress">
            <strong>{t("Đã xong {0}/{1} việc", doneCount, required.length)}</strong>
            <div className="lp-quiz-bar" aria-hidden="true"><span style={{ width: `${(doneCount / Math.max(1, required.length)) * 100}%` }} /></div>
          </div>
          <div className="lp-task-list" role="tablist" aria-label={t("Các việc của bước này")} aria-orientation="vertical">
            {required.map((view, index) => {
              const state = dotState(view);
              const isSelected = view.activity.id === selected;
              // Only an assessment worth knowing about gets a line; the dot already says done / started / not started.
              const note = view.status !== "DONE" && view.assessmentStatus ? taskState(view, t) : null;
              return (
                <button key={view.activity.id} type="button" role="tab" id={`${view.activity.id}-tab`}
                  aria-selected={isSelected} aria-controls={view.activity.id} tabIndex={isSelected ? 0 : -1}
                  className={`lp-task-tab is-${state}${isSelected ? " is-selected" : ""}`}
                  onClick={() => select(view.activity.id)}
                  onKeyDown={(event) => {
                    const move = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
                    if (!move) return;
                    event.preventDefault();
                    const target = required[(index + move + required.length) % required.length].activity.id;
                    select(target);
                    document.getElementById(`${target}-tab`)?.focus();
                  }}>
                  <span className="lp-task-dot" aria-hidden="true">{state === "done" && <Check size={15} strokeWidth={3} />}</span>
                  <span className="lp-task-tab-text">
                    <strong>{t.dynamic(activityTaskLabels[view.activity.type])}</strong>
                    {note && <small>{note}</small>}
                    {state === "done" && <span className="visually-hidden">{t("Xong")}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          {extras}
        </aside>

        <div className="lp-step-main">
          {notices}
          {required.map((view) => {
            const next = view.status === "DONE" ? nextAfter(view.activity.id) : null;
            return (
              <section key={view.activity.id} id={view.activity.id} role="tabpanel" aria-labelledby={`${view.activity.id}-tab`}
                className={`a5-panel lp-task${view.status === "DONE" ? " is-done" : ""}`} hidden={view.activity.id !== selected}>
                <div className="lp-task-body">{panels[view.activity.id]}</div>
                {next && (
                  <footer className="lp-task-foot">
                    <button type="button" className="a5-btn" onClick={() => select(next.activity.id)}>
                      {t("Tiếp: {0}", t.dynamic(activityTaskLabels[next.activity.type]))}<ArrowRight aria-hidden="true" size={20} />
                    </button>
                  </footer>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </CelebrationProvider>
  );
}
