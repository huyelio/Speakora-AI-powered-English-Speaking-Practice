"use client";

import { Route } from "lucide-react";
import Link from "next/link";
import React from "react";
import { useT } from "../../i18n/client";
import type { TodayPlan } from "../../modules/learning-path/today-plan";
import type { ReviewDto, StepDto } from "../../modules/learning-path/types";
import { CurrentStepCard } from "../learning-path/current-step-card";
import "../learning-path/learning-path.css";

/** What the home page needs from the learner's ACTIVE roadmap; `null` means the learner has none. */
export type RoadmapCardModel = {
  /** The step being learned; null once every step is completed. */
  step: StepDto | null;
  review: ReviewDto | null;
  today?: TodayPlan | null;
  completedSteps: number;
  totalSteps: number;
} | null;

/** "Hôm nay học gì?" on the home page: the same card as on /learning-path, read-only. */
export function RoadmapTodayCard({ model }: { model: NonNullable<RoadmapCardModel> }) {
  const t = useT();
  const toPath = <Link className="a5-text-link" href="/learning-path">{t("Xem cả lộ trình ({0}/{1} bước)", model.completedSteps, model.totalSteps)}</Link>;
  if (!model.step) {
    return (
      <section className="a5-panel lp-today-card">
        <p className="lp-eyebrow">{t("Hôm nay học gì?")}</p>
        <h2>{t("Bạn đã hoàn thành các bước học của lộ trình này")}</h2>
        {toPath}
      </section>
    );
  }
  return <CurrentStepCard step={model.step} review={model.review} plan={model.today ?? null} t={t} footer={toPath} />;
}

/** Shown under the usual next-lesson card to learners without a roadmap. */
export function RoadmapCta() {
  const t = useT();
  return (
    <div className="a5-panel lp-home-cta">
      <p><Route aria-hidden="true" size={18} /> {t("Chưa có lộ trình? Tạo lộ trình để biết hôm nay nên học gì.")}</p>
      <Link className="a5-text-link" href="/learning-path">{t("Tạo lộ trình")}</Link>
    </div>
  );
}
