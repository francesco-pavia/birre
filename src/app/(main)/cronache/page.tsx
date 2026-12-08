import Link from "next/link";

import { CronacheEmptyNotice } from "@/components/cronache/cronache-empty-notice";
import { CronacheIssue } from "@/components/cronache/cronache-issue";
import { CronacheMasthead } from "@/components/cronache/cronache-masthead";
import { CronacheReadMarker } from "@/components/cronache-read-marker";
import { requireMember } from "@/lib/auth/identity";
import { getCronacheArchive } from "@/lib/cronache/data";

import { cronacheFontVariables } from "./fonts";

export const metadata = { title: "Cronache di Birre · Birre Calde" };

export default async function CronachePage() {
  await requireMember();
  const entries = await getCronacheArchive();

  return (
    <>
      <CronacheReadMarker />
      <div className={`cronache-page ${cronacheFontVariables}`}>
        <Link className="back-link" href="/">
          ← Torna alla Home
        </Link>
        <CronacheMasthead />

        {entries.length === 0 ? (
          <CronacheEmptyNotice />
        ) : (
          <div className="cronache-list">
            {entries.map((entry, index) => (
              <CronacheIssue
                entry={entry}
                issueNumber={entries.length - index}
                key={entry.weekStart}
              />
            ))}
          </div>
        )}
      </div>
    </>
  );
}
