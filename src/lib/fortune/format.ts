import type { FortuneOutcome } from "@/lib/supabase/database.types";

export type FortuneTone = "gold" | "positive" | "negative" | "special";

export type FortuneSegment = {
  outcome: FortuneOutcome;
  label: string;
  tone: FortuneTone;
};

/** Gains alternate with losses/special slices, matching the database order. */
export const FORTUNE_SEGMENTS: FortuneSegment[] = [
  { outcome: "double", label: "x2", tone: "gold" },
  { outcome: "minus10", label: "−10 🍺", tone: "negative" },
  { outcome: "plus50", label: "+50 🍺", tone: "positive" },
  { outcome: "minus25", label: "−25 🍺", tone: "negative" },
  { outcome: "jackpot", label: "Jackpot", tone: "gold" },
  { outcome: "minus50", label: "−50 🍺", tone: "negative" },
  { outcome: "plus25", label: "+25 🍺", tone: "positive" },
  { outcome: "half", label: "x0.5", tone: "special" },
  { outcome: "plus10", label: "+10 🍺", tone: "positive" },
  { outcome: "bankrupt", label: "Bancarotta", tone: "special" },
];

const MESSAGES: Record<FortuneOutcome, (delta: number) => string> = {
  double: (delta) =>
    delta > 0
      ? `INCREDIBILE! Il tuo saldo è raddoppiato: +${delta} 🍺!`
      : delta === 0
        ? "Il raddoppio ti lascia dove eri. La Fortuna è strana, a volte."
        : `Il raddoppio ha raddoppiato i tuoi debiti: ${delta} 🍺. La Fortuna è strana, a volte.`,
  jackpot: () => "JACKPOT! Hai vinto 200 birre!",
  plus50: () => "Che fortuna! Hai preso 50 birre.",
  plus25: () => "Bella giocata! Hai preso 25 birre.",
  plus10: () => "Piccolo ma buono: 10 birre in più.",
  minus10: () => "Ops! Hai perso 10 birre.",
  minus25: () => "Ahia! Hai perso 25 birre.",
  minus50: () => "Mh, non era la tua serata: −50 birre.",
  half: (delta) =>
    delta < 0
      ? `Ops! Hai perso metà delle tue birre (−${Math.abs(delta)}).`
      : "La metà delle tue birre è tornata indietro. Ringrazia la Fortuna.",
  bankrupt: (delta) =>
    delta < 0
      ? "BANCAROTTA! Hai perso tutte le tue birre!"
      : "BANCAROTTA!... ma eri già in negativo: ecco un po' di birre in più.",
};

export function fortuneMessage(outcome: FortuneOutcome, delta: number): string {
  return MESSAGES[outcome](delta);
}

export function formatCooldown(milliseconds: number): string {
  const total = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, "0")).join(":");
}

/** Wheel colours reuse the existing Bavarian palette; each tone has a visible label. */
export const SEGMENT_COLORS: Record<FortuneTone, string> = {
  gold: "#b97a12",
  positive: "#3f6b46",
  negative: "#a83e2c",
  special: "#6b5b95",
};
