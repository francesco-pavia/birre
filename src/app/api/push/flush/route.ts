import { timingSafeEqual } from "node:crypto";

import * as webpush from "web-push";

import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isAuthorized(request: Request): boolean {
  const expected = process.env.PUSH_CRON_SECRET;
  const received = request.headers.get("x-push-secret");
  if (!expected || !received || received.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(received), Buffer.from(expected));
}

/** Called by pg_cron once a minute. Sends queued, opted-in notifications. */
export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return new Response("Unauthorized", { status: 401 });
  }

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!publicKey || !privateKey || !subject) {
    return Response.json({ error: "push not configured" }, { status: 503 });
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("claim_push_notifications", { p_limit: 50 });
  if (error) {
    return Response.json({ error: "queue unavailable" }, { status: 500 });
  }

  let sent = 0;
  let failed = 0;

  for (const item of data ?? []) {
    try {
      await webpush.sendNotification(
        { endpoint: item.endpoint, keys: { p256dh: item.p256dh, auth: item.auth } },
        JSON.stringify({
          title: item.title,
          body: item.body,
          url: item.url,
          tag: `birre-${item.id}`,
        }),
      );
      await admin.rpc("finish_push_notification", {
        p_id: item.id,
        p_delivered: true,
        p_invalid_subscription: false,
        p_error: null,
      });
      sent += 1;
    } catch (cause) {
      const statusCode =
        typeof cause === "object" && cause !== null && "statusCode" in cause
          ? Number((cause as { statusCode: unknown }).statusCode)
          : 0;
      const message = cause instanceof Error ? cause.message : "push failed";
      await admin.rpc("finish_push_notification", {
        p_id: item.id,
        p_delivered: false,
        p_invalid_subscription: statusCode === 404 || statusCode === 410,
        p_error: message,
      });
      failed += 1;
    }
  }

  return Response.json({ sent, failed });
}
