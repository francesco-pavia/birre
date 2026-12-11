import type {
  BirropolyMode,
  BirropolyPhase,
  BirropolySpace,
  BirropolyState,
  TeamName,
} from "./types";

export const TAGLINE = "Compra. Costruisci. Riscuoti. Sopravvivi.";

const salsicceFormatter = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0 });
const birreFormatter = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 0 });

export function formatSalsicce(value: number): string {
  return `${salsicceFormatter.format(Math.round(value))} 🌭`;
}

export function formatBirre(value: number): string {
  return `${birreFormatter.format(Math.round(value))} 🍺`;
}

export function phaseLabel(phase: BirropolyPhase): string {
  const labels: Record<BirropolyPhase, string> = {
    lobby: "In attesa",
    active: "In corso",
    awaiting_purchase: "Acquisto",
    auction: "Asta",
    awaiting_team_vote: "Voto di squadra",
    resolving_card: "Carta",
    paused: "In pausa",
    finished: "Conclusa",
    cancelled: "Annullata",
  };
  return labels[phase];
}

export function modeLabel(mode: BirropolyMode): string {
  return mode === "teams" ? "Modalità squadre" : "Modalità individuale";
}

export function teamLabel(team: TeamName | null): string {
  if (team === "birre") return "Birre";
  if (team === "salsicce") return "Salsicce";
  return "—";
}

export function spaceAt(state: BirropolyState | null, index: number | null): BirropolySpace | null {
  if (!state || index === null) return null;
  return state.spaces.find((space) => space.spaceIndex === index) ?? null;
}

export function groupColor(state: BirropolyState | null, space: BirropolySpace | null): string {
  if (!state || !space?.groupId) return "#c9b391";
  return state.groups.find((group) => group.id === space.groupId)?.color ?? "#c9b391";
}

export function groupLabel(state: BirropolyState | null, space: BirropolySpace | null): string {
  if (!state || !space?.groupId) return "";
  return state.groups.find((group) => group.id === space.groupId)?.labelIt ?? "";
}

export function ownerLabel(state: BirropolyState, index: number): string {
  const property = state.properties.find((item) => item.spaceIndex === index);
  if (!property || (!property.ownerUserId && !property.ownerTeam)) return "Banca";
  if (property.ownerTeam) return `Squadra ${teamLabel(property.ownerTeam)}`;
  return state.players.find((player) => player.userId === property.ownerUserId)?.displayName ?? "Giocatore";
}

export function myBalance(state: BirropolyState): number {
  if (state.mode === "teams" && state.viewer?.team) {
    return state.teams.find((team) => team.team === state.viewer?.team)?.balance ?? 0;
  }
  return state.viewer?.balance ?? 0;
}

export function balanceOf(state: BirropolyState, playerId: string): number {
  if (state.mode === "teams") {
    const player = state.players.find((item) => item.userId === playerId);
    return player?.team
      ? (state.teams.find((team) => team.team === player.team)?.balance ?? 0)
      : 0;
  }
  return state.players.find((item) => item.userId === playerId)?.balance ?? 0;
}

export function newKey(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `key-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function rentRows(space: BirropolySpace): { label: string; value: number }[] {
  const [base, group, one, two, three, four, hotel] = space.rents;
  return [
    { label: "Affitto base", value: base },
    { label: "Gruppo completo", value: group },
    { label: "1 Tavolo", value: one },
    { label: "2 Tavoli", value: two },
    { label: "3 Tavoli", value: three },
    { label: "4 Tavoli", value: four },
    { label: "Birrificio", value: hotel },
  ].filter((row) => Number.isFinite(row.value));
}

export function boardCoordinates(index: number): { row: number; col: number } {
  // 0 is the bottom-right corner; the path runs counter-clockwise around the
  // outer ring, so 10 is bottom-left and 20 is top-left.
  if (index <= 10) return { row: 10, col: 10 - index };
  if (index <= 20) return { row: 20 - index, col: 0 };
  if (index <= 30) return { row: 0, col: index - 20 };
  return { row: index - 30, col: 10 };
}

export function boardSize(): number {
  return 11;
}

/** CSS colour for the owner of a property, or null when it is unowned. */
export function ownerColor(state: BirropolyState | null, index: number): string | null {
  if (!state) return null;
  const property = state.properties.find((item) => item.spaceIndex === index);
  if (!property || (!property.ownerUserId && !property.ownerTeam)) return null;
  if (property.ownerTeam === "birre") return "var(--gold)";
  if (property.ownerTeam === "salsicce") return "var(--coral)";
  const player = state.players.find((item) => item.userId === property.ownerUserId);
  if (!player) return "var(--muted)";
  return `var(--member-${(player.turnOrder % 12) + 1})`;
}

function initialOf(name: string): string {
  return Array.from(name.trim())[0]?.toUpperCase() ?? "?";
}

/** Short owner marker for the tile corner. */
export function ownerInitial(state: BirropolyState | null, index: number): string | null {
  if (!state) return null;
  const property = state.properties.find((item) => item.spaceIndex === index);
  if (!property || (!property.ownerUserId && !property.ownerTeam)) return null;
  if (property.ownerTeam) return property.ownerTeam === "birre" ? "B" : "S";
  const player = state.players.find((item) => item.userId === property.ownerUserId);
  return player ? initialOf(player.displayName) : "?";
}

/**
 * Final cube rotation that brings a die value to the face visible to the
 * viewer (the front face, since the CSS camera looks straight at the board).
 * Faces: 1 front, 2 top, 3 right, 4 left, 5 bottom, 6 back.
 */
export function diceRotation(value: number): { x: number; y: number } {
  const rotations: Record<number, { x: number; y: number }> = {
    1: { x: 0, y: 0 },
    2: { x: -90, y: 0 },
    3: { x: 0, y: -90 },
    4: { x: 0, y: 90 },
    5: { x: 90, y: 0 },
    6: { x: 0, y: 180 },
  };
  return rotations[value] ?? { x: 0, y: 0 };
}
