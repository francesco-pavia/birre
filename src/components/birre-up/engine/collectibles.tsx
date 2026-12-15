"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import type { Group } from "three";

import { playBirreUpCollect } from "@/lib/birre-up/audio";
import type { BirreUpLevel } from "@/lib/birre-up/types";
import type { EngineRuntime } from "./runtime";

/** Floating salsicce: pure distance checks, no extra physics bodies. */
export function Collectibles({
  level,
  runtime,
}: {
  level: BirreUpLevel;
  runtime: EngineRuntime;
}) {
  const runtimeRef = useRef(runtime);
  const groups = useRef<(Group | null)[]>([]);
  const collected = useRef<boolean[]>(level.collectibles.map(() => false));

  useFrame(({ clock }) => {
    const body = runtime.body;
    if (!body) return;
    const position = body.translation();
    level.collectibles.forEach((item, index) => {
      const group = groups.current[index];
      if (!group || collected.current[index]) return;
      const floatY = item.position[1] + Math.sin(clock.elapsedTime * 2 + item.phase) * 0.16;
      group.position.y = floatY;
      group.rotation.y += 0.018;
      const dx = position.x - item.position[0];
      const dy = position.y - floatY;
      const dz = position.z - item.position[2];
      if (dx * dx + dy * dy + dz * dz < 1.15) {
        collected.current[index] = true;
        group.visible = false;
        runtimeRef.current.salsicce += 1;
        playBirreUpCollect();
      }
    });
  });

  return (
    <group>
      {level.collectibles.map((item, index) => (
        <group
          key={item.id}
          ref={(node) => {
            groups.current[index] = node;
          }}
          position={item.position}
        >
          <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.17, 0.17, 0.6, 8]} />
            <meshStandardMaterial color="#a3542f" emissive="#5c2b12" emissiveIntensity={0.35} flatShading roughness={0.6} />
          </mesh>
          <mesh position={[0.32, 0, 0]}>
            <sphereGeometry args={[0.1, 8, 6]} />
            <meshStandardMaterial color="#d08a5a" flatShading />
          </mesh>
          <mesh position={[-0.32, 0, 0]}>
            <sphereGeometry args={[0.1, 8, 6]} />
            <meshStandardMaterial color="#d08a5a" flatShading />
          </mesh>
        </group>
      ))}
    </group>
  );
}
