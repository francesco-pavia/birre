"use client";

import type { RefObject } from "react";
import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { CapsuleCollider, RigidBody, useRapier, type RapierRigidBody } from "@react-three/rapier";
import { Vector3, type Group } from "three";

import { playBirreUpFall, playBirreUpJump, playBirreUpLand } from "@/lib/birre-up/audio";
import { BIRRE_UP_WORLD } from "@/lib/birre-up/config";
import type { BirreUpCheckpoint, BirreUpInput } from "@/lib/birre-up/types";
import type { EngineRuntime } from "./runtime";

const UP = new Vector3(0, 1, 0);

export function Player({
  inputRef,
  runtime,
  checkpoints,
}: {
  inputRef: RefObject<BirreUpInput>;
  runtime: EngineRuntime;
  checkpoints: BirreUpCheckpoint[];
}) {
  const bodyRef = useRef<RapierRigidBody>(null);
  const visual = useRef<Group>(null);
  const forward = useRef(new Vector3());
  const right = useRef(new Vector3());
  const direction = useRef(new Vector3());
  const foam = useRef<Group>(null);
  const leftLeg = useRef<Group>(null);
  const rightLeg = useRef<Group>(null);
  const foamPulse = useRef(0);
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
        // A bounce can never launch the player higher than a normal jump.
        // This keeps the energetic 1.15 restitution but prevents stacking
        // bounces into an infinite climb.
        y: Math.min(velocity.y, BIRRE_UP_WORLD.jumpVelocity),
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
    if (
      runtimeRef.current.grounded &&
      !runtimeRef.current.wasGrounded &&
      runtimeRef.current.elapsedMs > 250
    ) {
      playBirreUpLand();
      foamPulse.current = 1;
    }

    if (input.jumpQueued) {
      input.jumpQueued = false;
      if (runtimeRef.current.grounded) {
        body.setLinvel({ x: velocity.x, y: BIRRE_UP_WORLD.jumpVelocity, z: velocity.z }, true);
        runtimeRef.current.grounded = false;
        playBirreUpJump();
      }
    }

    const hitHazard = runtimeRef.current.hazards.some((hazard) => {
      const dx = Math.abs(position.x - hazard.position.x);
      const dy = Math.abs(position.y - hazard.position.y);
      const dz = Math.abs(position.z - hazard.position.z);
      return (
        dx < hazard.size[0] / 2 + BIRRE_UP_WORLD.playerRadius &&
        dy < hazard.size[1] / 2 + BIRRE_UP_WORLD.playerHalfHeight &&
        dz < hazard.size[2] / 2 + BIRRE_UP_WORLD.playerRadius
      );
    });

    if (hitHazard || position.y < runtimeRef.current.checkpoint[1] - BIRRE_UP_WORLD.respawnFallDistance) {
      const checkpoint = runtimeRef.current.checkpoint;
      body.setTranslation({ x: checkpoint[0], y: checkpoint[1], z: checkpoint[2] }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      runtimeRef.current.falls += 1;
      runtimeRef.current.grounded = false;
      runtimeRef.current.respawnTick += 1;
      playBirreUpFall();
      return;
    }

    const altitude = Math.min(
      Math.max(0, position.y - BIRRE_UP_WORLD.baseTopY),
      BIRRE_UP_WORLD.maxRunAltitude,
    );
    runtimeRef.current.maxAltitude = Math.max(runtimeRef.current.maxAltitude, altitude);
    const portal = runtimeRef.current.portal;
    if (portal && !runtimeRef.current.portalReached) {
      const dx = position.x - portal.x;
      const dz = position.z - portal.z;
      const dy = position.y - portal.y;
      if (dx * dx + dz * dz < 2.6 * 2.6 && Math.abs(dy) < 2.4) {
        runtimeRef.current.portalReached = true;
      }
    }

    const nextCheckpoint = checkpoints[runtimeRef.current.checkpointIndex];
    if (nextCheckpoint && altitude >= nextCheckpoint.altitude) {
      runtimeRef.current.checkpoint = [...nextCheckpoint.position];
      runtimeRef.current.checkpointIndex += 1;
    }

    if (visual.current) {
      // The RigidBody group is already driven by physics; only the local lean
      // is animated here so the model always matches its collider.
      const lean = 1 - Math.exp(-8 * delta);
      visual.current.rotation.z +=
        (-direction.current.x * 0.14 - visual.current.rotation.z) * lean;
      visual.current.rotation.x +=
        (direction.current.z * 0.1 - visual.current.rotation.x) * lean;
    }

    foamPulse.current = Math.max(0, foamPulse.current - delta * 3);
    if (foam.current) {
      const pulse = foamPulse.current;
      foam.current.scale.set(1 - pulse * 0.07, 1 + pulse * 0.3, 1 - pulse * 0.07);
    }
    const cadence = Math.min(1, Math.hypot(velocity.x, velocity.z) / 7);
    const swing = Math.sin(runtimeRef.current.elapsedMs * 0.014) * cadence * 0.55;
    const tuck = runtimeRef.current.grounded ? 0 : 0.25;
    if (leftLeg.current) leftLeg.current.rotation.x = swing + tuck;
    if (rightLeg.current) rightLeg.current.rotation.x = -swing + tuck;
  });

  return (
    <RigidBody
      ref={bodyRef}
      name="player"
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
        {/* Walking beer stein: the collider stays a capsule, the character is low-poly. */}
        <mesh castShadow position={[0, -0.08, 0]}>
          <cylinderGeometry args={[0.36, 0.32, 0.95, 12]} />
          <meshStandardMaterial color="#f3dfa9" flatShading roughness={0.7} />
        </mesh>
        <mesh position={[0, -0.55, 0]}>
          <cylinderGeometry args={[0.34, 0.34, 0.12, 12]} />
          <meshStandardMaterial color="#b97a12" flatShading />
        </mesh>
        <mesh position={[0.52, 0, 0]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <torusGeometry args={[0.28, 0.08, 6, 12]} />
          <meshStandardMaterial color="#f3dfa9" flatShading />
        </mesh>
        <group ref={foam} position={[0, 0.48, 0]}>
          <mesh castShadow>
            <sphereGeometry args={[0.42, 10, 7]} />
            <meshStandardMaterial color="#fffaf0" flatShading />
          </mesh>
          <mesh position={[-0.26, -0.06, 0.27]}>
            <sphereGeometry args={[0.22, 8, 6]} />
            <meshStandardMaterial color="#fffaf0" flatShading />
          </mesh>
          <mesh position={[0.26, -0.06, 0.27]}>
            <sphereGeometry args={[0.22, 8, 6]} />
            <meshStandardMaterial color="#fffaf0" flatShading />
          </mesh>
        </group>
        <mesh position={[-0.13, 0.12, 0.35]}>
          <sphereGeometry args={[0.045, 8, 6]} />
          <meshBasicMaterial color="#33261c" />
        </mesh>
        <mesh position={[0.13, 0.12, 0.35]}>
          <sphereGeometry args={[0.045, 8, 6]} />
          <meshBasicMaterial color="#33261c" />
        </mesh>
        <mesh position={[0, -0.08, 0.36]}>
          <boxGeometry args={[0.16, 0.04, 0.03]} />
          <meshBasicMaterial color="#33261c" />
        </mesh>
        <group ref={leftLeg} position={[-0.16, -0.55, 0]}>
          <mesh position={[0, -0.1, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.2, 3, 6]} />
            <meshStandardMaterial color="#b97a12" flatShading />
          </mesh>
        </group>
        <group ref={rightLeg} position={[0.16, -0.55, 0]}>
          <mesh position={[0, -0.1, 0]} castShadow>
            <capsuleGeometry args={[0.075, 0.2, 3, 6]} />
            <meshStandardMaterial color="#b97a12" flatShading />
          </mesh>
        </group>
      </group>
    </RigidBody>
  );
}
