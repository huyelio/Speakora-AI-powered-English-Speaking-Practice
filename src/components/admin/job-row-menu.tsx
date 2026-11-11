"use client";

import { Ellipsis, History, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useT } from "../../i18n/client";
import { ConfirmDialog } from "./confirm-dialog";
import { useToast } from "./toast";

/** Retry restarts every failed job of the session through the existing atomic retry. */
export function JobRowMenu({ sessionId, retryable, failedJobs }: { sessionId: string; retryable: boolean; failedJobs: number }) {
  const t = useT();
  const router = useRouter();
  const notify = useToast();
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const shortId = sessionId.slice(0, 8);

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

  async function retry() {
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/jobs/sessions/${sessionId}/retry`, { method: "POST" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify("error", t.dynamic(payload?.error?.message as string | undefined) ?? t("Không thể chạy lại job. Hãy thử lại."));
        if (response.status === 409) router.refresh();
        return;
      }
      notify("success", t("Đã đưa {0} job của phiên {1} vào hàng đợi.", payload.retried, shortId));
      setConfirming(false);
      router.refresh();
    } catch {
      notify("error", t("Không thể chạy lại job. Hãy thử lại."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="admin-menu" ref={ref}>
      <button type="button" className="admin-icon-btn" aria-label={t("Thao tác cho phiên {0}", shortId)} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Ellipsis aria-hidden />
      </button>
      {open ? (
        <div className="admin-menu-pop" role="menu">
          {retryable ? (
            <button type="button" role="menuitem" onClick={() => { setOpen(false); setConfirming(true); }}><RotateCcw aria-hidden />{t("Thử lại phiên này")}</button>
          ) : null}
          <Link role="menuitem" href={`/admin/audit?entityType=practice_session&entityId=${sessionId}`}><History aria-hidden />{t("Xem lịch sử thay đổi")}</Link>
        </div>
      ) : null}
      <ConfirmDialog open={confirming} tone="primary" title={t("Chạy lại phiên {0}?", shortId)} confirmLabel={t("Chạy lại")} busy={busy}
        onCancel={() => setConfirming(false)} onConfirm={retry}>
        <p>{t("{0} job lỗi của phiên này sẽ được đưa lại vào hàng đợi với số lần thử đặt về 0. Khi xử lý xong, người học sẽ thấy kết quả như bình thường.", failedJobs)}</p>
      </ConfirmDialog>
    </div>
  );
}
