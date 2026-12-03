import { timingSafeEqual } from "node:crypto";

import { generateCronacheForWeek } from "@/lib/cronache/actions";
import { previousZurichWeekStart } from "@/lib/cronache/weekly-data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(request: Request): boolean {
  const expected = process.env.CRONACHE_CRON_SECRET;
  const received = request.headers.get("x-cronache-secret");
  if (!expected || !received || received.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(received), Buffer.from(expected));
}

function isMondayNoonInZurich(now: Date): boolean {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Zurich",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hour12: false,
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return (
    value("weekday") === "Mon" &&
    Number(value("hour")) === 12 &&
    Number(value("minute")) <= 30
  );
}

/** Called by pg_cron on Monday at 12:00 Zurich. Generates the closed week. */
export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return new Response("Unauthorized", { status: 401 });
  }
  if (!isMondayNoonInZurich(new Date())) {
    return Response.json({ skipped: "not Monday noon in Zurich" });
  }

  const weekStart = previousZurichWeekStart();
  const result = await generateCronacheForWeek(weekStart, true);
  return Response.json({ weekStart, status: result.status, message: result.message });
}
