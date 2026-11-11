"use client";

import { RotateCcw, TriangleAlert } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useT } from "../../i18n/client";

/** A modal <dialog>: focus is trapped by the browser and Escape cancels. `danger` is for hiding/locking. */
export function ConfirmDialog({ open, title, children, confirmLabel, busy = false, confirmDisabled = false, tone = "danger", onConfirm, onCancel }: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  busy?: boolean;
  confirmDisabled?: boolean;
  tone?: "danger" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const t = useT();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className="admin-dialog" data-tone={tone} aria-labelledby="admin-dialog-title" onCancel={(event) => { event.preventDefault(); if (!busy) onCancel(); }}>
      <div className="admin-dialog-body">
        <h2 id="admin-dialog-title">{tone === "danger" ? <TriangleAlert aria-hidden /> : <RotateCcw aria-hidden />}{title}</h2>
        {children}
      </div>
      <div className="admin-dialog-actions">
        <button type="button" className="admin-btn" data-variant="ghost" onClick={onCancel} disabled={busy} autoFocus>{t("Hủy")}</button>
        <button type="button" className="admin-btn" data-variant={tone === "danger" ? "danger" : undefined} onClick={onConfirm} disabled={busy || confirmDisabled}>{busy ? t("Đang xử lý...") : confirmLabel}</button>
      </div>
    </dialog>
  );
}
