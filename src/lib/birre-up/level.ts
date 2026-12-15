import { BIRRE_UP_LEVEL, BIRRE_UP_ZONE } from "./config";
import type {
  BirreUpCollectible,
  BirreUpDecor,
  BirreUpLevel,
  BirreUpPlatform,
  BirreUpPlatformKind,
} from "./types";

function makeRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const BUILDING_COLORS = ["#c9b391", "#d8c3a5", "#b9a58f", "#e6d7bd"];

/**
 * Deterministic, procedural GLATTBRONX tower: a spiral of rooftops with a
 * few moving and bouncy surprises. No downloaded meshes or textures, which
 * keeps the first load and the PWA cache small.
 */
export function createGlattbronxLevel(): BirreUpLevel {
  const random = makeRandom(BIRRE_UP_LEVEL.seed);
  const platforms: BirreUpPlatform[] = [];
  const collectibles: BirreUpCollectible[] = [];
  const decor: BirreUpDecor[] = [];

  for (let index = 0; index < BIRRE_UP_LEVEL.platformCount; index += 1) {
    const altitude = index * BIRRE_UP_LEVEL.stepHeight;
    const angle = index * 0.78;
    let position: [number, number, number];
    let size: [number, number, number];

    if (index === 0) {
      position = [0, 0.5, 0];
      size = [9, 1, 9];
    } else {
      const radius = 4.2 + (index % 4) * 0.85;
      position = [
        Math.cos(angle) * radius,
        altitude + 0.5,
        Math.sin(angle) * radius,
      ];
      size = [3.5 + random() * 1.6, 0.8, 3.2 + random() * 1.4];
    }

    let kind: BirreUpPlatformKind = "static";
    if (index > 0 && index % 7 === 0) kind = "bouncy";
    else if (index > 0 && index % 4 === 0) kind = "moving";

    const motion =
      kind === "moving"
        ? {
            axis: (index % 8 === 0 ? "x" : "z") as "x" | "z",
            amplitude: 1.1 + random() * 0.7,
            speed: 0.55 + random() * 0.35,
            phase: random() * Math.PI * 2,
          }
        : undefined;

    const color =
      kind === "bouncy"
        ? "#a83e2c"
        : kind === "moving"
          ? "#3f6b46"
          : index % 3 === 0
            ? "#b97a12"
            : "#efe4cf";

    platforms.push({ id: `${BIRRE_UP_ZONE.id}-roof-${index}`, kind, position, size, color, motion });

    if (index > 0 && index % 3 === 0) {
      collectibles.push({
        id: `${BIRRE_UP_ZONE.id}-salsiccia-${index}`,
        position: [position[0], position[1] + 1.35, position[2]],
        phase: random() * Math.PI * 2,
      });
    }

    if (index > 0 && index % 2 === 0) {
      decor.push({
        id: `${BIRRE_UP_ZONE.id}-building-${index}`,
        position: [
          position[0] + Math.cos(angle) * 0.7,
          position[1] - 1.7,
          position[2] + Math.sin(angle) * 0.7,
        ],
        size: [size[0] * 0.8, 2.2, size[2] * 0.8],
        color: BUILDING_COLORS[index % BUILDING_COLORS.length]!,
      });
    }
  }

  return {
    platforms,
    collectibles,
    decor,
    topAltitude: (BIRRE_UP_LEVEL.platformCount - 1) * BIRRE_UP_LEVEL.stepHeight,
  };
}
