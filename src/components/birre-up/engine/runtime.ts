import type { RapierRigidBody } from "@react-three/rapier";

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
}

export function createEngineRuntime(): EngineRuntime {
  return {
    body: null,
    maxAltitude: 0,
    elapsedMs: 0,
    salsicce: 0,
    falls: 0,
    grounded: false,
    wasGrounded: false,
    respawnTick: 0,
  };
}
