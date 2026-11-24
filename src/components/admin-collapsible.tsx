import type { ReactNode } from "react";

/** Native disclosure used by the Gestione page; works without JavaScript. */
export function AdminCollapsible({
  eyebrow,
  title,
  count,
  children,
}: {
  eyebrow: string;
  title: string;
  count?: number;
  children: ReactNode;
}) {
  return (
    <details className="admin-collapsible">
      <summary>
        <span className="eyebrow">{eyebrow}</span>
        <strong>{title}</strong>
        {count !== undefined ? <span className="season-chip">{count}</span> : null}
        <span className="admin-chevron" aria-hidden="true">
          ⌄
        </span>
      </summary>
      <div className="admin-collapsible-body">{children}</div>
    </details>
  );
}
