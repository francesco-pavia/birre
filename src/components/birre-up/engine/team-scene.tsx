"use client";

import { createRef, useMemo, useRef, useState, type RefObject } from "react";
import { useFrame } from "@react-three/fiber";
import { RigidBody, useRopeJoint, type RapierRigidBody } from "@react-three/rapier";
import { Vector3, type Mesh } from "three";
import type { TeamName } from "@/lib/supabase/database.types";
import type { TeamPosition } from "@/lib/birre-up/team-realtime";
import type { EngineRuntime } from "./runtime";

const CHAIN_LENGTH = 2.5;
const TEAM_COLORS: Record<TeamName, string> = {
  birre: "#b97a12",
  salsicce: "#a83e2c",
};

type PositionMap = Map<string, TeamPosition>;

function TeamProxy({
  bodyRef,
  remoteRef,
  userId,
  team,
}: {
  bodyRef: RefObject<RapierRigidBody | null>;
  remoteRef: { current: PositionMap };
  userId: string;
  team: TeamName;
}) {
  useFrame(() => {
    const position = remoteRef.current.get(userId);
    if (!position || !bodyRef.current) return;
    bodyRef.current.setNextKinematicTranslation({
      x: position.x,
      y: position.y,
      z: position.z,
    });
  });

  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" colliders={false}>
      <mesh castShadow userData={{ birreUpPlatform: true }}>
        <capsuleGeometry args={[0.34, 0.6, 4, 8]} />
        <meshStandardMaterial color={TEAM_COLORS[team]} flatShading />
      </mesh>
      <mesh position={[0, 0.55, 0]}>
        <sphereGeometry args={[0.3, 8, 6]} />
        <meshStandardMaterial color="#fffaf0" flatShading />
      </mesh>
    </RigidBody>
  );
}

function ChainLink({
  localRef,
  remoteBodyRef,
  remoteRef,
  userId,
  runtime,
}: {
  localRef: RefObject<RapierRigidBody | null>;
  remoteBodyRef: RefObject<RapierRigidBody | null>;
  remoteRef: { current: PositionMap };
  userId: string;
  runtime: EngineRuntime;
}) {
  const runtimeRef = useRef(runtime);
  const link = useRef<Mesh>(null);
  const hangTimer = useRef(0);
  useRopeJoint(
    localRef as RefObject<RapierRigidBody>,
    remoteBodyRef as RefObject<RapierRigidBody>,
    [
      [0, 0, 0],
      [0, 0, 0],
      CHAIN_LENGTH,
    ],
  );

  useFrame((_, delta) => {
    const local = localRef.current;
    const remote = remoteRef.current.get(userId);
    if (!local || !remote) return;
    const a = local.translation();
    const b = remoteBodyRef.current?.translation() ?? remote;
    if (link.current) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const length = Math.hypot(dx, dy, dz);
      link.current.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      link.current.scale.set(1, Math.max(length, 0.1), 1);
      link.current.quaternion.setFromUnitVectors(
        new Vector3(0, 1, 0),
        new Vector3(dx, dy, dz).normalize(),
      );
    }

    if (!runtimeRef.current.grounded && a.y < b.y - 1.4) {
      hangTimer.current += delta;
      if (hangTimer.current > 2) {
        local.setTranslation({ x: b.x, y: b.y + 0.6, z: b.z }, true);
        local.setLinvel({ x: 0, y: 0, z: 0 }, true);
        hangTimer.current = 0;
      }
    } else {
      hangTimer.current = 0;
    }
  });

  return (
    <mesh ref={link}>
      <cylinderGeometry args={[0.07, 0.07, 1, 6]} />
      <meshStandardMaterial color="#c9b391" metalness={0.7} roughness={0.4} />
    </mesh>
  );
}

export function TeamScene({
  runtime,
  remoteRef,
  teammateIds,
  team,
}: {
  runtime: EngineRuntime;
  remoteRef: { current: PositionMap };
  teammateIds: string[];
  team: TeamName;
}) {
  const localRef = useRef<RapierRigidBody>(null);
  const proxyRefs = useMemo(
    () => teammateIds.map(() => createRef<RapierRigidBody>()),
    [teammateIds],
  );
  const [ready, setReady] = useState(false);

  useFrame(() => {
    if (!ready && runtime.body) {
      localRef.current = runtime.body;
      setReady(true);
    }
  });

  return (
    <group>
      {teammateIds.map((id, index) => (
        <TeamProxy
          key={id}
          bodyRef={proxyRefs[index]!}
          remoteRef={remoteRef}
          userId={id}
          team={team}
        />
      ))}
      {ready
        ? teammateIds.map((id, index) => (
            <ChainLink
              key={`chain-${id}`}
              localRef={localRef}
              remoteBodyRef={proxyRefs[index]!}
              remoteRef={remoteRef}
              userId={id}
              runtime={runtime}
            />
          ))
        : null}
    </group>
  );
}
