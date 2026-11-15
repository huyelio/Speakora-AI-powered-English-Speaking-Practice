"use client";

import { ChevronDown } from "lucide-react";
import React, { useEffect, useState, type ReactNode } from "react";

/**
 * One task of a step, folded to a single line unless it is the task to do now. A link to `#<id>` (today card,
 * review hint) opens that task instead, so every entry point lands on an open task.
 */
export function ActivityFold({ id, defaultOpen, className, head, children }: {
  id: string; defaultOpen: boolean; className: string; head: ReactNode; children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  useEffect(() => {
    const follow = () => {
      if (window.location.hash === `#${id}`) setOpen(true);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [id]);

  return (
    <li id={id} className={`${className}${open ? " is-open" : ""}`}>
      <h2 className="lp-activity-heading">
        <button type="button" className="lp-activity-head" aria-expanded={open} aria-controls={`${id}-body`} onClick={() => setOpen((value) => !value)}>
          {head}
          <ChevronDown aria-hidden="true" size={20} className="lp-fold-icon" />
        </button>
      </h2>
      <div id={`${id}-body`} className="lp-activity-body" hidden={!open}>{children}</div>
    </li>
  );
}
