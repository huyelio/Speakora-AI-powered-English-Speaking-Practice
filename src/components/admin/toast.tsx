"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { useT } from "../../i18n/client";

export type ToastTone = "success" | "error";
type Toast = { id: number; tone: ToastTone; message: string };
type Notify = (tone: ToastTone, message: string) => void;

const ToastContext = createContext<Notify>(() => {});
let nextId = 1;

/** Lives in the admin shell, so a toast survives the navigation that follows a save. */
export function ToastProvider({ children, initial = [] }: { children: ReactNode; initial?: Omit<Toast, "id">[] }) {
  const t = useT();
  const [toasts, setToasts] = useState<Toast[]>(() => initial.map((toast) => ({ ...toast, id: nextId++ })));
  const dismiss = useCallback((id: number) => setToasts((current) => current.filter((toast) => toast.id !== id)), []);
  const notify = useCallback<Notify>((tone, message) => {
    const id = nextId++;
    setToasts((current) => [...current.slice(-2), { id, tone, message }]);
    window.setTimeout(() => dismiss(id), tone === "error" ? 8000 : 4500);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={notify}>
      {children}
      <div className="admin-toasts" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className="admin-toast" data-tone={toast.tone}>
            {toast.tone === "error" ? <CircleAlert aria-hidden /> : <CircleCheck aria-hidden />}
            <span>{toast.message}</span>
            <button type="button" aria-label={t("Đóng")} onClick={() => dismiss(toast.id)}><X aria-hidden /></button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): Notify {
  return useContext(ToastContext);
}
