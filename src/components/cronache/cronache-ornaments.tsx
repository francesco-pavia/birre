type OrnamentProps = { className?: string };

/** Symmetrical engraved divider used between masthead and editorial blocks. */
export function FlourishDivider({ className }: OrnamentProps) {
  return (
    <svg className={className} viewBox="0 0 240 26" fill="none" aria-hidden="true">
      <path d="M2 13H72M168 13H238" stroke="currentColor" strokeWidth="1" />
      <path d="M12 9V17M228 9V17" stroke="currentColor" strokeWidth="1" />
      <path
        d="M72 13c14-1 18-8 28-8 8 0 10 6 6 9-4 3-9 0-7-4 1-3 6-4 9-1M168 13c-14-1-18-8-28-8-8 0-10 6-6 9 4 3 9 0 7-4-1-3-6-4-9-1"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinecap="round"
      />
      <path
        d="M106 13c6-7 13-10 14-3 1 7-6 10-14 3Zm28 0c-6-7-13-10-14-3-1 7 6 10 14 3Z"
        stroke="currentColor"
        strokeWidth="1"
      />
      <path d="M120 5l5 8-5 8-5-8 5-8Z" fill="currentColor" />
    </svg>
  );
}

/** Short ornament for small breaks between paragraphs or metadata. */
export function SmallRule({ className }: OrnamentProps) {
  return (
    <svg className={className} viewBox="0 0 120 14" fill="none" aria-hidden="true">
      <path d="M2 7h42M76 7h42" stroke="currentColor" strokeWidth="1" />
      <path d="M60 2l5 5-5 5-5-5 5-5Z" fill="currentColor" />
      <path d="M50 7c3-3 6-3 9 0m2 0c3-3 6-3 9 0" stroke="currentColor" strokeWidth="1" />
    </svg>
  );
}

/** Floral rosette used inside the corners of engraved frames. */
export function CornerRosette({ className }: OrnamentProps) {
  return (
    <svg className={className} viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <circle cx="20" cy="20" r="4.5" stroke="currentColor" strokeWidth="1" />
      <circle cx="20" cy="20" r="1.4" fill="currentColor" />
      <path
        d="M20 3c3 5 3 9 0 13-3-4-3-8 0-13Zm0 34c-3-5-3-9 0-13 3 4 3 8 0 13ZM3 20c5-3 9-3 13 0-4 3-8 3-13 0Zm34 0c-5 3-9 3-13 0 4-3 8-3 13 0ZM8 8c6 1 9 4 10 9-5-1-8-4-10-9Zm24 24c-6-1-9-4-10-9 5 1 8 4 10 9ZM32 8c-1 6-4 9-9 10 1-5 4-8 9-10ZM8 32c1-6 4-9 9-10-1 5-4 8-9 10Z"
        stroke="currentColor"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Small diamond used as a publication marker. */
export function IssueDiamond({ className }: OrnamentProps) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 1l7 7-7 7-7-7 7-7Z" stroke="currentColor" strokeWidth="1" />
      <path d="M8 4l4 4-4 4-4-4 4-4Z" fill="currentColor" />
    </svg>
  );
}
