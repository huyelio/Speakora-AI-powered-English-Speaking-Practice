"use client";

import React, { useEffect, useState } from "react";
import { useT } from "../../i18n/client";

/** Loads a private answer recording on demand. Guests are identified by their HttpOnly cookie, sent automatically. */
export function AuthorizedAudio({ endpoint, className = "secondary" }: { endpoint: string; className?: string }) {
  const t = useT();
  const [url, setUrl] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "failed">("idle");

  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  async function load() {
    setState("loading");
    try {
      const response = await fetch(endpoint, { cache: "no-store" });
      if (!response.ok) throw new Error("Audio unavailable");
      setUrl(URL.createObjectURL(await response.blob()));
      setState("idle");
    } catch {
      setState("failed");
    }
  }

  if (url) return <audio controls preload="metadata" src={url} />;
  return (
    <>
      {state === "failed" && <p className="error" role="alert">{t("Không thể tải bản ghi âm.")}</p>}
      <button className={className} disabled={state === "loading"} onClick={load}>
        {state === "loading" ? t("Đang tải bản ghi…") : state === "failed" ? t("Thử tải lại") : t("▶ Nghe bản ghi âm")}
      </button>
    </>
  );
}
