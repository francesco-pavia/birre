"use client";

import type { RefObject } from "react";
import { useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Raycaster, Vector3 } from "three";

import { BIRRE_UP_CAMERA } from "@/lib/birre-up/config";
import type { BirreUpInput } from "@/lib/birre-up/types";
import type { EngineRuntime } from "./runtime";

/** Smooth third-person orbit camera with a simple geometry clip guard. */
export function CameraRig({
  inputRef,
  runtime,
}: {
  inputRef: RefObject<BirreUpInput>;
  runtime: EngineRuntime;
}) {
  const { camera, scene } = useThree();
  const runtimeRef = useRef(runtime);
  const target = useRef(new Vector3());
  const desired = useRef(new Vector3());
  const direction = useRef(new Vector3());
  const distance = useRef<number>(BIRRE_UP_CAMERA.distance);
  const raycaster = useRef(new Raycaster());
  const lastRespawn = useRef(runtime.respawnTick);

  useFrame((_, delta) => {
    const body = runtimeRef.current.body;
    if (!body) return;
    const position = body.translation();
    const input = inputRef.current;

    if (input.zoomDelta !== 0) {
      distance.current = Math.min(
        BIRRE_UP_CAMERA.maxDistance,
        Math.max(BIRRE_UP_CAMERA.minDistance, distance.current + input.zoomDelta),
      );
      input.zoomDelta = 0;
    }

    target.current.set(position.x, position.y + BIRRE_UP_CAMERA.height, position.z);
    const cosine = Math.cos(input.orbitPitch);
    desired.current.set(
      target.current.x + Math.sin(input.orbitYaw) * cosine * distance.current,
      target.current.y + Math.sin(input.orbitPitch) * distance.current,
      target.current.z + Math.cos(input.orbitYaw) * cosine * distance.current,
    );

    direction.current.copy(desired.current).sub(target.current);
    const length = direction.current.length();
    direction.current.normalize();
    raycaster.current.set(target.current, direction.current);
    raycaster.current.far = length;
    const hit = raycaster.current
      .intersectObjects(scene.children, true)
      .find((intersection) => intersection.object.userData.birreUpPlatform === true);
    if (hit && hit.distance > 2) {
      desired.current
        .copy(target.current)
        .addScaledVector(direction.current, Math.max(BIRRE_UP_CAMERA.minDistance, hit.distance - 0.4));
    }

    if (runtimeRef.current.respawnTick !== lastRespawn.current) {
      // A fall teleports the player back to the start: jump the camera there
      // instead of lerping through the level and losing the character.
      lastRespawn.current = runtimeRef.current.respawnTick;
      camera.position.copy(desired.current);
    } else {
      const blend = 1 - Math.exp(-BIRRE_UP_CAMERA.follow * delta);
      camera.position.lerp(desired.current, blend);
      // Never let fast movement or a frame spike leave the player behind.
      if (camera.position.distanceTo(target.current) > distance.current * 2.2) {
        camera.position.copy(desired.current);
      }
    }
    camera.lookAt(target.current);
  });

  return null;
}
