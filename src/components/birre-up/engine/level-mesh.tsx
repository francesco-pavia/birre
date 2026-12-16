"use client";

import { CoefficientCombineRule } from "@dimforge/rapier3d-compat";
import { useFrame } from "@react-three/fiber";
import {
  CuboidCollider,
  CylinderCollider,
  RigidBody,
  type RapierRigidBody,
} from "@react-three/rapier";
import { useRef } from "react";

import type { BirreUpDecor, BirreUpLevel, BirreUpPlatform } from "@/lib/birre-up/types";

function Platform({ spec }: { spec: BirreUpPlatform }) {
  const body = useRef<RapierRigidBody>(null);
  const origin = useRef(spec.position);
  const moving = spec.kind === "moving";
  const bouncy = spec.kind === "bouncy";

  useFrame(({ clock }) => {
    if (!body.current || !spec.motion || !moving) return;
    const { axis, amplitude, speed, phase } = spec.motion;
    const offset = Math.sin(clock.elapsedTime * speed + phase) * amplitude;
    const base = origin.current;
    const next: [number, number, number] = [base[0], base[1], base[2]];
    const index = axis === "x" ? 0 : axis === "y" ? 1 : 2;
    next[index] += offset;
    body.current.setNextKinematicTranslation({ x: next[0], y: next[1], z: next[2] });
  });

  return (
    <RigidBody
      ref={body}
      type={moving ? "kinematicPosition" : "fixed"}
      colliders={false}
      position={spec.position}
    >
      <CuboidCollider
        args={[spec.size[0] / 2, spec.size[1] / 2, spec.size[2] / 2]}
        friction={bouncy ? 0.25 : 0.95}
        restitution={bouncy ? 1.15 : 0}
        restitutionCombineRule={bouncy ? CoefficientCombineRule.Max : undefined}
      />
      <mesh castShadow receiveShadow userData={{ birreUpPlatform: true }}>
        <boxGeometry args={spec.size} />
        <meshStandardMaterial color={spec.color} flatShading roughness={0.88} />
      </mesh>
      <CuboidCollider
        args={[spec.size[0] * 0.48, 0.15, 0.11]}
        position={[0, spec.size[1] / 2 + 0.16, -spec.size[2] / 2 + 0.12]}
      />
      <mesh
        position={[0, spec.size[1] / 2 + 0.16, -spec.size[2] / 2 + 0.12]}
        castShadow={false}
      >
        <boxGeometry args={[spec.size[0] * 0.96, 0.3, 0.22]} />
        <meshStandardMaterial color="#33261c" flatShading />
      </mesh>
      {bouncy ? (
        <mesh position={[0, spec.size[1] / 2 + 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.55, 0.9, 12]} />
          <meshBasicMaterial color="#f3dfa9" />
        </mesh>
      ) : null}
    </RigidBody>
  );
}

function Building({ spec }: { spec: BirreUpDecor }) {
  return (
    <RigidBody type="fixed" colliders={false} position={spec.position}>
      <CuboidCollider args={[spec.size[0] / 2, spec.size[1] / 2, spec.size[2] / 2]} friction={0.9} />
      <mesh castShadow={false} receiveShadow userData={{ birreUpPlatform: true }}>
        <boxGeometry args={spec.size} />
        <meshStandardMaterial color={spec.color} flatShading roughness={1} />
      </mesh>
    </RigidBody>
  );
}

/** A beer-stein landmark marks the top of the prototype tower. */
function Summit() {
  return (
    <RigidBody type="fixed" colliders={false} position={[0, 74, 0]}>
      <CylinderCollider args={[1.4, 1.05]} />
      <group>
        <mesh castShadow userData={{ birreUpPlatform: true }}>
          <cylinderGeometry args={[1.3, 1.05, 2.8, 12]} />
          <meshStandardMaterial color="#f3dfa9" flatShading transparent opacity={0.82} />
        </mesh>
        <mesh position={[0, -0.6, 0]}>
          <cylinderGeometry args={[1.08, 1.08, 1.6, 12]} />
          <meshStandardMaterial color="#b97a12" flatShading />
        </mesh>
        <mesh position={[0, 1.55, 0]}>
          <sphereGeometry args={[1.25, 10, 6]} />
          <meshStandardMaterial color="#fffaf0" flatShading />
        </mesh>
        <mesh position={[1.45, 0.2, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.7, 0.16, 6, 12]} />
          <meshStandardMaterial color="#f3dfa9" flatShading />
        </mesh>
        <pointLight color="#b97a12" intensity={12} distance={16} />
      </group>
    </RigidBody>
  );
}

export function LevelMesh({ level }: { level: BirreUpLevel }) {
  return (
    <group>
      {/* Scenery street sits below the respawn threshold so falling never
          looks like passing through a solid floor. */}
      <mesh position={[0, -14, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[180, 180]} />
        <meshStandardMaterial color="#6f8a72" roughness={1} />
      </mesh>
      {level.decor.map((spec) => (
        <Building key={spec.id} spec={spec} />
      ))}
      {level.platforms.map((spec) => (
        <Platform key={spec.id} spec={spec} />
      ))}
      <Summit />
    </group>
  );
}
