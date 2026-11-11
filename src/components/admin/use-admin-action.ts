"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "../../i18n/client";
import { useToast } from "./toast";

/** POSTs to an admin API, shows a toast with the outcome and refreshes the page on success. */
export function useAdminAction() {
  const t = useT();
  const router = useRouter();
  const notify = useToast();
  const [busy, setBusy] = useState(false);

  async function run(url: string, body: unknown, success: string): Promise<boolean> {
    setBusy(true);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        notify("error", t.dynamic(payload?.error?.message as string | undefined) ?? t("Không thể xử lý yêu cầu. Hãy thử lại."));
        return false;
      }
      notify("success", success);
      router.refresh();
      return true;
    } catch {
      notify("error", t("Không thể xử lý yêu cầu. Hãy thử lại."));
      return false;
    } finally {
      setBusy(false);
    }
  }

  return { busy, run };
}
