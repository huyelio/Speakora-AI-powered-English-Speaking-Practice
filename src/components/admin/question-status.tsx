"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { useT } from "../../i18n/client";
import { QUESTION_STATUSES, type QuestionStatus } from "../../modules/admin/questions/input";
import { statusLabels } from "./labels";
import { HideQuestionDialog, useQuestionStatus } from "./question-row-menu";
import { StatusBadge } from "./status-badge";

/** Hiding sets ARCHIVED after a confirmation; the question is never deleted. */
export function QuestionStatusControl({ id, code, status }: { id: string; code: string; status: QuestionStatus }) {
  const t = useT();
  const [next, setNext] = useState<QuestionStatus>(status === "ARCHIVED" ? "ACTIVE" : "REVIEW");
  const [confirming, setConfirming] = useState(false);
  const { busy, setStatus } = useQuestionStatus();
  const hidden = status === "ARCHIVED";

  return (
    <div className="admin-card admin-form">
      <div className="admin-row" style={{ justifyContent: "space-between" }}>
        <div className="admin-row">
          <span className="admin-muted">{t("Trạng thái hiện tại:")}</span>
          <StatusBadge status={status} />
        </div>
        {hidden ? (
          <button type="button" className="admin-btn" data-variant="ghost" disabled={busy} onClick={() => setStatus(id, code, "ACTIVE")}><Eye aria-hidden />{t("Hiện lại (Đang dùng)")}</button>
        ) : (
          <button type="button" className="admin-btn" data-variant="danger" disabled={busy} onClick={() => setConfirming(true)}><EyeOff aria-hidden />{t("Ẩn câu hỏi")}</button>
        )}
      </div>
      <div className="admin-row">
        <label>{t("Đổi sang trạng thái khác")}
          <select value={next} onChange={(event) => setNext(event.target.value as QuestionStatus)}>
            {QUESTION_STATUSES.filter((value) => value !== status && value !== "ARCHIVED").map((value) => <option key={value} value={value}>{t.dynamic(statusLabels[value])}</option>)}
          </select>
        </label>
        <button type="button" className="admin-btn" data-variant="ghost" style={{ alignSelf: "flex-end" }} disabled={busy || next === status} onClick={() => setStatus(id, code, next)}>{t("Áp dụng")}</button>
      </div>
      <HideQuestionDialog open={confirming} code={code} busy={busy} onCancel={() => setConfirming(false)}
        onConfirm={async () => { if (await setStatus(id, code, "ARCHIVED")) setConfirming(false); }} />
    </div>
  );
}
