// Birre Up! tuning constants. Kept separate from React so the engine, the HUD
// and (later) the trusted server-side reward code can share the same numbers.

export const BIRRE_UP_WORLD = {
  gravity: -24,
  spawn: [0, 2.4, 0] as [number, number, number],
  baseTopY: 1,
  playerRadius: 0.38,
  playerHalfHeight: 0.45,
  moveSpeed: 7.4,
  sprintMultiplier: 1.5,
  jumpVelocity: 12,
  groundAcceleration: 15,
  airAcceleration: 6,
  airControl: 0.45,
  respawnFallDistance: 13,
  zoneTopAltitude: 60,
  // Highest altitude that counts for a run: a little above the last platform.
  maxRunAltitude: 365,
} as const;

export const BIRRE_UP_LEVEL = {
  platformCount: 30,
  stepHeight: 2.4,
  seed: 0x62757272,
} as const;

export const BIRRE_UP_CAMERA = {
  distance: 8.5,
  minDistance: 4.5,
  maxDistance: 15,
  pitch: 0.42,
  minPitch: -0.35,
  maxPitch: 0.95,
  follow: 7,
  height: 1.25,
} as const;

// Approved reward caps. Phase 4/5 will enforce these in trusted RPCs; the
// client only displays them and never submits an amount.
export const BIRRE_UP_REWARDS = {
  soloZoneBirre: 5,
  soloRecordBirre: 10,
  soloMaxBirrePerDay: 25,
  soloRewardedRunsPerDay: 1,
  racePlacementBirre: [15, 10, 5, 2],
  raceMaxBirrePerDay: 30,
  raceRewardedRunsPerDay: 2,
  salsiccePerBirra: 10,
  minRunSeconds: 60,
} as const;

export const BIRRE_UP_ZONE = {
  id: "glattbronx",
  name: "GLATTBRONX",
  subtitle: "I tetti del Bronx di Glatt",
} as const;

export const BIRRE_UP_HB_ZONE = {
  id: "zurich_hb",
  name: "ZÜRICH HB",
  subtitle: "Binari, orologio e scale mobili",
  startAltitude: 72,
  platformCount: 30,
  stepHeight: 2.4,
} as const;

export const BIRRE_UP_LETTEN_ZONE = {
  id: "letten",
  name: "LETTEN",
  subtitle: "Il bagno nella Limmat",
  startAltitude: 144,
  platformCount: 30,
  stepHeight: 2.4,
} as const;

export const BIRRE_UP_OKTOBERFEST_ZONE = {
  id: "oktoberfest",
  name: "OKTOBERFEST",
  subtitle: "Boccali, barili e salsicce",
  startAltitude: 216,
  platformCount: 30,
  stepHeight: 2.4,
} as const;

export const BIRRE_UP_PARADISO_ZONE = {
  id: "paradiso",
  name: "PARADISO",
  subtitle: "Isole fluttuanti e piattaforme d’oro",
  startAltitude: 288,
  platformCount: 30,
  stepHeight: 2.4,
} as const;

export const BIRRE_UP_ZONES = [
  {
    id: BIRRE_UP_ZONE.id,
    name: BIRRE_UP_ZONE.name,
    startAltitude: 0,
    endAltitude: BIRRE_UP_HB_ZONE.startAltitude,
  },
  {
    id: BIRRE_UP_HB_ZONE.id,
    name: BIRRE_UP_HB_ZONE.name,
    startAltitude: BIRRE_UP_HB_ZONE.startAltitude,
    endAltitude:
      BIRRE_UP_HB_ZONE.startAltitude +
      BIRRE_UP_HB_ZONE.platformCount * BIRRE_UP_HB_ZONE.stepHeight,
  },
  {
    id: BIRRE_UP_LETTEN_ZONE.id,
    name: BIRRE_UP_LETTEN_ZONE.name,
    startAltitude: BIRRE_UP_LETTEN_ZONE.startAltitude,
    endAltitude:
      BIRRE_UP_LETTEN_ZONE.startAltitude +
      BIRRE_UP_LETTEN_ZONE.platformCount * BIRRE_UP_LETTEN_ZONE.stepHeight,
  },
  {
    id: BIRRE_UP_OKTOBERFEST_ZONE.id,
    name: BIRRE_UP_OKTOBERFEST_ZONE.name,
    startAltitude: BIRRE_UP_OKTOBERFEST_ZONE.startAltitude,
    endAltitude:
      BIRRE_UP_OKTOBERFEST_ZONE.startAltitude +
      BIRRE_UP_OKTOBERFEST_ZONE.platformCount * BIRRE_UP_OKTOBERFEST_ZONE.stepHeight,
  },
  {
    id: BIRRE_UP_PARADISO_ZONE.id,
    name: BIRRE_UP_PARADISO_ZONE.name,
    startAltitude: BIRRE_UP_PARADISO_ZONE.startAltitude,
    endAltitude:
      BIRRE_UP_PARADISO_ZONE.startAltitude +
      BIRRE_UP_PARADISO_ZONE.platformCount * BIRRE_UP_PARADISO_ZONE.stepHeight,
  },
] as const;
