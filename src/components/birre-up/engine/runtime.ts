import type { RapierRigidBody } from "@react-three/rapier";

export interface HazardState {
  position: { x: number; y: number; z: number };
  size: [number, number, number];
}

/** Mutable, frame-rate data shared by the engine modules. Never put this in React state. */
export interface EngineRuntime {
  body: RapierRigidBody | null;
  maxAltitude: number;
  elapsedMs: number;
  salsicce: number;
  falls: number;
  grounded: boolean;
  wasGrounded: boolean;
  respawnTick: number;
  checkpoint: [number, number, number];
  checkpointIndex: number;
  hazards: HazardState[];
  zoneId: string;
  zoneName: string;
  portal: { x: number; y: number; z: number } | null;
  portalDoor: { x: number; y: number; z: number } | null;
  portalReached: boolean;
}

export function createEngineRuntime(
  hazards: HazardState[] = [],
  checkpoint: [number, number, number] = [0, 2.4, 0],
  zoneId = "glattbronx",
  zoneName = "GLATTBRONX",
): EngineRuntime {
  return {
    body: null,
    maxAltitude: 0,
    elapsedMs: 0,
    salsicce: 0,
    falls: 0,
    grounded: false,
    wasGrounded: false,
    respawnTick: 0,
    checkpoint,
    checkpointIndex: 0,
    hazards,
    zoneId,
    zoneName,
    portal: null,
    portalDoor: null,
    portalReached: false,
  };
}
