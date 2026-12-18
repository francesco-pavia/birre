import { BIRRE_UP_CAMERA } from "./config";

export type BirreUpPlatformKind =
  | "static"
  | "moving"
  | "bouncy"
  | "rotating"
  | "collapsing"
  | "slippery";

export interface BirreUpMotion {
  axis: "x" | "y" | "z";
  amplitude: number;
  speed: number;
  phase: number;
}

export interface BirreUpPlatform {
  id: string;
  kind: BirreUpPlatformKind;
  position: [number, number, number];
  size: [number, number, number];
  color: string;
  motion?: BirreUpMotion;
}

export interface BirreUpCollectible {
  id: string;
  position: [number, number, number];
  phase: number;
}

export interface BirreUpDecor {
  id: string;
  position: [number, number, number];
  size: [number, number, number];
  color: string;
  solid?: boolean;
  shape?:
    | "box"
    | "building"
    | "shack"
    | "ruin"
    | "fence"
    | "barrel"
    | "hay"
    | "tank"
    | "wall"
    | "clock"
    | "board"
    | "track"
    | "sign"
    | "buoy"
    | "rock"
    | "reed"
    | "diving"
    | "mug"
    | "sausage"
    | "tent"
    | "foam"
    | "island"
    | "cloud"
    | "temple";
}

export interface BirreUpHazard {
  id: string;
  position: [number, number, number];
  size: [number, number, number];
  color: string;
  motion: BirreUpMotion;
  shape?: "train" | "buoy" | "keg" | "cloud";
}

export interface BirreUpCheckpoint {
  id: string;
  position: [number, number, number];
  altitude: number;
}

export interface BirreUpZone {
  id: string;
  name: string;
  startAltitude: number;
  endAltitude: number;
}

export interface BirreUpLevel {
  platforms: BirreUpPlatform[];
  collectibles: BirreUpCollectible[];
  decor: BirreUpDecor[];
  hazards: BirreUpHazard[];
  checkpoints: BirreUpCheckpoint[];
  zones: BirreUpZone[];
  topAltitude: number;
}

export interface BirreUpInput {
  moveX: number;
  moveY: number;
  jumpQueued: boolean;
  sprint: boolean;
  orbitYaw: number;
  orbitPitch: number;
  zoomDelta: number;
}

export function createBirreUpInput(): BirreUpInput {
  return {
    moveX: 0,
    moveY: 0,
    jumpQueued: false,
    sprint: false,
    orbitYaw: Math.PI,
    orbitPitch: BIRRE_UP_CAMERA.pitch,
    zoomDelta: 0,
  };
}

export interface BirreUpSnapshot {
  altitude: number;
  maxAltitude: number;
  elapsedMs: number;
  salsicce: number;
  falls: number;
  zoneName: string;
  zoneProgress: number;
  zoneComplete: boolean;
  portalReached: boolean;
}

export interface BirreUpRecord {
  bestAltitude: number;
  bestTimeMs: number | null;
  totalSalsicce: number;
  runs: number;
}

export interface BirreUpRuntime {
  body: { translation(): { x: number; y: number; z: number } } | null;
  maxAltitude: number;
  elapsedMs: number;
  salsicce: number;
  falls: number;
  grounded: boolean;
}
