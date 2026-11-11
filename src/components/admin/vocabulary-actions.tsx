"use client";

import { Eye, EyeOff, History, Pencil } from "lucide-react";
import { useState } from "react";
import { useT } from "../../i18n/client";
import { ConfirmDialog } from "./confirm-dialog";
import { RowMenu } from "./row-menu";
import { useAdminAction } from "./use-admin-action";

function HideWordDialog({ open, word, busy, onConfirm, onCancel }: { open: boolean; word: string; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const t = useT();
  return (
    <ConfirmDialog open={open} title={t("Ẩn từ “{0}”?", word)} confirmLabel={t("Ẩn từ")} busy={busy} onConfirm={onConfirm} onCancel={onCancel}>
      <p>{t("Từ sẽ không xuất hiện trong phiên học mới. Người học không ôn lại hay luyện phát âm từ này được nữa và tổng số từ đã thuộc của chủ đề sẽ giảm. Các phiên cũ giữ nguyên nội dung.")}</p>
    </ConfirmDialog>
  );
}

function useWordStatus(id: string, word: string) {
  const t = useT();
  const { busy, run } = useAdminAction();
  const [confirming, setConfirming] = useState(false);
  const setStatus = (status: string) => run(`/api/admin/vocabulary/${id}/status`, { status }, status === "ARCHIVED" ? t("Đã ẩn từ “{0}”.", word) : t("Đã cập nhật trạng thái của “{0}”.", word));
  const hide = async () => { if (await setStatus("ARCHIVED")) setConfirming(false); };
  return { busy, confirming, setConfirming, setStatus, hide };
}

export function WordRowMenu({ id, word, status }: { id: string; word: string; status: string }) {
  const t = useT();
  const actions = useWordStatus(id, word);
  return (
    <RowMenu label={t("Thao tác cho {0}", word)} items={[
      { label: t("Sửa từ"), icon: Pencil, href: `/admin/vocabulary/${id}` },
      { label: t("Xem lịch sử thay đổi"), icon: History, href: `/admin/audit?entityType=vocabulary_item&entityId=${id}` },
      status === "ARCHIVED"
        ? { label: t("Hiện lại (Đang dùng)"), icon: Eye, onSelect: () => actions.setStatus("ACTIVE") }
        : { label: t("Ẩn từ"), icon: EyeOff, tone: "danger", onSelect: () => actions.setConfirming(true) },
    ]}>
      <HideWordDialog open={actions.confirming} word={word} busy={actions.busy} onConfirm={actions.hide} onCancel={() => actions.setConfirming(false)} />
    </RowMenu>
  );
}

export function WordStatusControl({ id, word, status }: { id: string; word: string; status: string }) {
  const t = useT();
  const actions = useWordStatus(id, word);
  return (
    <div className="admin-card admin-row" style={{ justifyContent: "space-between" }}>
      <span>{status === "ACTIVE" ? t("Từ đang được dùng trong phiên học mới.") : status === "DRAFT" ? t("Từ đang là nháp: chưa xuất hiện với người học.") : t("Từ đang ẩn: người học không thấy trong phiên mới.")}</span>
      <div className="admin-row">
        {status === "DRAFT" ? <button type="button" className="admin-btn" disabled={actions.busy} onClick={() => actions.setStatus("ACTIVE")}><Eye aria-hidden />{t("Đưa vào sử dụng")}</button> : null}
        {status === "ARCHIVED"
          ? <button type="button" className="admin-btn" disabled={actions.busy} onClick={() => actions.setStatus("ACTIVE")}><Eye aria-hidden />{t("Hiện lại (Đang dùng)")}</button>
          : <button type="button" className="admin-btn" data-variant="danger" disabled={actions.busy} onClick={() => actions.setConfirming(true)}><EyeOff aria-hidden />{t("Ẩn từ")}</button>}
      </div>
      <HideWordDialog open={actions.confirming} word={word} busy={actions.busy} onConfirm={actions.hide} onCancel={() => actions.setConfirming(false)} />
    </div>
  );
}
