import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database, RsvpStatus } from "@/lib/supabase/database.types";
import { createClient } from "@/lib/supabase/server";

import { eventPhase } from "./format";
import { isEventId } from "./ids";

type Client = SupabaseClient<Database>;

export type RsvpCounts = {
  going: number;
  maybe: number;
  cantGo: number;
};

export type EventListItem = {
  id: string;
  title: string;
  location: string | null;
  startsAt: string;
  endsAt: string | null;
  createdAt: string;
  organizerId: string;
  organizerName: string;
  counts: RsvpCounts;
  ownStatus: RsvpStatus | null;
};

export type EventAttendance = {
  userId: string;
  displayName: string;
  status: RsvpStatus;
  isViewer: boolean;
};

export type EventCheckin = {
  userId: string;
  displayName: string;
  checkedInAt: string;
};

export type EventDetail = EventListItem & {
  description: string | null;
  isOrganizer: boolean;
  responses: EventAttendance[];
  checkins: EventCheckin[];
};

export type EventOverview = {
  upcoming: EventListItem[];
  past: EventListItem[];
};

/**
 * A removed member keeps their events and RSVPs, but their profile is hidden
 * from other members by RLS. Fall back to a neutral label instead of failing.
 */
const UNKNOWN_MEMBER = "Membro";

function emptyCounts(): RsvpCounts {
  return { going: 0, maybe: 0, cantGo: 0 };
}

function countResponse(counts: RsvpCounts, status: RsvpStatus): void {
  if (status === "going") counts.going += 1;
  else if (status === "maybe") counts.maybe += 1;
  else counts.cantGo += 1;
}

async function loadDisplayNames(
  supabase: Client,
  userIds: string[],
): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();

  const { data, error } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", userIds);

  if (error) throw new Error(error.message);

  return new Map(data.map((profile) => [profile.id, profile.display_name]));
}

function endOf(event: { startsAt: string; endsAt: string | null }): number {
  return new Date(event.endsAt ?? event.startsAt).getTime();
}

/**
 * Upcoming and past events for the signed-in member, with RSVP totals and the
 * member's own answer. Cancelled events, and events that ended more than 30
 * days ago, are already removed by RLS.
 */
export async function getEventOverview(viewerId: string): Promise<EventOverview> {
  const supabase = await createClient();

  const { data: events, error: eventsError } = await supabase
    .from("events")
    .select("id, organizer_id, title, location, starts_at, ends_at, created_at")
    .order("starts_at", { ascending: true });

  if (eventsError) throw new Error(eventsError.message);
  if (events.length === 0) return { upcoming: [], past: [] };

  const eventIds = events.map((event) => event.id);
  const organizerIds = [...new Set(events.map((event) => event.organizer_id))];

  const [organizerNames, responsesResult] = await Promise.all([
    loadDisplayNames(supabase, organizerIds),
    supabase
      .from("event_responses")
      .select("event_id, user_id, status")
      .in("event_id", eventIds),
  ]);

  if (responsesResult.error) throw new Error(responsesResult.error.message);

  const countsByEvent = new Map<string, RsvpCounts>();
  const ownStatusByEvent = new Map<string, RsvpStatus>();

  for (const response of responsesResult.data) {
    const counts = countsByEvent.get(response.event_id) ?? emptyCounts();
    countResponse(counts, response.status);
    countsByEvent.set(response.event_id, counts);

    if (response.user_id === viewerId) {
      ownStatusByEvent.set(response.event_id, response.status);
    }
  }

  const items: EventListItem[] = events.map((event) => ({
    id: event.id,
    title: event.title,
    location: event.location,
    startsAt: event.starts_at,
    endsAt: event.ends_at,
    createdAt: event.created_at,
    organizerId: event.organizer_id,
    organizerName: organizerNames.get(event.organizer_id) ?? UNKNOWN_MEMBER,
    counts: countsByEvent.get(event.id) ?? emptyCounts(),
    ownStatus: ownStatusByEvent.get(event.id) ?? null,
  }));

  const now = new Date();

  return {
    upcoming: items.filter(
      (item) => eventPhase(item.startsAt, item.endsAt, now) !== "past",
    ),
    past: items
      .filter((item) => eventPhase(item.startsAt, item.endsAt, now) === "past")
      .sort((a, b) => endOf(b) - endOf(a)),
  };
}

/**
 * One event with its organizer and RSVP list. Returns null when the event is
 * missing, cancelled, or outside the visible window, so the page can 404
 * without revealing that the row exists.
 */
export async function getEventDetail(
  eventId: string,
  viewerId: string,
): Promise<EventDetail | null> {
  if (!isEventId(eventId)) return null;

  const supabase = await createClient();

  const { data: event, error: eventError } = await supabase
    .from("events")
    .select("id, organizer_id, title, description, location, starts_at, ends_at, created_at")
    .eq("id", eventId)
    .maybeSingle();

  if (eventError) throw new Error(eventError.message);
  if (!event) return null;

  const { data: responses, error: responsesError } = await supabase
    .from("event_responses")
    .select("user_id, status")
    .eq("event_id", event.id)
    .order("responded_at", { ascending: true });

  if (responsesError) throw new Error(responsesError.message);

  const { data: checkinRows, error: checkinsError } = await supabase
    .from("event_checkins")
    .select("user_id, checked_in_at")
    .eq("event_id", event.id)
    .order("checked_in_at", { ascending: true });

  if (checkinsError) throw new Error(checkinsError.message);

  const memberIds = [
    ...new Set([
      event.organizer_id,
      ...responses.map((response) => response.user_id),
      ...checkinRows.map((checkin) => checkin.user_id),
    ]),
  ];
  const displayNames = await loadDisplayNames(supabase, memberIds);

  const counts = emptyCounts();
  let ownStatus: RsvpStatus | null = null;

  const attendance: EventAttendance[] = responses.map((response) => {
    countResponse(counts, response.status);
    if (response.user_id === viewerId) ownStatus = response.status;

    return {
      userId: response.user_id,
      displayName: displayNames.get(response.user_id) ?? UNKNOWN_MEMBER,
      status: response.status,
      isViewer: response.user_id === viewerId,
    };
  });

  return {
    id: event.id,
    title: event.title,
    description: event.description,
    location: event.location,
    startsAt: event.starts_at,
    endsAt: event.ends_at,
    createdAt: event.created_at,
    organizerId: event.organizer_id,
    organizerName: displayNames.get(event.organizer_id) ?? UNKNOWN_MEMBER,
    counts,
    ownStatus,
    isOrganizer: event.organizer_id === viewerId,
    responses: attendance.sort((a, b) =>
      a.displayName.localeCompare(b.displayName, "it"),
    ),
    checkins: checkinRows
      .map((checkin) => ({
        userId: checkin.user_id,
        displayName: displayNames.get(checkin.user_id) ?? UNKNOWN_MEMBER,
        checkedInAt: checkin.checked_in_at,
      }))
      .sort((a, b) => a.displayName.localeCompare(b.displayName, "it")),
  };
}

export type EventCheckinCode = { code: string; shortCode: string };

/** The shared check-in code, available only to the organizer and administrators. */
export async function getEventCheckinCode(eventId: string): Promise<EventCheckinCode | null> {
  if (!isEventId(eventId)) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_event_checkin_code", {
    p_event_id: eventId,
  });

  if (error || !data) return null;
  const value = data as EventCheckinCode;
  if (!value.code || !value.shortCode) return null;
  return value;
}
