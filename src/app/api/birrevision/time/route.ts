import { NextResponse } from "next/server";

/** Server-time probe used to estimate the client/server clock offset. */
export function GET() {
  return NextResponse.json(
    { now: Date.now() },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
