"use client";

import type { RefObject } from "react";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CapsuleCollider, RigidBody, useRapier, type RapierRigidBody } from "@react-three/rapier";
import { Vector3, type Group } from "three";

import { playBirreUpFall, playBirreUpJump, playBirreUpLand } from "@/lib/birre-up/audio";
import { BIRRE_UP_WORLD } from "@/lib/birre-up/config";
import type { BirreUpInput } from "@/lib/birre-up/types";
import type { EngineRuntime } from "./runtime";

const UP = new Vector3(0, 1, 0);

export function Player({
  inputRef,
  runtime,
}: {
  inputRef: RefObject<BirreUpInput>;
  runtime: EngineRuntime;
}) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const visual = useRef<Group>(null);
  const forward = useRef(new Vector3());
  const right = useRef(new Vector3());
  const direction = useRef(new Vector3());
  const { world, rapier } = useRapier();
  const runtimeRef = useRef(runtime);

  useFrame(({ camera }, delta) => {
    const body = bodyRef.current;
    if (!body) return;
    runtimeRef.current.body = body;
    const input = inputRef.current;
    const position = body.translation();
    const velocity = body.linvel();

    camera.getWorldDirection(forward.current);
    forward.current.y = 0;
    if (forward.current.lengthSq() < 0.0001) forward.current.set(0, 0, -1);
    forward.current.normalize();
    right.current.crossVectors(forward.current, UP).normalize();
    direction.current
      .set(0, 0, 0)
      .addScaledVector(forward.current, input.moveY)
      .addScaledVector(right.current, input.moveX);
    if (direction.current.lengthSq() > 1) direction.current.normalize();

    const speed = BIRRE_UP_WORLD.moveSpeed * (input.sprint ? BIRRE_UP_WORLD.sprintMultiplier : 1);
    const acceleration =
      BIRRE_UP_WORLD.groundAcceleration *
      (runtimeRef.current.grounded ? 1 : BIRRE_UP_WORLD.airControl);
    const blend = Math.min(1, acceleration * delta);
    body.setLinvel(
      {
        x: velocity.x + (direction.current.x * speed - velocity.x) * blend,
        y: velocity.y,
        z: velocity.z + (direction.current.z * speed - velocity.z) * blend,
      },
      true,
    );

    const ray = new rapier.Ray(
      { x: position.x, y: position.y - 0.55, z: position.z },
      { x: 0, y: -1, z: 0 },
    );
    const hit = world.castRay(ray, 0.45, true, undefined, undefined, undefined, body);
    runtimeRef.current.wasGrounded = runtimeRef.current.grounded;
    runtimeRef.current.grounded = hit !== null && velocity.y <= 0.6;
    if (runtimeRef.current.grounded && !runtimeRef.current.wasGrounded && runtimeRef.current.elapsedMs > 250) playBirreUpLand();

    if (input.jumpQueued) {
      input.jumpQueued = false;
      if (runtimeRef.current.grounded) {
        body.setLinvel({ x: velocity.x, y: BIRRE_UP_WORLD.jumpVelocity, z: velocity.z }, true);
        runtimeRef.current.grounded = false;
        playBirreUpJump();
      }
    }

    if (position.y < BIRRE_UP_WORLD.spawn[1] - BIRRE_UP_WORLD.respawnFallDistance) {
      body.setTranslation(
        { x: BIRRE_UP_WORLD.spawn[0], y: BIRRE_UP_WORLD.spawn[1], z: BIRRE_UP_WORLD.spawn[2] },
        true,
      );
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      runtimeRef.current.falls += 1;
      runtimeRef.current.grounded = false;
      runtimeRef.current.respawnTick += 1;
      playBirreUpFall();
      return;
    }

    runtimeRef.current.maxAltitude = Math.max(
      runtimeRef.current.maxAltitude,
      Math.max(0, position.y - BIRRE_UP_WORLD.baseTopY),
    );

    if (visual.current) {
      // The RigidBody group is already driven by physics; only the local lean
      // is animated here so the model always matches its collider.
      const lean = 1 - Math.exp(-8 * delta);
      visual.current.rotation.z +=
        (-direction.current.x * 0.14 - visual.current.rotation.z) * lean;
      visual.current.rotation.x +=
        (direction.current.z * 0.1 - visual.current.rotation.x) * lean;
    }
  });

  return (
    <RigidBody
      ref={bodyRef}
      colliders={false}
      position={BIRRE_UP_WORLD.spawn}
      enabledRotations={[false, false, false]}
      linearDamping={0.12}
      friction={0.7}
      restitution={0}
      ccd
    >
      <CapsuleCollider args={[BIRRE_UP_WORLD.playerHalfHeight, BIRRE_UP_WORLD.playerRadius]} />
      <group ref={visual}>
        <mesh castShadow position={[0, -0.16, 0]}>
          <capsuleGeometry args={[0.34, 0.62, 4, 8]} />
          <meshStandardMaterial color="#b97a12" flatShading roughness={0.75} />
        </mesh>
        <mesh castShadow position={[0, 0.55, 0]}>
          <sphereGeometry args={[0.33, 10, 7]} />
          <meshStandardMaterial color="#f3dfa9" flatShading />
        </mesh>
        <mesh position={[0, 0.68, 0.29]}>
          <boxGeometry args={[0.34, 0.1, 0.08]} />
          <meshStandardMaterial color="#33261c" />
        </mesh>
        <mesh castShadow position={[0.36, 0.1, 0.16]} rotation={[0, 0, -0.25]}>
          <cylinderGeometry args={[0.14, 0.12, 0.35, 8]} />
          <meshStandardMaterial color="#f3dfa9" flatShading transparent opacity={0.9} />
        </mesh>
        <mesh position={[0.36, 0.3, 0.16]}>
          <sphereGeometry args={[0.14, 8, 6]} />
          <meshStandardMaterial color="#fffaf0" flatShading />
        </mesh>
        <mesh position={[0, -0.62, -0.18]}>
          <boxGeometry args={[0.4, 0.28, 0.24]} />
          <meshStandardMaterial color="#a83e2c" flatShading />
        </mesh>
      </group>
    </RigidBody>
  );
}
