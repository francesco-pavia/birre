"use client";

import { CoefficientCombineRule } from "@dimforge/rapier3d-compat";
import { useFrame, useThree } from "@react-three/fiber";
import {
  CuboidCollider,
  CylinderCollider,
  RigidBody,
  type RapierCollider,
  type RapierRigidBody,
} from "@react-three/rapier";
import { useMemo, useRef } from "react";
import { CanvasTexture, Color, DoubleSide, Fog, Quaternion, Vector3, type Group, type Mesh } from "three";

import { playBirreUpBounce } from "@/lib/birre-up/audio";
import type {
  BirreUpDecor,
  BirreUpHazard,
  BirreUpLevel,
  BirreUpPlatform,
} from "@/lib/birre-up/types";
import type { EngineRuntime } from "./runtime";

const Y_AXIS = new Vector3(0, 1, 0);

function Platform({ spec }: { spec: BirreUpPlatform }) {
  const body = useRef<RapierRigidBody>(null);
  const collider = useRef<RapierCollider>(null);
  const visual = useRef<Mesh>(null);
  const origin = useRef(spec.position);
  const rotation = useRef(new Quaternion());
  const collapseTimer = useRef(0);
  const collapsed = useRef(false);

  const moving = spec.kind === "moving";
  const rotating = spec.kind === "rotating";
  const collapsing = spec.kind === "collapsing";
  const bouncy = spec.kind === "bouncy";
  const slippery = spec.kind === "slippery";

  useFrame(({ clock }, delta) => {
    if (body.current && spec.motion && moving) {
      const { axis, amplitude, speed, phase } = spec.motion;
      const offset = Math.sin(clock.elapsedTime * speed + phase) * amplitude;
      const base = origin.current;
      const next: [number, number, number] = [base[0], base[1], base[2]];
      next[axis === "x" ? 0 : axis === "y" ? 1 : 2] += offset;
      body.current.setNextKinematicTranslation({ x: next[0], y: next[1], z: next[2] });
    }
    if (body.current && rotating) {
      const angle = clock.elapsedTime * (spec.motion?.speed ?? 0.4) + (spec.motion?.phase ?? 0);
      rotation.current.setFromAxisAngle(Y_AXIS, angle);
      const q = rotation.current;
      body.current.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    if (collapsing && collapseTimer.current > 0) {
      collapseTimer.current += delta;
      if (collapseTimer.current > 0.55 && !collapsed.current) {
        collapsed.current = true;
        collider.current?.setEnabled(false);
        if (visual.current) visual.current.visible = false;
      } else if (collapseTimer.current > 3.2 && collapsed.current) {
        collider.current?.setEnabled(true);
        if (visual.current) visual.current.visible = true;
        collapsed.current = false;
        collapseTimer.current = 0;
      }
    }
  });

  return (
    <RigidBody
      ref={body}
      type={moving || rotating ? "kinematicPosition" : "fixed"}
      colliders={false}
      position={spec.position}
    >
      <CuboidCollider
        ref={collider}
        args={[spec.size[0] / 2, spec.size[1] / 2, spec.size[2] / 2]}
        friction={slippery ? 0.04 : bouncy ? 0.25 : 0.95}
        restitution={bouncy ? 1.15 : 0}
        restitutionCombineRule={bouncy ? CoefficientCombineRule.Max : undefined}
        onCollisionEnter={({ other }) => {
          if (other.rigidBodyObject?.name !== "player") return;
          if (collapsing && collapseTimer.current === 0) collapseTimer.current = 0.001;
          if (bouncy) playBirreUpBounce();
        }}
      />
      <mesh ref={visual} castShadow receiveShadow userData={{ birreUpPlatform: true }}>
        <boxGeometry args={spec.size} />
        <meshStandardMaterial color={spec.color} flatShading roughness={0.88} />
      </mesh>
      {slippery ? (
        <mesh position={[0, spec.size[1] / 2 + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[spec.size[0] * 0.8, spec.size[2] * 0.8]} />
          <meshBasicMaterial color="#fffaf0" transparent opacity={0.35} />
        </mesh>
      ) : null}
      {rotating ? (
        <mesh position={[0, spec.size[1] / 2 + 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.6, 1.05, 12]} />
          <meshBasicMaterial color="#fffaf0" />
        </mesh>
      ) : null}
      {bouncy ? (
        <mesh position={[0, spec.size[1] / 2 + 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.55, 0.9, 12]} />
          <meshBasicMaterial color="#f3dfa9" />
        </mesh>
      ) : null}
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
    </RigidBody>
  );
}

function DecorMesh({ spec }: { spec: BirreUpDecor }) {
  if (spec.shape === "clock") {
    return (
      <group position={spec.position}>
        <mesh castShadow>
          <cylinderGeometry args={[2.3, 2.3, 0.5, 24]} />
          <meshStandardMaterial color="#fffaf0" flatShading />
        </mesh>
        <mesh position={[0, 0, 0.31]}>
          <torusGeometry args={[2.25, 0.14, 6, 24]} />
          <meshStandardMaterial color="#b97a12" flatShading />
        </mesh>
        {Array.from({ length: 12 }, (_, tick) => {
          const angle = (tick / 12) * Math.PI * 2;
          return (
            <mesh
              key={tick}
              position={[Math.sin(angle) * 1.85, Math.cos(angle) * 1.85, 0.32]}
              rotation={[0, 0, -angle]}
            >
              <boxGeometry args={[0.09, 0.32, 0.06]} />
              <meshStandardMaterial color="#33261c" />
            </mesh>
          );
        })}
        <mesh position={[0, 0.7, 0.36]}>
          <boxGeometry args={[0.15, 1.4, 0.08]} />
          <meshStandardMaterial color="#33261c" />
        </mesh>
        <mesh position={[0.55, -0.25, 0.36]} rotation={[0, 0, -1]}>
          <boxGeometry args={[0.13, 1.1, 0.08]} />
          <meshStandardMaterial color="#33261c" />
        </mesh>
        <mesh position={[0, 0, 0.38]}>
          <sphereGeometry args={[0.16, 8, 6]} />
          <meshStandardMaterial color="#a83e2c" />
        </mesh>
      </group>
    );
  }
  if (spec.shape === "board") {
    return (
      <group position={spec.position}>
        <mesh castShadow>
          <boxGeometry args={spec.size} />
          <meshStandardMaterial color="#33261c" flatShading />
        </mesh>
        <mesh position={[0, 0.95, 0.28]}>
          <boxGeometry args={[spec.size[0] * 0.88, 0.24, 0.05]} />
          <meshStandardMaterial color="#b97a12" />
        </mesh>
        {[0, 1, 2].map((row) => (
          <mesh key={row} position={[0, 0.45 - row * 0.5, 0.3]}>
            <boxGeometry args={[spec.size[0] * 0.82, 0.14, 0.05]} />
            <meshStandardMaterial color={row === 0 ? "#f3dfa9" : "#9fb8c9"} />
          </mesh>
        ))}
      </group>
    );
  }
  if (spec.shape === "track") {
    const half = spec.size[0] / 2;
    return (
      <group position={spec.position}>
        <mesh>
          <boxGeometry args={spec.size} />
          <meshStandardMaterial color="#6d5b49" flatShading />
        </mesh>
        {[-0.55, 0.55].map((offset) => (
          <mesh key={offset} position={[0, 0.16, offset]}>
            <boxGeometry args={[spec.size[0], 0.14, 0.12]} />
            <meshStandardMaterial color="#c9b391" metalness={0.4} roughness={0.6} />
          </mesh>
        ))}
        {Array.from({ length: 11 }, (_, index) => (
          <mesh key={index} position={[-half + index * (spec.size[0] / 10), 0.08, 0]}>
            <boxGeometry args={[0.22, 0.12, 1.5]} />
            <meshStandardMaterial color="#33261c" />
          </mesh>
        ))}
      </group>
    );
  }
  if (spec.shape === "sign") {
    return (
      <group position={spec.position}>
        <mesh castShadow>
          <boxGeometry args={spec.size} />
          <meshStandardMaterial color={spec.color} flatShading />
        </mesh>
        <mesh position={[-spec.size[0] * 0.2, 0, 0.24]}>
          <boxGeometry args={[spec.size[0] * 0.24, 0.18, 0.05]} />
          <meshStandardMaterial color="#fffaf0" />
        </mesh>
        <mesh position={[spec.size[0] * 0.18, 0, 0.24]} rotation={[0, 0, -Math.PI / 4]}>
          <boxGeometry args={[spec.size[0] * 0.3, 0.16, 0.05]} />
          <meshStandardMaterial color="#fffaf0" />
        </mesh>
      </group>
    );
  }
  if (spec.shape === "shack") {
    return (
      <RigidBody type="fixed" colliders={false} position={spec.position}>
        <CuboidCollider args={[spec.size[0] / 2, spec.size[1] / 2, spec.size[2] / 2]} friction={0.9} />
        <mesh castShadow={false} receiveShadow userData={{ birreUpPlatform: true }}>
          <boxGeometry args={spec.size} />
          <meshStandardMaterial color={spec.color} flatShading roughness={1} />
        </mesh>
        <mesh position={[0, spec.size[1] / 2 + 0.25, 0]} rotation={[0, 0, 0.12]} castShadow>
          <boxGeometry args={[spec.size[0] * 1.1, 0.18, spec.size[2] * 1.15]} />
          <meshStandardMaterial color="#6d5b49" flatShading metalness={0.3} roughness={0.8} />
        </mesh>
        <mesh position={[0, -0.25, spec.size[2] / 2 + 0.02]}>
          <boxGeometry args={[0.55, 1.1, 0.06]} />
          <meshStandardMaterial color="#33261c" />
        </mesh>
        <mesh position={[spec.size[0] * 0.28, 0.2, spec.size[2] / 2 + 0.02]}>
          <boxGeometry args={[0.5, 0.5, 0.06]} />
          <meshStandardMaterial color="#bcd3d8" emissive="#f3dfa9" emissiveIntensity={0.2} />
        </mesh>
      </RigidBody>
    );
  }
  if (spec.shape === "ruin") {
    return (
      <RigidBody type="fixed" colliders={false} position={spec.position}>
        <CuboidCollider args={[spec.size[0] / 2, spec.size[1] / 4, spec.size[2] / 2]} friction={0.9} />
        <mesh castShadow={false} receiveShadow userData={{ birreUpPlatform: true }}>
          <boxGeometry args={[spec.size[0], spec.size[1] / 2, spec.size[2]]} />
          <meshStandardMaterial color={spec.color} flatShading roughness={1} />
        </mesh>
        <mesh position={[-spec.size[0] * 0.3, spec.size[1] * 0.42, 0]} castShadow userData={{ birreUpPlatform: true }}>
          <boxGeometry args={[spec.size[0] * 0.32, spec.size[1] * 0.6, spec.size[2]]} />
          <meshStandardMaterial color="#a8977f" flatShading />
        </mesh>
        <mesh position={[spec.size[0] * 0.32, spec.size[1] * 0.3, 0]} castShadow userData={{ birreUpPlatform: true }}>
          <boxGeometry args={[spec.size[0] * 0.24, spec.size[1] * 0.42, spec.size[2]]} />
          <meshStandardMaterial color="#7d6b55" flatShading />
        </mesh>
      </RigidBody>
    );
  }
  if (spec.shape === "fence") {
    return (
      <group position={spec.position}>
        {[-1, 0, 1].map((x) => (
          <mesh key={x} position={[(x * spec.size[0]) / 2, 0, 0]}>
            <boxGeometry args={[0.14, spec.size[1], 0.14]} />
            <meshStandardMaterial color={spec.color} flatShading />
          </mesh>
        ))}
        {[-0.25, 0.25].map((y) => (
          <mesh key={y} position={[0, y * spec.size[1], 0]}>
            <boxGeometry args={[spec.size[0], 0.1, 0.1]} />
            <meshStandardMaterial color={spec.color} flatShading />
          </mesh>
        ))}
      </group>
    );
  }
  if (spec.shape === "barrel") {
    return (
      <group position={spec.position}>
        <mesh castShadow>
          <cylinderGeometry args={[spec.size[0] / 2, spec.size[0] / 2, spec.size[1], 10]} />
          <meshStandardMaterial color={spec.color} flatShading metalness={0.25} roughness={0.8} />
        </mesh>
        {[-0.3, 0.3].map((y) => (
          <mesh key={y} position={[0, y * spec.size[1], 0]}>
            <cylinderGeometry args={[spec.size[0] / 2 + 0.03, spec.size[0] / 2 + 0.03, 0.12, 10]} />
            <meshStandardMaterial color="#33261c" flatShading />
          </mesh>
        ))}
      </group>
    );
  }
  if (spec.shape === "hay") {
    return (
      <group position={spec.position} rotation={[0, 0, Math.PI / 2]}>
        <mesh castShadow>
          <cylinderGeometry args={[spec.size[1] / 2, spec.size[1] / 2, spec.size[0], 10]} />
          <meshStandardMaterial color={spec.color} flatShading roughness={1} />
        </mesh>
        {[-0.3, 0.3].map((x) => (
          <mesh key={x} position={[x * spec.size[0], 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <torusGeometry args={[spec.size[1] / 2, 0.04, 5, 10]} />
            <meshStandardMaterial color="#6d5b49" />
          </mesh>
        ))}
      </group>
    );
  }
  if (spec.shape === "tank") {
    return (
      <RigidBody type="fixed" colliders={false} position={spec.position}>
        <CylinderCollider args={[spec.size[1] / 2, spec.size[0] / 2]} />
        <mesh castShadow userData={{ birreUpPlatform: true }}>
          <cylinderGeometry args={[spec.size[0] / 2, spec.size[0] / 2, spec.size[1], 10]} />
          <meshStandardMaterial color={spec.color} flatShading metalness={0.3} roughness={0.7} />
        </mesh>
        {[-0.4, 0.4].map((x) =>
          [-0.4, 0.4].map((z) => (
            <mesh key={`${x}-${z}`} position={[x * spec.size[0], -spec.size[1] * 0.7, z * spec.size[2]]}>
              <boxGeometry args={[0.12, spec.size[1] * 0.6, 0.12]} />
              <meshStandardMaterial color="#33261c" flatShading />
            </mesh>
          )),
        )}
      </RigidBody>
    );
  }
  if (spec.shape === "rock") {
    return (
      <mesh position={spec.position} castShadow receiveShadow>
        <dodecahedronGeometry args={[spec.size[0] / 2, 0]} />
        <meshStandardMaterial color={spec.color} flatShading roughness={1} />
      </mesh>
    );
  }
  if (spec.shape === "reed") {
    return (
      <group position={spec.position}>
        {[-0.3, 0, 0.3].map((x) => (
          <mesh key={x} position={[x, 0, 0]} rotation={[0, 0, x]}>
            <capsuleGeometry args={[0.12, spec.size[1] * 0.8, 3, 6]} />
            <meshStandardMaterial color={spec.color} flatShading />
          </mesh>
        ))}
      </group>
    );
  }
  if (spec.shape === "diving") {
    return (
      <group position={spec.position}>
        <mesh castShadow>
          <boxGeometry args={spec.size} />
          <meshStandardMaterial color={spec.color} flatShading roughness={0.9} />
        </mesh>
        <mesh position={[-spec.size[0] * 0.4, -0.65, 0]}>
          <cylinderGeometry args={[0.12, 0.12, 1.3, 8]} />
          <meshStandardMaterial color="#6d5b49" flatShading />
        </mesh>
      </group>
    );
  }
  if (spec.shape === "mug") {
    return (
      <group position={spec.position}>
        <mesh castShadow>
          <cylinderGeometry args={[spec.size[0] / 2, spec.size[0] / 2.2, spec.size[1], 12]} />
          <meshStandardMaterial color={spec.color} flatShading transparent opacity={0.9} />
        </mesh>
        <mesh position={[spec.size[0] * 0.6, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[0.55, 0.14, 6, 12]} />
          <meshStandardMaterial color={spec.color} flatShading />
        </mesh>
        <mesh position={[0, spec.size[1] / 2 + 0.25, 0]}>
          <sphereGeometry args={[spec.size[0] / 2 + 0.08, 10, 7]} />
          <meshStandardMaterial color="#fffaf0" flatShading />
        </mesh>
      </group>
    );
  }
  if (spec.shape === "sausage") {
    return (
      <group position={spec.position} rotation={[0, 0, Math.PI / 2]}>
        <mesh castShadow>
          <capsuleGeometry args={[spec.size[1] / 2, spec.size[0] * 0.6, 4, 10]} />
          <meshStandardMaterial color={spec.color} flatShading roughness={0.7} />
        </mesh>
        {[-0.4, 0.4].map((x) => (
          <mesh key={x} position={[x * spec.size[0], 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[spec.size[1] / 2, 0.04, 5, 10]} />
            <meshStandardMaterial color="#7c2b1d" />
          </mesh>
        ))}
      </group>
    );
  }
  if (spec.shape === "tent") {
    return (
      <RigidBody type="fixed" colliders={false} position={spec.position}>
        <CuboidCollider args={[spec.size[0] / 2, spec.size[1] / 2, spec.size[2] / 2]} friction={0.9} />
        <mesh castShadow={false} userData={{ birreUpPlatform: true }}>
          <boxGeometry args={spec.size} />
          <meshStandardMaterial color={spec.color} flatShading />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh
            key={side}
            position={[0, spec.size[1] / 2 + 0.6, side * spec.size[2] * 0.28]}
            rotation={[side * 0.7, 0, 0]}
            castShadow
          >
            <boxGeometry args={[spec.size[0] * 1.1, 0.16, spec.size[2] * 0.7]} />
            <meshStandardMaterial color="#a83e2c" flatShading />
          </mesh>
        ))}
      </RigidBody>
    );
  }
  if (spec.shape === "foam" || spec.shape === "cloud") {
    return (
      <group position={spec.position}>
        <mesh castShadow>
          <sphereGeometry args={[spec.size[0] / 2, 10, 7]} />
          <meshStandardMaterial color={spec.color} flatShading roughness={0.9} />
        </mesh>
        {[-0.5, 0.5].map((x) => (
          <mesh key={x} position={[x * spec.size[0], -spec.size[1] * 0.1, 0.1]}>
            <sphereGeometry args={[spec.size[0] * 0.32, 8, 6]} />
            <meshStandardMaterial color={spec.color} flatShading />
          </mesh>
        ))}
      </group>
    );
  }
  if (spec.shape === "island") {
    return (
      <RigidBody type="fixed" colliders={false} position={spec.position}>
        <CylinderCollider args={[spec.size[1] / 2, spec.size[0] / 2]} />
        <mesh castShadow userData={{ birreUpPlatform: true }}>
          <cylinderGeometry args={[spec.size[0] / 2, spec.size[0] / 2.4, spec.size[1], 10]} />
          <meshStandardMaterial color={spec.color} flatShading />
        </mesh>
        <mesh position={[0, -spec.size[1] * 0.75, 0]}>
          <coneGeometry args={[spec.size[0] / 2.2, spec.size[1] * 0.9, 10]} />
          <meshStandardMaterial color="#8f7c63" flatShading />
        </mesh>
      </RigidBody>
    );
  }
  if (spec.shape === "temple") {
    return (
      <group position={spec.position}>
        {[-2.4, 0, 2.4].map((x) => (
          <mesh key={x} position={[x, -spec.size[1] / 2 + 1.4, 0]} castShadow>
            <cylinderGeometry args={[0.32, 0.4, 2.8, 10]} />
            <meshStandardMaterial color={spec.color} flatShading />
          </mesh>
        ))}
        <mesh position={[0, spec.size[1] / 2 - 0.5, 0]} castShadow>
          <boxGeometry args={[spec.size[0], 0.5, spec.size[2]]} />
          <meshStandardMaterial color="#b97a12" flatShading />
        </mesh>
      </group>
    );
  }
  if (!spec.solid) {
    return (
      <mesh position={spec.position} castShadow={false} receiveShadow>
        <boxGeometry args={spec.size} />
        <meshStandardMaterial color={spec.color} flatShading roughness={1} />
      </mesh>
    );
  }
  if (spec.shape === "wall") {
    const inward = spec.position[0] < 0 ? 1 : -1;
    return (
      <RigidBody type="fixed" colliders={false} position={spec.position}>
        <CuboidCollider args={[spec.size[0] / 2, spec.size[1] / 2, spec.size[2] / 2]} friction={0.9} />
        <mesh castShadow={false} receiveShadow userData={{ birreUpPlatform: true }}>
          <boxGeometry args={spec.size} />
          <meshStandardMaterial color={spec.color} flatShading roughness={1} />
        </mesh>
        {[-0.4, -0.15, 0.15, 0.4].map((fraction, index) => (
          <mesh key={index} position={[inward * (spec.size[0] / 2 + 0.14), 0, fraction * spec.size[2]]}>
            <boxGeometry args={[0.28, spec.size[1], 0.55]} />
            <meshStandardMaterial color="#b97a12" flatShading />
          </mesh>
        ))}
        {[-12, 0, 12].map((y) =>
          [-0.35, 0, 0.35].map((fraction, index) => (
            <mesh key={`${y}-${index}`} position={[inward * (spec.size[0] / 2 + 0.05), y, fraction * spec.size[2]]}>
              <boxGeometry args={[0.08, 2.4, 3.2]} />
              <meshStandardMaterial color="#bcd3d8" emissive="#f3dfa9" emissiveIntensity={0.2} />
            </mesh>
          )),
        )}
      </RigidBody>
    );
  }
  const windows = spec.shape === "building";
  return (
    <RigidBody type="fixed" colliders={false} position={spec.position}>
      <CuboidCollider args={[spec.size[0] / 2, spec.size[1] / 2, spec.size[2] / 2]} friction={0.9} />
      <mesh castShadow={false} receiveShadow userData={{ birreUpPlatform: true }}>
        <boxGeometry args={spec.size} />
        <meshStandardMaterial color={spec.color} flatShading roughness={1} />
      </mesh>
      {windows
        ? [-0.22, 0.22].map((offset) => (
            <mesh key={offset} position={[offset * spec.size[0], 0.15, spec.size[2] / 2 + 0.02]}>
              <boxGeometry args={[spec.size[0] * 0.22, 0.6, 0.06]} />
              <meshStandardMaterial color="#3f6b46" emissive="#b97a12" emissiveIntensity={0.25} />
            </mesh>
          ))
        : null}
    </RigidBody>
  );
}

function Train({
  spec,
  runtime,
  index,
}: {
  spec: BirreUpHazard;
  runtime: EngineRuntime;
  index: number;
}) {
  const body = useRef<RapierRigidBody>(null);
  const origin = useRef(spec.position);
  const runtimeRef = useRef(runtime);

  useFrame(({ clock }) => {
    const { axis, amplitude, speed, phase } = spec.motion;
    const offset = Math.sin(clock.elapsedTime * speed + phase) * amplitude;
    const base = origin.current;
    const next: [number, number, number] = [base[0], base[1], base[2]];
    next[axis === "x" ? 0 : axis === "y" ? 1 : 2] += offset;
    body.current?.setNextKinematicTranslation({ x: next[0], y: next[1], z: next[2] });
    const state = runtimeRef.current.hazards[index];
    if (state) state.position = { x: next[0], y: next[1], z: next[2] };
  });

  const shape = spec.shape ?? "train";

  return (
    <RigidBody ref={body} type="kinematicPosition" colliders={false} position={spec.position}>
      <CuboidCollider args={[spec.size[0] / 2, spec.size[1] / 2, spec.size[2] / 2]} sensor />
      {shape === "buoy" ? (
        <>
          <mesh castShadow userData={{ birreUpPlatform: true }}>
            <sphereGeometry args={[spec.size[0] / 2, 12, 8]} />
            <meshStandardMaterial color={spec.color} flatShading roughness={0.7} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[spec.size[0] / 2 + 0.02, 0.12, 6, 14]} />
            <meshStandardMaterial color="#fffaf0" flatShading />
          </mesh>
          <mesh position={[0, spec.size[1] / 2 + 0.2, 0]}>
            <cylinderGeometry args={[0.08, 0.08, 0.5, 6]} />
            <meshStandardMaterial color="#33261c" />
          </mesh>
        </>
      ) : shape === "keg" ? (
        <>
          <mesh castShadow rotation={[0, 0, Math.PI / 2]} userData={{ birreUpPlatform: true }}>
            <cylinderGeometry args={[spec.size[1] / 2, spec.size[1] / 2, spec.size[0], 12]} />
            <meshStandardMaterial color={spec.color} flatShading roughness={0.8} />
          </mesh>
          {[-0.4, 0.4].map((x) => (
            <mesh key={x} position={[x * spec.size[0], 0, 0]} rotation={[0, 0, Math.PI / 2]}>
              <torusGeometry args={[spec.size[1] / 2, 0.08, 6, 12]} />
              <meshStandardMaterial color="#33261c" flatShading />
            </mesh>
          ))}
        </>
      ) : shape === "cloud" ? (
        <>
          <mesh castShadow userData={{ birreUpPlatform: true }}>
            <sphereGeometry args={[spec.size[0] / 2, 12, 8]} />
            <meshStandardMaterial color={spec.color} flatShading roughness={0.9} />
          </mesh>
          {[-0.5, 0.5].map((x) => (
            <mesh key={x} position={[x * spec.size[0], -0.2, 0]}>
              <sphereGeometry args={[spec.size[0] * 0.34, 10, 7]} />
              <meshStandardMaterial color={spec.color} flatShading />
            </mesh>
          ))}
        </>
      ) : (
        <>
          <mesh castShadow userData={{ birreUpPlatform: true }}>
            <boxGeometry args={spec.size} />
            <meshStandardMaterial color={spec.color} flatShading roughness={0.7} />
          </mesh>
          {[-1, 1].map((side) =>
            [-2.4, -0.8, 0.8, 2.4].map((x) => (
              <mesh key={`${side}-${x}`} position={[x, 0.25, side * (spec.size[2] / 2 + 0.02)]}>
                <boxGeometry args={[0.95, 0.55, 0.06]} />
                <meshStandardMaterial color="#bcd3d8" emissive="#f3dfa9" emissiveIntensity={0.3} />
              </mesh>
            )),
          )}
          <mesh position={[0, 0.2, spec.size[2] / 2 + 0.03]}>
            <boxGeometry args={[spec.size[0] * 0.85, 0.18, 0.05]} />
            <meshStandardMaterial color="#f3dfa9" />
          </mesh>
        </>
      )}
    </RigidBody>
  );
}

/** Arched station hall, roof beams and platform canopies for Zürich HB. */
function ZurichStation({ startAltitude }: { startAltitude: number }) {
  return (
    <group>
      {[0, 9, 18, 27, 36].map((z) => (
        <mesh key={`arch-${z}`} position={[0, startAltitude + 3, z]} castShadow>
          <torusGeometry args={[13, 0.28, 6, 26, Math.PI]} />
          <meshStandardMaterial color="#d8c3a5" flatShading />
        </mesh>
      ))}
      {[-11, 11].map((x) => (
        <mesh key={`beam-${x}`} position={[x, startAltitude + 16, 18]} castShadow>
          <boxGeometry args={[0.5, 0.5, 44]} />
          <meshStandardMaterial color="#b97a12" flatShading />
        </mesh>
      ))}
      {[8, 20, 32, 44].map((offset, index) => (
        <group key={`canopy-${index}`} position={[0, startAltitude + offset, 2]}>
          <mesh castShadow>
            <boxGeometry args={[14, 0.35, 5]} />
            <meshStandardMaterial color="#efe4cf" flatShading />
          </mesh>
          {[-5, 5].map((x) => (
            <mesh key={x} position={[x, -1.6, 0]}>
              <capsuleGeometry args={[0.12, 3, 3, 6]} />
              <meshStandardMaterial color="#33261c" flatShading />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Shifts sky and fog subtly as the player enters a different zone. */
function Atmosphere({ runtime }: { runtime: EngineRuntime }) {
  const { scene } = useThree();
  const runtimeRef = useRef(runtime);
  const colors = useRef({
    glattbronx: new Color("#a8c6d4"),
    zurich_hb: new Color("#c7d6da"),
    letten: new Color("#a9d3df"),
    oktoberfest: new Color("#e8c9a0"),
    paradiso: new Color("#d9c7ee"),
  });

  useFrame(() => {
    const zoneId = runtimeRef.current.zoneId;
    const target =
      colors.current[
        zoneId === "zurich_hb"
          ? "zurich_hb"
          : zoneId === "letten"
            ? "letten"
            : zoneId === "oktoberfest"
              ? "oktoberfest"
              : zoneId === "paradiso"
                ? "paradiso"
                : "glattbronx"
      ];
    if (scene.background instanceof Color) scene.background.lerp(target, 0.02);
    if (scene.fog instanceof Fog) scene.fog.color.lerp(target, 0.02);
  });

  return null;
}

/** The Limmat below the LETTEN platforms — visual only, falling triggers a respawn. */
function River({ startAltitude }: { startAltitude: number }) {
  return (
    <group position={[0, startAltitude - 2, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[72, 72]} />
        <meshStandardMaterial color="#5b8fa8" roughness={0.35} metalness={0.15} />
      </mesh>
      {[-20, -8, 4, 16].map((z) => (
        <mesh key={z} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, z]}>
          <planeGeometry args={[72, 1.4]} />
          <meshBasicMaterial color="#bcd3d8" transparent opacity={0.4} />
        </mesh>
      ))}
    </group>
  );
}

/** The heaven courtyard: a castle wall with two doors that open on approach. */
function Portal({
  position,
  runtime,
}: {
  position: [number, number, number];
  runtime: EngineRuntime;
}) {
  const runtimeRef = useRef(runtime);
  const leftDoor = useRef<Group>(null);
  const rightDoor = useRef<Group>(null);
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 200;
    const context = canvas.getContext("2d");
    if (context) {
      context.fillStyle = "#fffaf0";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.strokeStyle = "#b97a12";
      context.lineWidth = 12;
      context.strokeRect(6, 6, canvas.width - 12, canvas.height - 12);
      context.fillStyle = "#33261c";
      context.font = "bold 68px Georgia, serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText("Im Talacher 43", canvas.width / 2, canvas.height / 2 + 4);
    }
    return new CanvasTexture(canvas);
  }, []);

  useFrame((_, delta) => {
    if (!runtimeRef.current.portal) {
      runtimeRef.current.portal = { x: position[0], y: position[1], z: position[2] };
      runtimeRef.current.portalDoor = {
        x: position[0],
        y: position[1] - 0.4,
        z: position[2] + 4.8,
      };
    }
    const body = runtimeRef.current.body;
    const distance = body
      ? Math.hypot(
          body.translation().x - position[0],
          body.translation().z - position[2],
        )
      : Infinity;
    const target = distance < 6 ? 1.15 : 0;
    const blend = 1 - Math.exp(-4 * delta);
    if (leftDoor.current) leftDoor.current.rotation.y += (target - leftDoor.current.rotation.y) * blend;
    if (rightDoor.current) rightDoor.current.rotation.y += (-target - rightDoor.current.rotation.y) * blend;
  });

  return (
    <group position={position}>
      <RigidBody
        type="fixed"
        colliders={false}
        position={[0, -3.2, 8]}
      >
        <CuboidCollider args={[4, 0.5, 5]} />
        <mesh castShadow receiveShadow userData={{ birreUpPlatform: true }}>
          <boxGeometry args={[8, 1, 10]} />
          <meshStandardMaterial color="#e6d7bd" flatShading roughness={0.95} />
        </mesh>
      </RigidBody>

      <group position={[0, -0.4, 5.6]}>
        <mesh castShadow>
          <boxGeometry args={[13, 7, 1.4]} />
          <meshStandardMaterial color="#d8c3a5" flatShading />
        </mesh>
        {[-5.5, -3.3, -1.1, 1.1, 3.3, 5.5].map((x) => (
          <mesh key={x} position={[x, 3.7, 0]} castShadow>
            <boxGeometry args={[1.2, 0.9, 1.6]} />
            <meshStandardMaterial color="#c9b391" flatShading />
          </mesh>
        ))}
      </group>

      <group ref={leftDoor} position={[-2.7, -0.4, 4.8]}>
        <mesh position={[1.35, 0, 0]} castShadow>
          <boxGeometry args={[2.7, 5.4, 0.35]} />
          <meshStandardMaterial color="#fffaf0" flatShading roughness={0.7} />
        </mesh>
      </group>
      <group ref={rightDoor} position={[2.7, -0.4, 4.8]}>
        <mesh position={[-1.35, 0, 0]} castShadow>
          <boxGeometry args={[2.7, 5.4, 0.35]} />
          <meshStandardMaterial color="#fffaf0" flatShading roughness={0.7} />
        </mesh>
      </group>

      <pointLight color="#b97a12" intensity={16} distance={18} />
      <mesh position={[-2.8, -2.3, 2]}>
        <boxGeometry args={[0.18, 1.8, 0.18]} />
        <meshStandardMaterial color="#6d5b49" flatShading />
      </mesh>
      <mesh position={[-2.8, -1.4, 1.9]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[3.8, 1.1]} />
        <meshBasicMaterial map={texture} side={DoubleSide} />
      </mesh>
    </group>
  );
}

/** A beer-stein landmark marks the top of the current climb. */
function Summit({ altitude }: { altitude: number }) {
  return (
    <RigidBody type="fixed" colliders={false} position={[0, altitude + 4, 0]}>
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

export function LevelMesh({ level, runtime }: { level: BirreUpLevel; runtime: EngineRuntime }) {
  const hbStart = level.zones.find((zone) => zone.id === "zurich_hb")?.startAltitude ?? 72;
  const lettenStart = level.zones.find((zone) => zone.id === "letten")?.startAltitude ?? 144;
  const topPlatform = level.platforms[level.platforms.length - 1];

  return (
    <group>
      <Atmosphere runtime={runtime} />
      <ZurichStation startAltitude={hbStart} />
      <River startAltitude={lettenStart} />
      <mesh position={[0, -14, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[180, 180]} />
        <meshStandardMaterial color="#8a7a5e" roughness={1} />
      </mesh>
      {level.decor.map((spec) => (
        <DecorMesh key={spec.id} spec={spec} />
      ))}
      {level.platforms.map((spec) => (
        <Platform key={spec.id} spec={spec} />
      ))}
      {level.hazards.map((spec, index) => (
        <Train key={spec.id} spec={spec} runtime={runtime} index={index} />
      ))}
      <Summit altitude={level.topAltitude} />
      {topPlatform ? (
        <Portal
          position={[
            topPlatform.position[0],
            topPlatform.position[1] + 2.8,
            topPlatform.position[2],
          ]}
          runtime={runtime}
        />
      ) : null}
    </group>
  );
}
