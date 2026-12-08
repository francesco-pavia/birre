import "server-only";

import { GROUP_TIME_ZONE } from "@/lib/events/time";
import { createAdminClient } from "@/lib/supabase/admin";

import { formatCronacheWeek } from "./format";
import type { JournalInput } from "./types";

/** Zurich UTC offset at a given instant, e.g. 60 or 120 minutes. */
function zurichOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: GROUP_TIME_ZONE,
    timeZoneName: "longOffset",
  }).formatToParts(at);
  const value = parts.find((part) => part.type === "timeZoneName")?.value ?? "GMT+01:00";
  const match = /GMT([+-])(\d{2}):(\d{2})/.exec(value);
  if (!match) return 60;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number(match[2]) * 60 + Number(match[3]));
}

/** Midnight at the start of a Zurich calendar date, as a UTC instant. */
export function zurichDayStartIso(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  const noonUtc = Date.UTC(year, month - 1, day, 12);
  const offset = zurichOffsetMinutes(new Date(noonUtc));
  return new Date(noonUtc - offset * 60_000 - 12 * 60 * 60_000).toISOString();
}

/** Monday 00:00 Zurich of the current week, as YYYY-MM-DD. */
export function currentZurichWeekStart(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: GROUP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const day = Number(parts.find((part) => part.type === "day")?.value);
  const monday = new Date(Date.UTC(year, month - 1, day));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

/** Monday 00:00 Zurich of the week that just ended, as YYYY-MM-DD. */
export function previousZurichWeekStart(now = new Date()): string {
  const current = currentZurichWeekStart(now);
  const date = new Date(`${current}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - 7);
  return date.toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function throwOnError(error: { message: string } | null, context: string): void {
  if (error) throw new Error(`[cronache] ${context}: ${error.message}`);
}

/**
 * Reads the closed week through the service-role client. Per product decision,
 * the Cronache payload is the explicit exception that may include sensitive
 * group data: ledger notes, individual votes, authored confessions and secret
 * game roles/assignments. Emails, auth IDs and account settings are still
 * excluded.
 */
export async function loadJournalInput(weekStart: string): Promise<JournalInput> {
  const admin = createAdminClient();
  const startsAt = zurichDayStartIso(weekStart);
  const weekEnd = addDays(weekStart, 7);
  const endsAt = zurichDayStartIso(weekEnd);
  const previousWeek = addDays(weekStart, -7);
  const lastCompletedDate = addDays(weekStart, 6);
  const seasonMonth = `${weekEnd.slice(0, 7)}-01`;

  const [membershipsResult, profilesResult, monthTransactionsResult, weekTransactionsResult] =
    await Promise.all([
      admin.from("memberships").select("user_id, role, status").eq("status", "active"),
      admin.from("profiles").select("id, display_name, bio"),
      admin
        .from("point_transactions")
        .select("user_id, amount, reason")
        .eq("season_month", seasonMonth),
      admin
        .from("point_transactions")
        .select("user_id, amount, reason, note, created_by, created_at")
        .gte("created_at", startsAt)
        .lt("created_at", endsAt),
    ]);

  for (const [result, name] of [
    [membershipsResult, "memberships"],
    [profilesResult, "profiles"],
    [monthTransactionsResult, "monthly ledger"],
    [weekTransactionsResult, "weekly ledger"],
  ] as const) {
    throwOnError(result.error, name);
  }

  const memberships = membershipsResult.data ?? [];
  const profiles = profilesResult.data ?? [];
  const memberIds = memberships.map((membership) => membership.user_id);
  const names = new Map(profiles.map((profile) => [profile.id, profile.display_name]));
  const bios = new Map(profiles.map((profile) => [profile.id, profile.bio]));
  const roles = new Map(memberships.map((membership) => [membership.user_id, membership.role]));
  const nameOf = (userId: string | null): string =>
    userId ? names.get(userId) ?? "Membro" : "Sconosciuto";

  const [activitiesResult, gamesResult, eventsResult, confessionsResult, teamWeekResult, previousResult] =
    await Promise.all([
      admin
        .from("daily_activities")
        .select(
          "id, activity_date, kind, title, options, status, eligible_member_count, opens_at",
        )
        .gte("opens_at", startsAt)
        .lt("opens_at", endsAt),
      admin.from("special_games").select("*").gte("created_at", startsAt).lt("created_at", endsAt),
      admin
        .from("events")
        .select("id, title, description, location, starts_at, ends_at, organizer_id, created_at")
        .gte("created_at", startsAt)
        .lt("created_at", endsAt),
      admin
        .from("confession_games")
        .select("id, author_id, text, status, created_at")
        .gte("created_at", startsAt)
        .lt("created_at", endsAt),
      admin
        .from("team_weeks")
        .select("id, status, starts_at, ends_at")
        .eq("starts_at", startsAt)
        .maybeSingle(),
      admin
        .from("cronache")
        .select("week_start, content")
        .eq("week_start", previousWeek)
        .eq("status", "published")
        .maybeSingle(),
    ]);

  for (const [result, context] of [
    [activitiesResult, "daily activities"],
    [gamesResult, "games"],
    [eventsResult, "events"],
    [confessionsResult, "confessions"],
    [teamWeekResult, "team week"],
    [previousResult, "previous journal"],
  ] as const) {
    throwOnError(result.error, context);
  }

  const activities = activitiesResult.data ?? [];
  const games = gamesResult.data ?? [];
  const events = eventsResult.data ?? [];
  const confessions = confessionsResult.data ?? [];
  const activityIds = activities.map((activity) => activity.id);
  const gameIds = games.map((game) => game.id);
  const eventIds = events.map((event) => event.id);
  const confessionIds = confessions.map((confession) => confession.id);
  const teamWeek = teamWeekResult.data;

  const [participationsResult, gameParticipantsResult, gameBetsResult, gameVotesResult, gameLedgerResult, santaAssignmentsResult, santaGuessesResult, intesaRoundsResult, eventResponsesResult, confessionGuessesResult, teamAssignmentsResult, teamScoresResult, streakActivitiesResult] =
    await Promise.all([
      activityIds.length
        ? admin.from("daily_participations").select("activity_id, user_id, option_index").in("activity_id", activityIds)
        : Promise.resolve({ data: [], error: null }),
      gameIds.length
        ? admin.from("game_participants").select("game_id, user_id").in("game_id", gameIds)
        : Promise.resolve({ data: [], error: null }),
      gameIds.length
        ? admin.from("game_bets").select("game_id, user_id, option_index, stake").in("game_id", gameIds)
        : Promise.resolve({ data: [], error: null }),
      gameIds.length
        ? admin.from("game_votes").select("game_id, voter_id, target_id").in("game_id", gameIds)
        : Promise.resolve({ data: [], error: null }),
      gameIds.length
        ? admin.from("game_ledger_events").select("game_id, user_id, kind").in("game_id", gameIds)
        : Promise.resolve({ data: [], error: null }),
      gameIds.length
        ? admin.from("game_santa_assignments").select("game_id, giver_id, recipient_id").in("game_id", gameIds)
        : Promise.resolve({ data: [], error: null }),
      gameIds.length
        ? admin.from("game_santa_guesses").select("game_id, guesser_id, target_id").in("game_id", gameIds)
        : Promise.resolve({ data: [], error: null }),
      gameIds.length
        ? admin
            .from("game_intesa_rounds")
            .select("game_id, guesser_id, word, outcome, points")
            .in("game_id", gameIds)
        : Promise.resolve({ data: [], error: null }),
      eventIds.length
        ? admin.from("event_responses").select("event_id, user_id, status").in("event_id", eventIds)
        : Promise.resolve({ data: [], error: null }),
      confessionIds.length
        ? admin
            .from("confession_guesses")
            .select("game_id, guesser_id, target_id, is_correct")
            .in("game_id", confessionIds)
        : Promise.resolve({ data: [], error: null }),
      teamWeek
        ? admin.from("team_assignments").select("user_id, team").eq("team_week_id", teamWeek.id)
        : Promise.resolve({ data: [], error: null }),
      teamWeek
        ? admin.from("team_score_transactions").select("team, points, reason, note").eq("team_week_id", teamWeek.id)
        : Promise.resolve({ data: [], error: null }),
      admin
        .from("daily_activities")
        .select("id, activity_date")
        .lte("activity_date", lastCompletedDate),
    ]);

  const queryPairs = [
    [participationsResult, "participations"],
    [gameParticipantsResult, "game participants"],
    [gameBetsResult, "game bets"],
    [gameVotesResult, "game votes"],
    [gameLedgerResult, "game ledger events"],
    [santaAssignmentsResult, "Santa assignments"],
    [santaGuessesResult, "Santa guesses"],
    [intesaRoundsResult, "Intesa rounds"],
    [eventResponsesResult, "event responses"],
    [confessionGuessesResult, "confession guesses"],
    [teamAssignmentsResult, "team assignments"],
    [teamScoresResult, "team scores"],
    [streakActivitiesResult, "streak activities"],
  ] as const;
  for (const [result, context] of queryPairs) throwOnError(result.error, context);

  const participations = participationsResult.data ?? [];
  const participationsByActivity = new Map<string, typeof participations>();
  for (const participation of participations) {
    const list = participationsByActivity.get(participation.activity_id) ?? [];
    list.push(participation);
    participationsByActivity.set(participation.activity_id, list);
  }

  // Per-member monthly Birre and dense position.
  const monthlyByUser = new Map<string, number>();
  for (const transaction of monthTransactionsResult.data ?? []) {
    monthlyByUser.set(
      transaction.user_id,
      (monthlyByUser.get(transaction.user_id) ?? 0) + transaction.amount,
    );
  }
  const ranked = memberIds
    .map((userId) => ({ userId, amount: monthlyByUser.get(userId) ?? 0 }))
    .sort((a, b) => b.amount - a.amount);
  const positions = new Map<string, number>();
  let previousAmount: number | null = null;
  ranked.forEach((row, index) => {
    if (row.amount !== previousAmount) {
      positions.set(row.userId, index + 1);
      previousAmount = row.amount;
    } else {
      positions.set(row.userId, positions.get(ranked[index - 1].userId) ?? index + 1);
    }
  });

  // Streaks from all drawn activities up to the last completed day.
  const streakActivities = streakActivitiesResult.data ?? [];
  const streakActivityIds = streakActivities.map((activity) => activity.id);
  const streakParticipations = streakActivityIds.length
    ? (
        await admin
          .from("daily_participations")
          .select("activity_id, user_id")
          .in("activity_id", streakActivityIds)
      ).data ?? []
    : [];
  const activityDateById = new Map(streakActivities.map((activity) => [activity.id, activity.activity_date]));
  const participantsByDate = new Map<string, Set<string>>();
  for (const participation of streakParticipations) {
    const date = activityDateById.get(participation.activity_id);
    if (!date) continue;
    const set = participantsByDate.get(date) ?? new Set<string>();
    set.add(participation.user_id);
    participantsByDate.set(date, set);
  }
  const currentStreaks = new Map<string, number>(memberIds.map((id) => [id, 0]));
  const bestStreaks = new Map<string, number>(memberIds.map((id) => [id, 0]));
  const allActivityDates = new Set(streakActivities.map((activity) => activity.activity_date));
  for (const activityDate of allActivityDates) {
    if (!participantsByDate.has(activityDate)) participantsByDate.set(activityDate, new Set());
  }
  for (const date of [...allActivityDates].sort()) {
    for (const userId of memberIds) {
      if (participantsByDate.get(date)?.has(userId)) {
        const next = (currentStreaks.get(userId) ?? 0) + 1;
        currentStreaks.set(userId, next);
        bestStreaks.set(userId, Math.max(bestStreaks.get(userId) ?? 0, next));
      } else {
        currentStreaks.set(userId, 0);
      }
    }
  }

  const teamByUser = new Map(
    (teamAssignmentsResult.data ?? []).map((assignment) => [assignment.user_id, assignment.team]),
  );

  const members = memberIds.map((userId) => ({
    displayName: nameOf(userId),
    bio: bios.get(userId) ?? null,
    role: roles.get(userId) ?? "member",
    team: teamByUser.get(userId) ?? null,
    monthlyBirre: monthlyByUser.get(userId) ?? 0,
    monthlyPosition: positions.get(userId) ?? 0,
    currentStreak: currentStreaks.get(userId) ?? 0,
    bestStreak: bestStreaks.get(userId) ?? 0,
  }));

  const reasonTotals = new Map<string, { amount: number; count: number }>();
  for (const transaction of weekTransactionsResult.data ?? []) {
    const reason = reasonTotals.get(transaction.reason) ?? { amount: 0, count: 0 };
    reason.amount += transaction.amount;
    reason.count += 1;
    reasonTotals.set(transaction.reason, reason);
  }

  const dailyActivities = activities
    .slice(0, 50)
    .map((activity) => ({
      activityDate: activity.activity_date,
      kind: activity.kind,
      title: activity.title,
      status: activity.status,
      eligibleMemberCount: activity.eligible_member_count,
      options: activity.options,
      participations: (participationsByActivity.get(activity.id) ?? []).slice(0, 50).map((participation) => ({
        displayName: nameOf(participation.user_id),
        option:
          participation.option_index === null
            ? null
            : activity.options?.[participation.option_index] ?? String(participation.option_index),
      })),
    }));

  const teamScores = new Map<string, number>();
  for (const transaction of teamScoresResult.data ?? []) {
    teamScores.set(transaction.team, (teamScores.get(transaction.team) ?? 0) + transaction.points);
  }
  const birreScore = teamScores.get("birre") ?? 0;
  const salsicceScore = teamScores.get("salsicce") ?? 0;
  const teamWeekData = teamWeek
    ? {
        status: teamWeek.status,
        birreScore,
        salsicceScore,
        winner:
          birreScore > salsicceScore
            ? "Birre"
            : salsicceScore > birreScore
              ? "Salsicce"
              : "Pareggio",
        assignments: (teamAssignmentsResult.data ?? [])
          .slice(0, 50)
          .map((assignment) => ({ displayName: nameOf(assignment.user_id), team: assignment.team })),
      }
    : null;

  const gameParticipants = gameParticipantsResult.data ?? [];
  const gameBets = gameBetsResult.data ?? [];
  const gameVotes = gameVotesResult.data ?? [];
  const gameLedger = gameLedgerResult.data ?? [];
  const santaAssignments = santaAssignmentsResult.data ?? [];
  const santaGuesses = santaGuessesResult.data ?? [];
  const intesaRounds = intesaRoundsResult.data ?? [];
  const gameDetails = games.slice(0, 50).map((game) => ({
    kind: game.kind,
    title: game.title,
    status: game.status,
    creator: nameOf(game.creator_id),
    prize: game.prize,
    options: game.options,
    winningOption:
      game.winning_option === null ? null : game.options?.[game.winning_option] ?? String(game.winning_option),
    refunded: game.refunded,
    impostor: game.impostor_id ? nameOf(game.impostor_id) : null,
    participants: gameParticipants
      .filter((participant) => participant.game_id === game.id)
      .slice(0, 50)
      .map((participant) => nameOf(participant.user_id)),
    bets: gameBets
      .filter((bet) => bet.game_id === game.id)
      .slice(0, 50)
      .map((bet) => ({
        displayName: nameOf(bet.user_id),
        option: game.options?.[bet.option_index] ?? String(bet.option_index),
        stake: bet.stake,
      })),
    votes: gameVotes
      .filter((vote) => vote.game_id === game.id)
      .slice(0, 50)
      .map((vote) => ({ voter: nameOf(vote.voter_id), target: nameOf(vote.target_id) })),
    santaAssignments: santaAssignments
      .filter((assignment) => assignment.game_id === game.id)
      .slice(0, 50)
      .map((assignment) => ({
        giver: nameOf(assignment.giver_id),
        recipient: nameOf(assignment.recipient_id),
      })),
    santaGuesses: santaGuesses
      .filter((guess) => guess.game_id === game.id)
      .slice(0, 50)
      .map((guess) => ({ guesser: nameOf(guess.guesser_id), target: nameOf(guess.target_id) })),
    intesaRounds: intesaRounds
      .filter((round) => round.game_id === game.id)
      .slice(0, 50)
      .map((round) => ({
        guesser: nameOf(round.guesser_id),
        word: round.word,
        outcome: round.outcome,
        points: round.points,
      })),
    ledgerEvents: gameLedger
      .filter((event) => event.game_id === game.id)
      .slice(0, 50)
      .map((event) => ({ displayName: nameOf(event.user_id), kind: event.kind })),
  }));

  const eventResponses = eventResponsesResult.data ?? [];
  const eventDetails = events.slice(0, 50).map((event) => ({
    title: event.title,
    description: event.description,
    location: event.location,
    startsAt: event.starts_at,
    endsAt: event.ends_at,
    organizer: nameOf(event.organizer_id),
    responses: eventResponses
      .filter((response) => response.event_id === event.id)
      .slice(0, 50)
      .map((response) => ({ displayName: nameOf(response.user_id), status: response.status })),
  }));

  const confessionGuesses = confessionGuessesResult.data ?? [];
  const confessionDetails = confessions.slice(0, 50).map((confession) => ({
    text: confession.text,
    author: nameOf(confession.author_id),
    status: confession.status,
    guesses: confessionGuesses
      .filter((guess) => guess.game_id === confession.id)
      .slice(0, 50)
      .map((guess) => ({
        guesser: nameOf(guess.guesser_id),
        target: nameOf(guess.target_id),
        isCorrect: guess.is_correct,
      })),
  }));

  return {
    weekStart,
    weekEnd,
    weekEndInclusive: addDays(weekStart, 6),
    weekLabel: formatCronacheWeek(weekStart),
    previousJournal: previousResult.data
      ? { weekStart: previousResult.data.week_start, content: previousResult.data.content }
      : null,
    members,
    birreByReason: [...reasonTotals.entries()]
      .map(([reason, value]) => ({ reason, amount: value.amount, count: value.count }))
      .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount))
      .slice(0, 20),
    topEarners: ranked
      .slice(0, 10)
      .map((row) => ({ displayName: nameOf(row.userId), amount: row.amount })),
    ledgerNotes: (weekTransactionsResult.data ?? [])
      .slice(0, 200)
      .map((transaction) => ({
        displayName: nameOf(transaction.user_id),
        amount: transaction.amount,
        reason: transaction.reason,
        note: transaction.note,
        createdBy: transaction.created_by ? nameOf(transaction.created_by) : null,
        createdAt: transaction.created_at,
      })),
    dailyActivities,
    teamWeek: teamWeekData,
    games: gameDetails,
    events: eventDetails,
    confessions: confessionDetails,
  };
}
