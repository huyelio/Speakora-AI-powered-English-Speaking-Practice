"use client";

import React, { useState } from "react";
import { Eye, EyeOff, History, Pencil, Send, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useT } from "../../i18n/client";
import { ConfirmDialog } from "./confirm-dialog";
import { RowMenu } from "./row-menu";
import { useToast } from "./toast";
import { useAdminAction } from "./use-admin-action";

type Props = { id: string; title: string; status: string; usedBy?: string[] };

function useGrammarActions(id: string, title: string) {
  const t = useT();
  const router = useRouter();
  const notify = useToast();
  const { busy, run } = useAdminAction();
  const [confirming, setConfirming] = useState<"hide" | "delete" | null>(null);
  const [deleting, setDeleting] = useState(false);

  const setStatus = (status: "PUBLISHED" | "ARCHIVED") => run(
    `/api/admin/grammar/${id}/status`, { status },
    status === "ARCHIVED" ? t("Đã ẩn bài “{0}”.", title) : t("Đã xuất bản bài “{0}”.", title),
  );
  const hide = async () => { if (await setStatus("ARCHIVED")) setConfirming(null); };
  const remove = async () => {
    setDeleting(true);
    try {
      const response = await fetch(`/api/admin/grammar/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        notify("error", t.dynamic(payload?.error?.message as string | undefined) ?? t("Không thể xử lý yêu cầu. Hãy thử lại."));
        return;
      }
      notify("success", t("Đã xóa bài “{0}”.", title));
      setConfirming(null);
      router.push("/admin/grammar");
      router.refresh();
    } finally {
      setDeleting(false);
    }
  };
  return { busy: busy || deleting, confirming, setConfirming, setStatus, hide, remove };
}

function Dialogs({ title, usedBy, actions }: { title: string; usedBy: string[]; actions: ReturnType<typeof useGrammarActions> }) {
  const t = useT();
  return (
    <>
      <ConfirmDialog open={actions.confirming === "hide"} title={t("Ẩn bài “{0}”?", title)} confirmLabel={t("Ẩn bài")} busy={actions.busy}
        onConfirm={actions.hide} onCancel={() => actions.setConfirming(null)}>
        <p>{t("Người học sẽ không thấy bài này trong danh sách ngữ pháp. Những lần đã học vẫn được giữ.")}</p>
        {usedBy.length ? <p>{t("Bài đang dùng trong lộ trình ({0}). Người học mới sẽ không nhận được bước này cho tới khi bài được xuất bản lại.", usedBy.join(", "))}</p> : null}
      </ConfirmDialog>
      <ConfirmDialog open={actions.confirming === "delete"} title={t("Xóa bài nháp “{0}”?", title)} confirmLabel={t("Xóa bài")} busy={actions.busy}
        onConfirm={actions.remove} onCancel={() => actions.setConfirming(null)}>
        <p>{t("Bài nháp sẽ bị xóa hẳn. Bài đã xuất bản thì không xóa được, chỉ ẩn được.")}</p>
      </ConfirmDialog>
    </>
  );
}

export function GrammarRowMenu({ id, title, status, usedBy = [] }: Props) {
  const t = useT();
  const actions = useGrammarActions(id, title);
  return (
    <RowMenu label={t("Thao tác cho {0}", title)} items={[
      { label: t("Sửa bài"), icon: Pencil, href: `/admin/grammar/${id}` },
      { label: t("Xem lịch sử thay đổi"), icon: History, href: `/admin/audit?entityType=grammar_item&entityId=${id}` },
      status === "PUBLISHED"
        ? { label: t("Ẩn bài"), icon: EyeOff, tone: "danger", onSelect: () => actions.setConfirming("hide") }
        : status === "ARCHIVED"
          ? { label: t("Xuất bản lại"), icon: Eye, onSelect: () => actions.setStatus("PUBLISHED") }
          : { label: t("Xóa bài nháp"), icon: Trash2, tone: "danger", onSelect: () => actions.setConfirming("delete") },
    ]}>
      <Dialogs title={title} usedBy={usedBy} actions={actions} />
    </RowMenu>
  );
}

export function GrammarStatusControl({ id, title, status, usedBy = [] }: Props) {
  const t = useT();
  const actions = useGrammarActions(id, title);
  return (
    <div className="admin-card admin-row" style={{ justifyContent: "space-between" }}>
      <span>{status === "PUBLISHED" ? t("Bài đang hiển thị với người học.") : status === "DRAFT" ? t("Bài đang là nháp: người học chưa thấy.") : t("Bài đang ẩn: người học không thấy.")}</span>
      <div className="admin-row">
        {status === "PUBLISHED" ? (
          <button type="button" className="admin-btn" data-variant="danger" disabled={actions.busy} onClick={() => actions.setConfirming("hide")}><EyeOff aria-hidden />{t("Ẩn bài")}</button>
        ) : (
          <button type="button" className="admin-btn" disabled={actions.busy} onClick={() => actions.setStatus("PUBLISHED")}>
            {status === "DRAFT" ? <Send aria-hidden /> : <Eye aria-hidden />}{status === "DRAFT" ? t("Xuất bản") : t("Xuất bản lại")}
          </button>
        )}
        {status === "DRAFT" ? (
          <button type="button" className="admin-btn" data-variant="danger" disabled={actions.busy} onClick={() => actions.setConfirming("delete")}><Trash2 aria-hidden />{t("Xóa bài nháp")}</button>
        ) : null}
      </div>
      <Dialogs title={title} usedBy={usedBy} actions={actions} />
    </div>
  );
}
