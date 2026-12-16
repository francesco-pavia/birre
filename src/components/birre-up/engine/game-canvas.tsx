"use client";

import type { RefObject } from "react";
import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Physics } from "@react-three/rapier";

import { BIRRE_UP_WORLD } from "@/lib/birre-up/config";
import { createGlattbronxLevel } from "@/lib/birre-up/level";
import type { BirreUpInput, BirreUpSnapshot } from "@/lib/birre-up/types";
import { CameraRig } from "./camera-rig";
import { Collectibles } from "./collectibles";
import { LevelMesh } from "./level-mesh";
import { Player } from "./player";
import { createEngineRuntime } from "./runtime";

type Runtime = ReturnType<typeof createEngineRuntime>;

function SnapshotLoop({
  runtime,
  onSnapshot,
}: {
  runtime: Runtime;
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
      zoneComplete: state.maxAltitude >= BIRRE_UP_WORLD.zoneTopAltitude,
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
  const level = useMemo(() => createGlattbronxLevel(), []);
  const runtime = useMemo(() => createEngineRuntime(), []);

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
          <LevelMesh level={level} />
          <Player inputRef={inputRef} runtime={runtime} />
          <Collectibles level={level} runtime={runtime} />
        </Physics>
        <CameraRig inputRef={inputRef} runtime={runtime} />
        <SnapshotLoop runtime={runtime} onSnapshot={onSnapshot} />
      </Suspense>
    </Canvas>
  );
}
