import type { PointReason, TeamName } from "@/lib/supabase/database.types";

import { GROUP_TIME_ZONE } from "@/lib/events/time";

const monthFormatter = new Intl.DateTimeFormat("it-IT", {
  timeZone: GROUP_TIME_ZONE,
  month: "long",
  year: "numeric",
});

const dayFormatter = new Intl.DateTimeFormat("it-IT", {
  timeZone: GROUP_TIME_ZONE,
  day: "numeric",
});

const shortMonthFormatter = new Intl.DateTimeFormat("it-IT", {
  timeZone: GROUP_TIME_ZONE,
  month: "short",
});

const pointsFormatter = new Intl.NumberFormat("it-IT");

const dateTimeFormatter = new Intl.DateTimeFormat("it-IT", {
  timeZone: GROUP_TIME_ZONE,
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export const TEAM_LABELS: Record<TeamName, string> = {
  birre: "Birre",
  salsicce: "Salsicce",
};

export const POINT_REASON_LABELS: Record<PointReason, string> = {
  daily_photo_correct: "Foto del giorno",
  daily_poll_vote: "Voto al sondaggio",
  daily_poll_bonus: "Bonus risposta più votata",
  daily_custom_reward: "Sfida del giorno",
  daily_meme_vote: "Meme del giorno",
  streak_bonus: "Bonus serie",
  team_week_reward: "Premio settimanale di squadra",
  bet_stake: "Puntata Bet",
  bet_refund: "Rimborso Bet",
  bet_payout: "Vincita Bet",
  wheel_prize: "Premio Ruota",
  wheel_fortune: "Ruota della Fortuna",
  wheel_reserve: "Posta Ruota trattenuta",
  wheel_refund: "Posta Ruota restituita",
  impostor_prize: "Premio Impostore",
  impostor_reserve: "Posta Impostore trattenuta",
  impostor_refund: "Posta Impostore restituita",
  secret_santa_prize: "Premio Babbo Natale segreto",
  intesa_vincente_prize: "Premio Intesa vincente",
  confessionale_prize: "Confessione indovinata",
  birropoly_conversion: "Conversione Birropoly",
  birrevision_conversion: "Conversione Birrevision",
  birre_up_zone: "Birre Up! · zona scalata",
  birre_up_record: "Birre Up! · record personale",
  birre_up_team_win: "Birre Up! A Squadre · vittoria",
  birre_up_team_loss: "Birre Up! A Squadre · sconfitta",
  birre_up_team_salsicce: "Birre Up! A Squadre · salsicce convertite",
  event_checkin: "Check-in evento",
  event_checkin_organizer: "Check-in evento (organizzatore)",
  admin_adjustment: "Modifica Birre",
  correction: "Correzione",
};

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** A season month is stored as the first day, so read it at noon to avoid UTC drift. */
function monthDate(value: string): Date {
  return new Date(`${value.slice(0, 10)}T12:00:00Z`);
}

export function formatMonthLabel(value: string): string {
  return capitalize(monthFormatter.format(monthDate(value)));
}

export function formatMonthEyebrow(value: string): string {
  return `STAGIONE · ${formatMonthLabel(value).toUpperCase()}`;
}

/** Team weeks end at the next Monday; show the inclusive Sunday for people. */
export function formatWeekRange(startsAt: string, endsAt: string): string {
  const start = new Date(startsAt);
  const end = new Date(new Date(endsAt).getTime() - 1000);
  const startDay = dayFormatter.format(start);
  const endDay = dayFormatter.format(end);
  const month = shortMonthFormatter.format(end).replace(".", "");

  return `${startDay}–${endDay} ${month}`;
}

export function formatRank(position: number): string {
  return `${position}°`;
}

/** Consecutive-day counters read naturally with a singular day at 1. */
export function formatDays(value: number): string {
  return `${value} ${value === 1 ? "giorno" : "giorni"}`;
}

export function formatPoints(value: number): string {
  return pointsFormatter.format(value);
}

export function formatSignedPoints(value: number): string {
  return value > 0 ? `+${formatPoints(value)}` : formatPoints(value);
}

/** Birre amounts use the beer-glass symbol in place of the word "Birre". */
export function formatBirre(value: number): string {
  return `${formatPoints(value)} 🍺`;
}

export function formatSignedBirre(value: number): string {
  return `${formatSignedPoints(value)} 🍺`;
}

export function formatLedgerDate(value: string): string {
  return dateTimeFormatter.format(new Date(value));
}
