import Link from "next/link";

/** Compact Home shortcut to the photo board, beside the Cronache journal. */
export function BachecaLink() {
  return (
    <Link
      href="/bacheca"
      className="bacheca-icon"
      aria-label="Apri la Bacheca delle Memorie"
      title="Bacheca delle Memorie"
    >
      <svg
        className="bacheca-icon-glyph"
        viewBox="0 0 48 48"
        fill="none"
        aria-hidden="true"
      >
        <rect x="5" y="10" width="32" height="27" rx="5" fill="var(--gold-pale)" stroke="currentColor" strokeWidth="2.5" />
        <rect x="12" y="5" width="32" height="27" rx="5" fill="var(--surface)" stroke="currentColor" strokeWidth="2.5" />
        <circle cx="35" cy="14" r="3.5" fill="var(--gold)" />
        <path d="M17 28l6-7 5 5 4-4 7 8" stroke="var(--green)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="bacheca-icon-label" aria-hidden="true">BACHECA</span>
    </Link>
  );
}
