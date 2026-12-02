"use client";

import React, { useState } from "react";
import { Eye, EyeOff, Send, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useT } from "../../i18n/client";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./toast";
import { useAdminAction } from "./use-admin-action";

/** Publish, hide or delete a test set from its page. */
export function IeltsSetStatusControl({ id, title, status, reviewCount }: { id: string; title: string; status: string; reviewCount: number }) {
  const t = useT();
  const router = useRouter();
  const notify = useToast();
  const { busy, run } = useAdminAction();
  const [confirming, setConfirming] = useState<"publish" | "hide" | "delete" | null>(null);
  const [deleting, setDeleting] = useState(false);

  const setStatus = async (next: "PUBLISHED" | "ARCHIVED") => {
    const done = await run(`/api/admin/ielts-sets/${id}/status`, { status: next },
      next === "ARCHIVED" ? t("Đã ẩn bộ đề “{0}”.", title) : t("Đã xuất bản bộ đề “{0}”.", title));
    if (done) setConfirming(null);
  };
  const remove = async () => {
    setDeleting(true);
    try {
      const response = await fetch(`/api/admin/ielts-sets/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        notify("error", t.dynamic(payload?.error?.message as string | undefined) ?? t("Không thể xử lý yêu cầu. Hãy thử lại."));
        return;
      }
      notify("success", t("Đã xóa bộ đề “{0}”.", title));
      router.push("/admin/ielts-sets");
      router.refresh();
    } finally {
      setDeleting(false);
    }
  };
  const working = busy || deleting;

  return (
    <div className="admin-card admin-row" style={{ justifyContent: "space-between" }}>
      <span>{status === "PUBLISHED" ? t("Bộ đề đang được dùng cho phiên luyện IELTS.") : status === "DRAFT" ? t("Bộ đề đang là nháp: chưa dùng cho phiên luyện.") : t("Bộ đề đang ẩn: không dùng cho phiên luyện mới.")}</span>
      <div className="admin-row">
        {status === "PUBLISHED" ? (
          <button type="button" className="admin-btn" data-variant="danger" disabled={working} onClick={() => setConfirming("hide")}><EyeOff aria-hidden />{t("Ẩn bộ đề")}</button>
        ) : (
          <button type="button" className="admin-btn" disabled={working} onClick={() => setConfirming("publish")}>
            {status === "DRAFT" ? <Send aria-hidden /> : <Eye aria-hidden />}{status === "DRAFT" ? t("Xuất bản") : t("Xuất bản lại")}
          </button>
        )}
        {status === "DRAFT" ? (
          <button type="button" className="admin-btn" data-variant="danger" disabled={working} onClick={() => setConfirming("delete")}><Trash2 aria-hidden />{t("Xóa bộ đề nháp")}</button>
        ) : null}
      </div>
      <ConfirmDialog open={confirming === "publish"} title={t("Xuất bản bộ đề “{0}”?", title)} confirmLabel={t("Xuất bản")} busy={working}
        onConfirm={() => setStatus("PUBLISHED")} onCancel={() => setConfirming(null)}>
        <p>{reviewCount
          ? t("{0} câu hỏi đang chờ duyệt hoặc nháp sẽ được chuyển sang đang dùng. Hãy đọc lại các câu bên dưới trước khi xuất bản.", reviewCount)
          : t("Bộ đề sẽ được dùng cho các phiên luyện IELTS mới.")}</p>
      </ConfirmDialog>
      <ConfirmDialog open={confirming === "hide"} title={t("Ẩn bộ đề “{0}”?", title)} confirmLabel={t("Ẩn bộ đề")} busy={working}
        onConfirm={() => setStatus("ARCHIVED")} onCancel={() => setConfirming(null)}>
        <p>{t("Phiên luyện mới sẽ không dùng bộ đề này. Các phiên đã làm vẫn giữ nguyên câu hỏi.")}</p>
      </ConfirmDialog>
      <ConfirmDialog open={confirming === "delete"} title={t("Xóa bộ đề nháp “{0}”?", title)} confirmLabel={t("Xóa bộ đề")} busy={working}
        onConfirm={remove} onCancel={() => setConfirming(null)}>
        <p>{t("Chỉ bộ đề bị xóa. Các cụm và câu hỏi vẫn còn trong ngân hàng câu hỏi.")}</p>
      </ConfirmDialog>
    </div>
  );
}
