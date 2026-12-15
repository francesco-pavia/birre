import { BIRRE_UP_CAMERA } from "./config";

export type BirreUpPlatformKind = "static" | "moving" | "bouncy";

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
}

export interface BirreUpLevel {
  platforms: BirreUpPlatform[];
  collectibles: BirreUpCollectible[];
  decor: BirreUpDecor[];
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
  zoneComplete: boolean;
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
