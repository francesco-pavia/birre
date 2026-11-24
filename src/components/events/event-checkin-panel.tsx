import Link from "next/link";
import QRCode from "qrcode";

import { SectionHeading } from "@/components/ui";
import { getRequestOrigin } from "@/lib/auth/origin";
import type { EventCheckin, EventCheckinCode } from "@/lib/events/data";

export async function EventCheckinPanel({
  eventId,
  codes,
  checkins,
}: {
  eventId: string;
  codes: EventCheckinCode;
  checkins: EventCheckin[];
}) {
  const origin = await getRequestOrigin();
  const checkinUrl = `${origin}/events/${eventId}/check-in?code=${encodeURIComponent(codes.code)}`;
  const qr = await QRCode.toDataURL(checkinUrl, {
    width: 240,
    margin: 1,
    color: { dark: "#33261cff", light: "#fff7e8ff" },
  });

  return (
    <section className="panel event-checkin-panel">
      <SectionHeading eyebrow="CHECK-IN" title="Segna le presenze" />
      <p className="muted">
        Mostra questo QR: chi lo scansiona fa il check-in e riceve 25 🍺, mentre tu
        ricevi 10 🍺 per ogni presente. Funziona solo mentre l’evento è in corso.
      </p>
      <div className="checkin-qr">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qr} alt="QR code per il check-in" width={220} height={220} />
        <p>
          Codice manuale <strong>{codes.shortCode}</strong>
        </p>
      </div>
      <Link className="text-link" href={checkinUrl}>
        Apri la pagina del check-in ↗
      </Link>
      <p className="muted">
        {checkins.length === 0
          ? "Nessun check-in per ora."
          : `Presenti (${checkins.length}): ${checkins.map((c) => c.displayName).join(" · ")}`}
      </p>
    </section>
  );
}
