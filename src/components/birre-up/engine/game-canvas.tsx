"use client";

import type { RefObject } from "react";
import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";

import { BIRRE_UP_WORLD } from "@/lib/birre-up/config";
import { createBirreUpLevel } from "@/lib/birre-up/level";
import type { BirreUpInput, BirreUpSnapshot, BirreUpZone } from "@/lib/birre-up/types";
import { CameraRig } from "./camera-rig";
import { Collectibles } from "./collectibles";
import { LevelMesh } from "./level-mesh";
import { Player } from "./player";
import { createEngineRuntime } from "./runtime";

type Runtime = ReturnType<typeof createEngineRuntime>;

function SnapshotLoop({
  runtime,
  zones,
  onSnapshot,
}: {
  runtime: Runtime;
  zones: BirreUpZone[];
  onSnapshot: (snapshot: BirreUpSnapshot) => void;
}) {
  const accumulator = useRef(0);
  const runtimeRef = useRef(runtime);

  useFrame((_, delta) => {
    runtimeRef.current.elapsedMs += delta * 1000;
    accumulator.current += delta;
    if (accumulator.current < 0.12) return;
    accumulator.current = 0;
    const state = runtimeRef.current;
    const y = state.body?.translation().y;
    const zone =
      [...zones].reverse().find((item) => state.maxAltitude >= item.startAltitude) ?? zones[0];
    const rawProgress = zone
      ? Math.round(
          ((state.maxAltitude - zone.startAltitude) /
            (zone.endAltitude - zone.startAltitude)) *
            100,
        )
      : 0;
    const zoneProgress = zone ? Math.min(100, Math.max(1, rawProgress)) : 0;
    state.zoneId = zone?.id ?? "glattbronx";
    state.zoneName = zone?.name ?? "GLATTBRONX";
    onSnapshot({
      altitude:
        y === undefined
          ? 0
          : Math.min(
              Math.max(0, y - BIRRE_UP_WORLD.baseTopY),
              BIRRE_UP_WORLD.maxRunAltitude,
            ),
      maxAltitude: state.maxAltitude,
      elapsedMs: state.elapsedMs,
      salsicce: state.salsicce,
      falls: state.falls,
      zoneName: state.zoneName,
      zoneProgress,
      zoneComplete: zoneProgress >= 100,
      portalReached: state.portalReached,
    });
  });

  return null;
}

export default function GameCanvas({
  inputRef,
  paused,
  onSnapshot,
  quality,
}: {
  inputRef: RefObject<BirreUpInput>;
  paused: boolean;
  onSnapshot: (snapshot: BirreUpSnapshot) => void;
  quality: "low" | "high";
}) {
  const level = useMemo(() => createBirreUpLevel(), []);
  const runtime = useMemo(
    () =>
      createEngineRuntime(
        level.hazards.map((hazard) => ({
          position: {
            x: hazard.position[0],
            y: hazard.position[1],
            z: hazard.position[2],
          },
          size: hazard.size,
        })),
        [...level.checkpoints[0]!.position],
        level.zones[0]!.id,
        level.zones[0]!.name,
      ),
    [level],
  );

  return (
    <Canvas
      dpr={quality === "low" ? 1 : [1, 1.5]}
      shadows={quality === "high"}
      gl={{ antialias: quality === "high", powerPreference: "high-performance" }}
      camera={{ fov: 62, near: 0.1, far: 220, position: [8, 6, 8] }}
    >
      <color attach="background" args={["#a8c6d4"]} />
      <fog attach="fog" args={["#a8c6d4", 45, 130]} />
      <hemisphereLight args={["#fff3d6", "#4f6352", 1.2]} />
      <directionalLight
        position={[14, 28, 10]}
        intensity={1.4}
        castShadow={quality === "high"}
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
      />
      <Suspense fallback={null}>
        <Physics gravity={[0, BIRRE_UP_WORLD.gravity, 0]} paused={paused}>
          <LevelMesh level={level} runtime={runtime} />
          <Player inputRef={inputRef} runtime={runtime} checkpoints={level.checkpoints} />
          <Collectibles level={level} runtime={runtime} />
        </Physics>
        <CameraRig inputRef={inputRef} runtime={runtime} />
        <SnapshotLoop runtime={runtime} zones={level.zones} onSnapshot={onSnapshot} />
      </Suspense>
    </Canvas>
  );
}
