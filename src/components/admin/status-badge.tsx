"use client";

import { useT } from "../../i18n/client";
import { statusLabels, statusTones, type Tone } from "./labels";

/** Usable from server and client views alike. */
export function Badge({ tone, label }: { tone: Tone; label: string }) {
  const t = useT();
  return <span className="admin-badge" data-tone={tone}>{t.dynamic(label)}</span>;
}

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={statusTones[status] ?? "muted"} label={statusLabels[status] ?? status} />;
}
