"use client";

import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import React, { useRef, useState } from "react";
import { useT } from "../../i18n/client";
import { msg } from "../../i18n/translate";
import { roadmapGoalCodes } from "../../modules/learning-path/catalog/types";
import { roadmapGoalLabels } from "../../modules/learning-path/goals";
import type { RoadmapPreview, RoadmapSettings } from "../../modules/learning-path/types";
import { cefrOptions, dailyGoalMinutes, type CefrLevel } from "../../modules/profile/types";
import { roadmapApi, RoadmapApiError } from "./api";
import "./learning-path.css";

const reasonLabels = { GOAL_MATCH: msg("Phù hợp mục tiêu"), CORE_FOUNDATION: msg("Nền tảng chung") } as const;

type Props = {
  initial: RoadmapSettings;
  /** Set when adjusting an ACTIVE roadmap: its settings and the revision a change must match. */
  current?: { settings: RoadmapSettings; revision: number };
  levelSource: "SELF_REPORTED" | "QUICK_CHECK" | null;
};

/**
 * First-time setup and later adjustment. Preview writes nothing; confirm recomputes on the server under a request id,
 * so a double click or a lost response cannot create a second roadmap. Changing only the minutes keeps the roadmap.
 */
export function RoadmapSetup({ initial, current, levelSource }: Props) {
  const t = useT();
  const router = useRouter();
  const [settings, setSettings] = useState(initial);
  const [preview, setPreview] = useState<RoadmapPreview | null>(null);
  const [pending, setPending] = useState<"preview" | "confirm" | null>(null);
  const [error, setError] = useState("");
  const requestId = useRef<string | null>(null);
  const minutesOnly = !!current && current.settings.goalCode === settings.goalCode && current.settings.contentLevel === settings.contentLevel;
  const unchanged = minutesOnly && current.settings.minutesPerDay === settings.minutesPerDay;

  function change(patch: Partial<RoadmapSettings>) {
    setSettings((previous) => ({ ...previous, ...patch }));
    setPreview(null);
    setError("");
    requestId.current = null;
  }

  async function run(kind: "preview" | "confirm", work: () => Promise<void>) {
    if (pending) return;
    setPending(kind);
    setError("");
    try {
      await work();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t("Không thể xử lý yêu cầu. Hãy thử lại."));
      if (reason instanceof RoadmapApiError && reason.code === "CONFLICT_REVISION") router.refresh();
      setPending(null);
    }
  }

  const showPreview = () => run("preview", async () => {
    setPreview(await roadmapApi<RoadmapPreview>("/preview", settings));
    setPending(null);
  });

  const confirm = () => run("confirm", async () => {
    if (minutesOnly && current) {
      await roadmapApi("/settings", { minutesPerDay: settings.minutesPerDay, expectedRevision: current.revision }, "PATCH");
    } else {
      requestId.current ??= crypto.randomUUID();
      await roadmapApi("/confirm", { ...settings, requestId: requestId.current, expectedRevision: current?.revision ?? null });
    }
    router.push("/learning-path");
    router.refresh();
  });

  return (
    <div className="lp-setup">
      <section className="a5-panel lp-form" aria-labelledby="lp-setup-title">
        <h2 id="lp-setup-title">{current ? t("Điều chỉnh lộ trình") : t("Thiết lập lộ trình")}</h2>

        <fieldset>
          <legend>{t("Mục tiêu chính")}</legend>
          <div className="lp-options">
            {roadmapGoalCodes.map((goalCode) => (
              <label key={goalCode} className="lp-option">
                <input type="radio" name="goal" checked={settings.goalCode === goalCode} onChange={() => change({ goalCode })} />
                <span>{t.dynamic(roadmapGoalLabels[goalCode])}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="lp-field">
          <span>{t("Mức nội dung")}</span>
          <select value={settings.contentLevel} onChange={(event) => change({ contentLevel: event.target.value as CefrLevel })}>
            {cefrOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.value} · {t.dynamic(option.label)}</option>
            ))}
          </select>
          <small>
            {levelSource === "QUICK_CHECK" ? t("Gợi ý từ bài kiểm tra nhanh. Đây là mức nội dung để học, không phải chứng nhận trình độ.")
              : t("Lấy từ trình độ bạn tự chọn. Đây là mức nội dung để học, không phải chứng nhận trình độ.")}
          </small>
        </label>

        <fieldset>
          <legend>{t("Thời gian mỗi ngày")}</legend>
          <div className="lp-options">
            {dailyGoalMinutes.map((minutes) => (
              <label key={minutes} className="lp-option">
                <input type="radio" name="minutes" checked={settings.minutesPerDay === minutes} onChange={() => change({ minutesPerDay: minutes })} />
                <span>{t("{0} phút", minutes)}</span>
              </label>
            ))}
          </div>
          {current && <small className="lp-muted">{t("Đổi thời gian chỉ thay đổi các việc chưa làm trong kế hoạch hôm nay; các bước và việc đã xong được giữ.")}</small>}
        </fieldset>

        {error && <p className="lp-error" role="alert">{error}</p>}

        <div className="lp-actions">
          {minutesOnly ? (
            <button className="a5-btn" type="button" disabled={unchanged || pending !== null} onClick={() => void confirm()}>
              {pending === "confirm" ? t("Đang lưu…") : t("Lưu thời lượng")}
            </button>
          ) : (
            <button className="a5-btn" type="button" disabled={pending !== null} onClick={() => void showPreview()}>
              {pending === "preview" ? t("Đang xem trước…") : t("Xem lộ trình đề xuất")}<ArrowRight aria-hidden="true" size={20} />
            </button>
          )}
        </div>
      </section>

      {preview && (
        <section className="a5-panel lp-preview" aria-live="polite">
          {preview.pageState === "NO_CONTENT" ? (
            <>
              <h2>{t("Chưa có đủ bài học cho mục tiêu và mức này")}</h2>
              <p>{t("Hãy chọn lựa chọn khác hoặc luyện tập tự do.")}</p>
              <div className="lp-actions">
                {preview.availableChoices.map((choice) => (
                  <button key={`${choice.goalCode}-${choice.contentLevel}`} className="a5-btn a5-btn-ghost" type="button" onClick={() => change(choice)}>
                    {t.dynamic(roadmapGoalLabels[choice.goalCode])} · {choice.contentLevel}
                  </button>
                ))}
                <a className="a5-text-link" href="/speaking">{t("Luyện tập tự do")}</a>
              </div>
            </>
          ) : (
            <>
              <h2>{t("Lộ trình đề xuất")}</h2>
              <p className="lp-muted">{t("Nội dung tham chiếu {0}. Lộ trình có thể thay đổi sau khi bạn học.", settings.contentLevel)}</p>
              <ol className="lp-preview-steps">
                {preview.steps.map((step) => (
                  <li key={step.unitId}>
                    <span className="lp-step-no">{t("Bước {0}", step.orderIndex)}</span>
                    <div>
                      <strong>{t.dynamic(step.title)}</strong>
                      <p>{t.dynamic(step.objective)}</p>
                      <small>
                        {t.dynamic(reasonLabels[step.reason])}{step.preferredTopic ? ` · ${t("Chủ đề bạn thích")}` : ""}
                      </small>
                    </div>
                  </li>
                ))}
              </ol>
              {preview.skippedKnown > 0 && <p className="lp-muted">{t("Đã bỏ qua {0} bước bạn đã học xong.", preview.skippedKnown)}</p>}
              {current && <p className="lp-muted">{t("Lộ trình cũ được lưu lại; các hoạt động đã hoàn thành vẫn được giữ.")}</p>}
              <div className="lp-actions">
                <button className="a5-btn" type="button" disabled={pending !== null} onClick={() => void confirm()}>
                  {pending === "confirm" ? t("Đang tạo…") : current ? t("Áp dụng lộ trình mới") : t("Tạo lộ trình")}
                </button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
