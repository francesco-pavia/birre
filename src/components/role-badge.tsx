"use client";

import { useId, useState } from "react";

import { ROLE_LABELS, ROLE_MOTTOS } from "@/lib/auth/roles";
import type { MemberRole } from "@/lib/supabase/database.types";

/** Compact role title that reveals the role's motto when toggled. */
export function RoleBadge({ role }: { role: MemberRole }) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();

  return (
    <div className="role-badge">
      <button
        type="button"
        className="role-badge-button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((open) => !open)}
      >
        <svg
          className="role-badge-icon"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 8.5h10v10a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 5 18.5v-10Z" />
          <path d="M15 10h2a2.5 2.5 0 0 1 0 5h-2" />
          <path d="M5 11h10" />
          <path d="M8 5.5c.9.9.9 1.6 0 2.5M12 4.5c.9.9.9 1.6 0 2.5" />
        </svg>
        <span>{ROLE_LABELS[role]}</span>
        <svg
          className="role-badge-chevron"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div
        className="role-badge-panel"
        id={panelId}
        data-open={expanded}
        aria-hidden={!expanded}
      >
        <div className="role-badge-panel-inner">
          <p className="role-badge-motto">{ROLE_MOTTOS[role]}</p>
        </div>
      </div>
    </div>
  );
}
