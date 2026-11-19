import { notFound } from "next/navigation";

import { EventDetailView } from "@/components/events/event-detail";
import { requireMember } from "@/lib/auth/identity";
import { getEventDetail } from "@/lib/events/data";

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const identity = await requireMember();
  const { id } = await params;

  const event = await getEventDetail(id, identity.userId);
  if (!event) notFound();

  return <EventDetailView event={event} />;
}
