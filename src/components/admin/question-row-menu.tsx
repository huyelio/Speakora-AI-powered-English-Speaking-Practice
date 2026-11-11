"use client";

import { Ellipsis, Eye, EyeOff, History, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n/client";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./toast";

/** Posts to the existing status API; hiding asks for confirmation first. */
export function useQuestionStatus() {
  const t = useT();
  const router = useRouter();
  const notify = useToast();
  const [busy, setBusy] = useState(false);

  async function setStatus(id: string, code: string, status: string) {
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/questions/${id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        notify("error", t.dynamic(payload?.error?.message as string | undefined) ?? t("Không thể đổi trạng thái. Hãy thử lại."));
        return false;
      }
      notify("success", status === "ARCHIVED" ? t("Đã ẩn câu hỏi {0}.", code) : t("Đã cập nhật trạng thái {0}.", code));
      router.refresh();
      return true;
    } catch {
      notify("error", t("Không thể đổi trạng thái. Hãy thử lại."));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, setStatus };
}

export function HideQuestionDialog({ open, code, busy, onConfirm, onCancel }: { open: boolean; code: string; busy: boolean; onConfirm: () => void; onCancel: () => void }) {
  const t = useT();
  return (
    <ConfirmDialog open={open} title={t("Ẩn câu hỏi {0}?", code)} confirmLabel={t("Ẩn câu hỏi")} busy={busy} onConfirm={onConfirm} onCancel={onCancel}>
      <p>{t("Câu hỏi sẽ không được chọn cho phiên luyện mới. Các phiên đã dùng câu hỏi này vẫn giữ nguyên nội dung. Bạn có thể hiện lại bất cứ lúc nào.")}</p>
    </ConfirmDialog>
  );
}

export function QuestionRowMenu({ id, code, status }: { id: string; code: string; status: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { busy, setStatus } = useQuestionStatus();
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const hidden = status === "ARCHIVED";
  return (
    <div className="admin-menu" ref={ref}>
      <button type="button" className="admin-icon-btn" aria-label={t("Thao tác cho {0}", code)} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Ellipsis aria-hidden />
      </button>
      {open ? (
        <div className="admin-menu-pop" role="menu">
          <Link role="menuitem" href={`/admin/questions/${id}`}><Pencil aria-hidden />{t("Sửa câu hỏi")}</Link>
          <Link role="menuitem" href={`/admin/audit?entityType=question&entityId=${id}`}><History aria-hidden />{t("Xem lịch sử thay đổi")}</Link>
          {hidden ? (
            <button type="button" role="menuitem" onClick={async () => { setOpen(false); await setStatus(id, code, "ACTIVE"); }}><Eye aria-hidden />{t("Hiện lại (Đang dùng)")}</button>
          ) : (
            <button type="button" role="menuitem" data-tone="danger" onClick={() => { setOpen(false); setConfirming(true); }}><EyeOff aria-hidden />{t("Ẩn câu hỏi")}</button>
          )}
        </div>
      ) : null}
      <HideQuestionDialog open={confirming} code={code} busy={busy} onCancel={() => setConfirming(false)}
        onConfirm={async () => { if (await setStatus(id, code, "ARCHIVED")) setConfirming(false); }} />
    </div>
  );
}
