import Link from "next/link";

import { getCronacheNotificationCount } from "@/lib/notifications/in-app";

/** Compact illustrated journal button shown left of the Home season insignia. */
export async function CronacheIcon() {
  const unseen = await getCronacheNotificationCount();

  return (
    <Link
      href="/cronache"
      className="cronache-icon"
      aria-label={
        unseen > 0
          ? `Cronache di Birre, ${unseen} ${unseen === 1 ? "nuova cronaca" : "nuove cronache"}`
          : "Apri le Cronache di Birre"
      }
      title="Cronache di Birre"
      data-sfx="journal"
    >
      <svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="cronache-cover" x1="20" y1="20" x2="94" y2="96" gradientUnits="userSpaceOnUse">
            <stop stopColor="#92283B" />
            <stop offset="1" stopColor="#681527" />
          </linearGradient>
          <linearGradient id="cronache-beer" x1="38" y1="44" x2="63" y2="82" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FBC044" />
            <stop offset="1" stopColor="#EF8B14" />
          </linearGradient>
          <linearGradient id="cronache-foam" x1="40" y1="30" x2="68" y2="48" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFF7E2" />
            <stop offset="1" stopColor="#FFE2AB" />
          </linearGradient>
          <linearGradient id="cronache-pencil" x1="85" y1="45" x2="98" y2="92" gradientUnits="userSpaceOnUse">
            <stop stopColor="#FFD05A" />
            <stop offset="1" stopColor="#F29A12" />
          </linearGradient>
        </defs>

        {/* Journal and its page block, tilted like the supplied artwork. */}
        <g transform="rotate(-8 58 60)">
          <rect x="17" y="29" width="88" height="74" rx="9" fill="#FFF0CF" stroke="#3A1C1A" strokeWidth="3.5" />
          <path d="M22 38H100M22 46H100M22 54H100" stroke="#E7CDA0" strokeWidth="2" strokeLinecap="round" />
          <rect x="11" y="19" width="88" height="76" rx="9" fill="url(#cronache-cover)" stroke="#3A1C1A" strokeWidth="4" />
          <path d="M11 27Q11 19 19 19H31V95H19Q11 95 11 87Z" fill="#5A1222" opacity=".72" />
          <path d="M18 39Q23 41 28 39M18 78Q23 80 28 78" stroke="#3A1C1A" strokeWidth="3" strokeLinecap="round" />
          <rect x="86" y="19" width="9" height="76" fill="#F3A71D" stroke="#3A1C1A" strokeWidth="3" />

          {/* Foaming beer mug on the cover. */}
          <g>
            <path
              d="M62 52H68A10 10 0 0 1 68 72H62V67H67A5 5 0 0 0 67 57H62Z"
              fill="#FFE9BD"
              stroke="#3A1C1A"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path
              d="M37 47H62V76A6 6 0 0 1 56 82H43A6 6 0 0 1 37 76Z"
              fill="url(#cronache-beer)"
              stroke="#3A1C1A"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path d="M43 55V72" stroke="#FFD980" strokeWidth="4" strokeLinecap="round" opacity=".8" />
            <circle cx="55" cy="56" r="2.6" fill="#FFE3A0" />
            <circle cx="52" cy="64" r="2.2" fill="#FFE3A0" />
            <circle cx="56" cy="71" r="2.6" fill="#FFE3A0" />
            <circle cx="48" cy="75" r="2" fill="#FFE3A0" />
            <path
              d="M34 47Q31 41 37 38Q39 31 47 33Q52 26 59 31Q66 29 68 36Q74 39 70 46Q66 50 61 47H38Z"
              fill="url(#cronache-foam)"
              stroke="#3A1C1A"
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
            <path d="M74 31L76 37M80 35L76 41M84 42L78 45" stroke="#F7B933" strokeWidth="4" strokeLinecap="round" />
          </g>
        </g>

        {/* Pencil resting over the bottom-right corner. */}
        <g transform="rotate(28 92 68)">
          <rect x="85" y="40" width="13" height="52" rx="4" fill="url(#cronache-pencil)" stroke="#3A1C1A" strokeWidth="3.5" />
          <rect x="85" y="33" width="13" height="10" rx="5" fill="#E85B4C" stroke="#3A1C1A" strokeWidth="3.5" />
          <rect x="85" y="42" width="13" height="6" fill="#D9D2C2" stroke="#3A1C1A" strokeWidth="2.5" />
          <path d="M85 92L91.5 105L98 92Z" fill="#F2C48F" stroke="#3A1C1A" strokeWidth="3.5" strokeLinejoin="round" />
          <path d="M89 99L91.5 105L94 99Z" fill="#3A1C1A" />
          <path d="M89 50V86" stroke="#FFE08A" strokeWidth="2" strokeLinecap="round" opacity=".85" />
        </g>
      </svg>
      {unseen > 0 ? (
        <span className="cronache-badge" aria-hidden="true">
          {unseen}
        </span>
      ) : null}
    </Link>
  );
}
