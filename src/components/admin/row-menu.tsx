"use client";

import { Ellipsis, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";

export type RowMenuItem = { label: string; icon: LucideIcon; href?: string; onSelect?: () => void; tone?: "danger" };

/** The "⋯" menu at the end of a table row. Closes on outside click and Escape. Dialogs go in `children`. */
export function RowMenu({ label, items, children }: { label: string; items: RowMenuItem[]; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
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

  return (
    <div className="admin-menu" ref={ref}>
      <button type="button" className="admin-icon-btn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Ellipsis aria-hidden />
      </button>
      {open ? (
        <div className="admin-menu-pop" role="menu">
          {items.map(({ label: itemLabel, icon: Icon, href, onSelect, tone }) => href ? (
            <Link key={itemLabel} role="menuitem" href={href} data-tone={tone}><Icon aria-hidden />{itemLabel}</Link>
          ) : (
            <button key={itemLabel} type="button" role="menuitem" data-tone={tone} onClick={() => { setOpen(false); onSelect?.(); }}><Icon aria-hidden />{itemLabel}</button>
          ))}
        </div>
      ) : null}
      {children}
    </div>
  );
}
