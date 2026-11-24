import { notFound } from "next/navigation";

import { EventDetailView } from "@/components/events/event-detail";
import { requireMember } from "@/lib/auth/identity";
import { isAdminRole } from "@/lib/auth/roles";
import { getEventCheckinCode, getEventDetail } from "@/lib/events/data";

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const identity = await requireMember();
  const { id } = await params;

  const event = await getEventDetail(id, identity.userId);
  if (!event) notFound();

  const canShowCode = event.isOrganizer || isAdminRole(identity.membership.role);
  const checkinCode = canShowCode ? await getEventCheckinCode(id) : null;

  return <EventDetailView event={event} checkinCode={checkinCode} />;
}
