import {
  BIRRE_UP_HB_ZONE,
  BIRRE_UP_LETTEN_ZONE,
  BIRRE_UP_LEVEL,
  BIRRE_UP_OKTOBERFEST_ZONE,
  BIRRE_UP_PARADISO_ZONE,
  BIRRE_UP_ZONE,
  BIRRE_UP_ZONES,
} from "./config";
import type {
  BirreUpCheckpoint,
  BirreUpCollectible,
  BirreUpDecor,
  BirreUpHazard,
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

const SHACK_COLORS = ["#a8977f", "#8f7c63", "#b3a184", "#7d6b55"];

interface ZoneResult {
  platforms: BirreUpPlatform[];
  collectibles: BirreUpCollectible[];
  decor: BirreUpDecor[];
  hazards: BirreUpHazard[];
  checkpoints: BirreUpCheckpoint[];
  topAltitude: number;
}

/** GLATTBRONX: a poor, half-ruined rural outskirts climbing toward the city. */
function buildGlattbronx(random: () => number): ZoneResult {
  const platforms: BirreUpPlatform[] = [];
  const collectibles: BirreUpCollectible[] = [];
  const decor: BirreUpDecor[] = [];
  const hazards: BirreUpHazard[] = [];
  const checkpoints: BirreUpCheckpoint[] = [
    { id: "bronx-start", position: [0, 2.4, 0], altitude: 0 },
  ];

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
      position = [Math.cos(angle) * radius, altitude + 0.5, Math.sin(angle) * radius];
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

    platforms.push({
      id: `${BIRRE_UP_ZONE.id}-roof-${index}`,
      kind,
      position,
      size,
      color:
        kind === "bouncy"
          ? "#a83e2c"
          : kind === "moving"
            ? "#8a7a5e"
            : index % 3 === 0
              ? "#b97a12"
              : "#cbb593",
      motion,
    });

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
        color: SHACK_COLORS[index % SHACK_COLORS.length]!,
        solid: true,
        shape: "shack",
      });
    }

    // Rural outskirts clutter: broken walls, fences, barrels, hay and water tanks.
    if (index > 0 && index % 6 === 0) {
      decor.push({
        id: `${BIRRE_UP_ZONE.id}-ruin-${index}`,
        position: [position[0] - Math.cos(angle) * 2.4, position[1] - 0.9, position[2] - Math.sin(angle) * 2.4],
        size: [2.4, 2.4, 0.7],
        color: "#8f7c63",
        solid: true,
        shape: "ruin",
      });
    }
    if (index > 0 && index % 5 === 0) {
      decor.push({
        id: `${BIRRE_UP_ZONE.id}-fence-${index}`,
        position: [position[0] + Math.cos(angle) * 2.6, position[1] - 0.2, position[2] + Math.sin(angle) * 2.6],
        size: [3.2, 1.2, 0.3],
        color: "#7d6b55",
        shape: "fence",
      });
    }
    if (index > 0 && index % 4 === 0) {
      decor.push({
        id: `${BIRRE_UP_ZONE.id}-barrel-${index}`,
        position: [position[0] - Math.cos(angle) * 1.8, position[1] + 0.1, position[2] + Math.sin(angle) * 1.8],
        size: [0.7, 1.1, 0.7],
        color: "#a83e2c",
        shape: "barrel",
      });
    }
    if (index > 0 && index % 9 === 0) {
      decor.push({
        id: `${BIRRE_UP_ZONE.id}-tank-${index}`,
        position: [position[0] + Math.cos(angle) * 2.2, position[1] + 0.9, position[2] - Math.sin(angle) * 2.2],
        size: [1.3, 1.8, 1.3],
        color: "#6d5b49",
        solid: true,
        shape: "tank",
      });
    }
    if (index > 0 && index % 8 === 0) {
      decor.push({
        id: `${BIRRE_UP_ZONE.id}-hay-${index}`,
        position: [position[0] - Math.cos(angle) * 2.1, position[1] + 0.1, position[2] - Math.sin(angle) * 2.1],
        size: [1.4, 1, 1.1],
        color: "#b97a12",
        shape: "hay",
      });
    }

    if (index === 25) {
      checkpoints.push({
        id: "bronx-top",
        position: [position[0], position[1] + 1, position[2]],
        altitude,
      });
    }
  }

  return {
    platforms,
    collectibles,
    decor,
    hazards,
    checkpoints,
    topAltitude: (BIRRE_UP_LEVEL.platformCount - 1) * BIRRE_UP_LEVEL.stepHeight,
  };
}

/** ZÜRICH HB: station hall, iconic clock, tracks, moving walkways and trains. */
function buildZurichHb(random: () => number, startAltitude: number): ZoneResult {
  const platforms: BirreUpPlatform[] = [];
  const collectibles: BirreUpCollectible[] = [];
  const decor: BirreUpDecor[] = [];
  const hazards: BirreUpHazard[] = [];
  const checkpoints: BirreUpCheckpoint[] = [];

  for (let index = 0; index < BIRRE_UP_HB_ZONE.platformCount; index += 1) {
    const altitude = startAltitude + index * BIRRE_UP_HB_ZONE.stepHeight;
    const angle = index * 0.62 + 2.4;
    const radius = 5.2 + (index % 5) * 0.9;
    const position: [number, number, number] = [
      Math.cos(angle) * radius,
      altitude + 0.5,
      Math.sin(angle) * radius,
    ];
    const size: [number, number, number] = [
      4 + random() * 1.6,
      0.8,
      3.4 + random() * 1.3,
    ];

    let kind: BirreUpPlatformKind = "static";
    if (index > 0 && index % 9 === 0) kind = "rotating";
    else if (index > 0 && index % 7 === 0) kind = "collapsing";
    else if (index > 0 && index % 5 === 0) kind = "slippery";
    else if (index > 0 && index % 3 === 0) kind = "moving";

    const motion =
      kind === "moving" || kind === "rotating"
        ? {
            axis: (index % 6 === 0 ? "x" : "z") as "x" | "z",
            amplitude: 1.5 + random() * 0.8,
            speed: 0.45 + random() * 0.3,
            phase: random() * Math.PI * 2,
          }
        : undefined;

    platforms.push({
      id: `${BIRRE_UP_HB_ZONE.id}-platform-${index}`,
      kind,
      position,
      size,
      color:
        kind === "rotating"
          ? "#b97a12"
          : kind === "collapsing"
            ? "#a83e2c"
            : kind === "slippery"
              ? "#bcd3d8"
              : kind === "moving"
                ? "#3f6b46"
                : index % 2 === 0
                  ? "#efe4cf"
                  : "#c9b391",
      motion,
    });

    if (index > 0 && index % 4 === 0) {
      collectibles.push({
        id: `${BIRRE_UP_HB_ZONE.id}-salsiccia-${index}`,
        position: [position[0], position[1] + 1.4, position[2]],
        phase: random() * Math.PI * 2,
      });
    }

    if (index === 0) {
      checkpoints.push({
        id: "hb-entry",
        position: [position[0], position[1] + 1, position[2]],
        altitude,
      });
    }
    if (index === 20) {
      checkpoints.push({
        id: "hb-upper",
        position: [position[0], position[1] + 1, position[2]],
        altitude,
      });
    }

    if (index > 0 && index % 6 === 0) {
      hazards.push({
        id: `${BIRRE_UP_HB_ZONE.id}-train-${index}`,
        position: [position[0] * 0.55, position[1] + 0.9, position[2] * 0.55],
        size: [7.2, 1.8, 2.6],
        color: index % 12 === 0 ? "#a83e2c" : "#33261c",
        motion: {
          axis: index % 12 === 0 ? "x" : "z",
          amplitude: 6 + random() * 2,
          speed: 0.32 + random() * 0.18,
          phase: random() * Math.PI * 2,
        },
      });
    }

    if (index > 0 && index % 5 === 0) {
      decor.push({
        id: `${BIRRE_UP_HB_ZONE.id}-track-${index}`,
        position: [0, position[1] - 0.35, position[2] * 0.4],
        size: [26, 0.3, 1.8],
        color: "#33261c",
        solid: true,
        shape: "track",
      });
    }
  }

  decor.push(
    {
      id: "hb-hall-left",
      position: [-30, startAltitude + 20, 10],
      size: [1.2, 40, 24],
      color: "#d8c3a5",
      solid: true,
      shape: "wall",
    },
    {
      id: "hb-hall-right",
      position: [30, startAltitude + 20, 10],
      size: [1.2, 40, 24],
      color: "#d8c3a5",
      solid: true,
      shape: "wall",
    },
    {
      id: "hb-clock",
      position: [0, startAltitude + 30, -12],
      size: [4.6, 4.6, 0.6],
      color: "#fffaf0",
      shape: "clock",
    },
    {
      id: "hb-board",
      position: [-9, startAltitude + 18, -11],
      size: [7, 2.6, 0.5],
      color: "#33261c",
      shape: "board",
    },
    {
      id: "hb-sign-lower",
      position: [11, startAltitude + 9, -10],
      size: [4.4, 1.5, 0.4],
      color: "#3f6b46",
      shape: "sign",
    },
    {
      id: "hb-sign-upper",
      position: [-11, startAltitude + 38, -10],
      size: [4.4, 1.5, 0.4],
      color: "#3f6b46",
      shape: "sign",
    },
  );

  return {
    platforms,
    collectibles,
    decor,
    hazards,
    checkpoints,
    topAltitude:
      startAltitude + (BIRRE_UP_HB_ZONE.platformCount - 1) * BIRRE_UP_HB_ZONE.stepHeight,
  };
}

/** LETTEN: the Limmat swimming area, wooden rafts, buoys and diving boards. */
function buildLetten(random: () => number, startAltitude: number): ZoneResult {
  const platforms: BirreUpPlatform[] = [];
  const collectibles: BirreUpCollectible[] = [];
  const decor: BirreUpDecor[] = [];
  const hazards: BirreUpHazard[] = [];
  const checkpoints: BirreUpCheckpoint[] = [];

  for (let index = 0; index < BIRRE_UP_LETTEN_ZONE.platformCount; index += 1) {
    const altitude = startAltitude + index * BIRRE_UP_LETTEN_ZONE.stepHeight;
    const angle = index * 0.7 + 0.9;
    const radius = 4.6 + (index % 5) * 1;
    const position: [number, number, number] = [
      Math.cos(angle) * radius,
      altitude + 0.5,
      Math.sin(angle) * radius,
    ];
    const size: [number, number, number] = [
      3.6 + random() * 1.4,
      0.7,
      3.4 + random() * 1.4,
    ];

    let kind: BirreUpPlatformKind = "static";
    if (index > 0 && index % 4 === 0) kind = "slippery";
    else if (index > 0 && index % 6 === 0) kind = "moving";
    else if (index > 0 && index % 9 === 0) kind = "bouncy";

    const motion =
      kind === "moving"
        ? {
            axis: (index % 8 === 0 ? "x" : "z") as "x" | "z",
            amplitude: 1.8 + random() * 0.9,
            speed: 0.5 + random() * 0.3,
            phase: random() * Math.PI * 2,
          }
        : undefined;

    platforms.push({
      id: `${BIRRE_UP_LETTEN_ZONE.id}-raft-${index}`,
      kind,
      position,
      size,
      color:
        kind === "slippery"
          ? "#9fb8c9"
          : kind === "moving"
            ? "#a83e2c"
            : kind === "bouncy"
              ? "#b97a12"
              : index % 2 === 0
                ? "#cbb593"
                : "#a8977f",
      motion,
    });

    if (index > 0 && index % 3 === 0) {
      collectibles.push({
        id: `${BIRRE_UP_LETTEN_ZONE.id}-salsiccia-${index}`,
        position: [position[0], position[1] + 1.3, position[2]],
        phase: random() * Math.PI * 2,
      });
    }

    if (index === 0) {
      checkpoints.push({
        id: "letten-entry",
        position: [position[0], position[1] + 1, position[2]],
        altitude,
      });
    }
    if (index === 20) {
      checkpoints.push({
        id: "letten-upper",
        position: [position[0], position[1] + 1, position[2]],
        altitude,
      });
    }

    if (index > 0 && index % 5 === 0) {
      decor.push({
        id: `${BIRRE_UP_LETTEN_ZONE.id}-rock-${index}`,
        position: [position[0] + Math.cos(angle) * 2.6, position[1] - 1.4, position[2] + Math.sin(angle) * 2.6],
        size: [1.8, 1.6, 1.5],
        color: "#9a9a8c",
        shape: "rock",
      });
    }
    if (index > 0 && index % 7 === 0) {
      decor.push({
        id: `${BIRRE_UP_LETTEN_ZONE.id}-reed-${index}`,
        position: [position[0] - Math.cos(angle) * 2.4, position[1] - 0.4, position[2] - Math.sin(angle) * 2.4],
        size: [0.9, 1.8, 0.9],
        color: "#3f6b46",
        shape: "reed",
      });
    }
    if (index > 0 && index % 8 === 0) {
      decor.push({
        id: `${BIRRE_UP_LETTEN_ZONE.id}-diving-${index}`,
        position: [position[0] + Math.cos(angle) * 2.2, position[1] + 0.8, position[2] + Math.sin(angle) * 2.2],
        size: [2.6, 0.2, 0.8],
        color: "#cbb593",
        shape: "diving",
      });
    }

    if (index > 0 && index % 6 === 0) {
      hazards.push({
        id: `${BIRRE_UP_LETTEN_ZONE.id}-buoy-${index}`,
        position: [position[0] * 0.6, position[1] + 0.2, position[2] * 0.6],
        size: [1.6, 1.6, 1.6],
        color: "#a83e2c",
        shape: "buoy",
        motion: {
          axis: index % 12 === 0 ? "x" : "z",
          amplitude: 5 + random() * 2,
          speed: 0.4 + random() * 0.2,
          phase: random() * Math.PI * 2,
        },
      });
    }
  }

  return {
    platforms,
    collectibles,
    decor,
    hazards,
    checkpoints,
    topAltitude:
      startAltitude + (BIRRE_UP_LETTEN_ZONE.platformCount - 1) * BIRRE_UP_LETTEN_ZONE.stepHeight,
  };
}

/** OKTOBERFEST: giant mugs, sausages, beer tents, rotating stages and foam. */
function buildOktoberfest(random: () => number, startAltitude: number): ZoneResult {
  const platforms: BirreUpPlatform[] = [];
  const collectibles: BirreUpCollectible[] = [];
  const decor: BirreUpDecor[] = [];
  const hazards: BirreUpHazard[] = [];
  const checkpoints: BirreUpCheckpoint[] = [];

  for (let index = 0; index < BIRRE_UP_OKTOBERFEST_ZONE.platformCount; index += 1) {
    const altitude = startAltitude + index * BIRRE_UP_OKTOBERFEST_ZONE.stepHeight;
    const angle = index * 0.66 + 1.2;
    const radius = 4.8 + (index % 4) * 1.1;
    const position: [number, number, number] = [
      Math.cos(angle) * radius,
      altitude + 0.5,
      Math.sin(angle) * radius,
    ];
    const size: [number, number, number] = [3.8 + random() * 1.3, 0.8, 3.5 + random() * 1.2];

    let kind: BirreUpPlatformKind = "static";
    if (index > 0 && index % 4 === 0) kind = "rotating";
    else if (index > 0 && index % 6 === 0) kind = "bouncy";
    else if (index > 0 && index % 3 === 0) kind = "moving";
    else if (index > 0 && index % 8 === 0) kind = "slippery";

    const motion =
      kind === "moving" || kind === "rotating"
        ? {
            axis: (index % 8 === 0 ? "x" : "z") as "x" | "z",
            amplitude: 1.4 + random() * 0.9,
            speed: 0.5 + random() * 0.35,
            phase: random() * Math.PI * 2,
          }
        : undefined;

    platforms.push({
      id: `${BIRRE_UP_OKTOBERFEST_ZONE.id}-stage-${index}`,
      kind,
      position,
      size,
      color:
        kind === "rotating"
          ? "#b97a12"
          : kind === "bouncy"
            ? "#fffaf0"
            : kind === "moving"
              ? "#a83e2c"
              : kind === "slippery"
                ? "#c9b391"
                : "#f3dfa9",
      motion,
    });

    if (index > 0 && index % 3 === 0) {
      collectibles.push({
        id: `${BIRRE_UP_OKTOBERFEST_ZONE.id}-salsiccia-${index}`,
        position: [position[0], position[1] + 1.35, position[2]],
        phase: random() * Math.PI * 2,
      });
    }

    if (index === 0 || index === 20) {
      checkpoints.push({
        id: `oktoberfest-${index}`,
        position: [position[0], position[1] + 1, position[2]],
        altitude,
      });
    }

    if (index > 0 && index % 4 === 0) {
      decor.push({
        id: `${BIRRE_UP_OKTOBERFEST_ZONE.id}-mug-${index}`,
        position: [position[0] + Math.cos(angle) * 2.6, position[1] + 0.9, position[2] + Math.sin(angle) * 2.6],
        size: [1.6, 2.4, 1.6],
        color: "#f3dfa9",
        shape: "mug",
      });
    }
    if (index > 0 && index % 5 === 0) {
      decor.push({
        id: `${BIRRE_UP_OKTOBERFEST_ZONE.id}-sausage-${index}`,
        position: [position[0] - Math.cos(angle) * 2.2, position[1] + 0.6, position[2] - Math.sin(angle) * 2.2],
        size: [1.8, 0.8, 0.8],
        color: "#a3542f",
        shape: "sausage",
      });
    }
    if (index > 0 && index % 6 === 0) {
      decor.push({
        id: `${BIRRE_UP_OKTOBERFEST_ZONE.id}-tent-${index}`,
        position: [position[0], position[1] - 1.8, position[2]],
        size: [5, 2.6, 4],
        color: "#efe4cf",
        shape: "tent",
        solid: true,
      });
    }
    if (index > 0 && index % 9 === 0) {
      decor.push({
        id: `${BIRRE_UP_OKTOBERFEST_ZONE.id}-foam-${index}`,
        position: [position[0] + Math.cos(angle) * 2.2, position[1] + 0.2, position[2] - Math.sin(angle) * 2.2],
        size: [1.6, 1.2, 1.6],
        color: "#fffaf0",
        shape: "foam",
      });
    }

    if (index > 0 && index % 7 === 0) {
      hazards.push({
        id: `${BIRRE_UP_OKTOBERFEST_ZONE.id}-keg-${index}`,
        position: [position[0] * 0.6, position[1] + 0.4, position[2] * 0.6],
        size: [2, 2, 2],
        color: "#8f7c63",
        shape: "keg",
        motion: {
          axis: index % 14 === 0 ? "x" : "z",
          amplitude: 5 + random() * 2,
          speed: 0.4 + random() * 0.25,
          phase: random() * Math.PI * 2,
        },
      });
    }
  }

  return {
    platforms,
    collectibles,
    decor,
    hazards,
    checkpoints,
    topAltitude:
      startAltitude + (BIRRE_UP_OKTOBERFEST_ZONE.platformCount - 1) * BIRRE_UP_OKTOBERFEST_ZONE.stepHeight,
  };
}

/** PARADISO: golden islands, clouds and heavenly architecture. */
function buildParadiso(random: () => number, startAltitude: number): ZoneResult {
  const platforms: BirreUpPlatform[] = [];
  const collectibles: BirreUpCollectible[] = [];
  const decor: BirreUpDecor[] = [];
  const hazards: BirreUpHazard[] = [];
  const checkpoints: BirreUpCheckpoint[] = [];

  for (let index = 0; index < BIRRE_UP_PARADISO_ZONE.platformCount; index += 1) {
    const altitude = startAltitude + index * BIRRE_UP_PARADISO_ZONE.stepHeight;
    const angle = index * 0.74 + 2.1;
    const radius = 5 + (index % 5) * 1.2;
    const position: [number, number, number] = [
      Math.cos(angle) * radius,
      altitude + 0.5,
      Math.sin(angle) * radius,
    ];
    const size: [number, number, number] = [3.4 + random() * 1.2, 0.8, 3.2 + random() * 1.2];

    let kind: BirreUpPlatformKind = "static";
    if (index > 0 && index % 3 === 0) kind = "moving";
    else if (index > 0 && index % 5 === 0) kind = "rotating";
    else if (index > 0 && index % 7 === 0) kind = "bouncy";

    const motion =
      kind === "moving" || kind === "rotating"
        ? {
            axis: (index % 6 === 0 ? "x" : "z") as "x" | "z",
            amplitude: 2 + random() * 1.2,
            speed: 0.4 + random() * 0.3,
            phase: random() * Math.PI * 2,
          }
        : undefined;

    platforms.push({
      id: `${BIRRE_UP_PARADISO_ZONE.id}-island-${index}`,
      kind,
      position,
      size,
      color:
        kind === "moving"
          ? "#fffaf0"
          : kind === "rotating"
            ? "#b97a12"
            : kind === "bouncy"
              ? "#f3dfa9"
              : "#e8ca70",
      motion,
    });

    if (index > 0 && index % 3 === 0) {
      collectibles.push({
        id: `${BIRRE_UP_PARADISO_ZONE.id}-salsiccia-${index}`,
        position: [position[0], position[1] + 1.4, position[2]],
        phase: random() * Math.PI * 2,
      });
    }

    if (index === 0 || index === 20) {
      checkpoints.push({
        id: `paradiso-${index}`,
        position: [position[0], position[1] + 1, position[2]],
        altitude,
      });
    }

    if (index > 0 && index % 3 === 0) {
      decor.push({
        id: `${BIRRE_UP_PARADISO_ZONE.id}-cloud-${index}`,
        position: [position[0] + Math.cos(angle) * 2.8, position[1] + 1.2, position[2] + Math.sin(angle) * 2.8],
        size: [2.4, 1.4, 2.2],
        color: "#fffaf0",
        shape: "cloud",
      });
    }
    if (index > 0 && index % 5 === 0) {
      decor.push({
        id: `${BIRRE_UP_PARADISO_ZONE.id}-island-${index}`,
        position: [position[0] - Math.cos(angle) * 2.4, position[1] - 2, position[2] - Math.sin(angle) * 2.4],
        size: [2, 2.6, 2],
        color: "#c9b391",
        shape: "island",
        solid: true,
      });
    }
    if (index > 0 && index % 10 === 0) {
      decor.push({
        id: `${BIRRE_UP_PARADISO_ZONE.id}-temple-${index}`,
        position: [0, position[1] + 2, -10],
        size: [7, 4, 2],
        color: "#f3dfa9",
        shape: "temple",
      });
    }

    if (index > 0 && index % 9 === 0) {
      hazards.push({
        id: `${BIRRE_UP_PARADISO_ZONE.id}-cloud-${index}`,
        position: [position[0] * 0.6, position[1] + 0.6, position[2] * 0.6],
        size: [3, 1.6, 3],
        color: "#fffaf0",
        shape: "cloud",
        motion: {
          axis: index % 18 === 0 ? "x" : "z",
          amplitude: 5 + random() * 2,
          speed: 0.3 + random() * 0.2,
          phase: random() * Math.PI * 2,
        },
      });
    }
  }

  return {
    platforms,
    collectibles,
    decor,
    hazards,
    checkpoints,
    topAltitude:
      startAltitude + (BIRRE_UP_PARADISO_ZONE.platformCount - 1) * BIRRE_UP_PARADISO_ZONE.stepHeight,
  };
}

/** All zones share one continuous vertical climb. */
export function createBirreUpLevel(): BirreUpLevel {
  const random = makeRandom(BIRRE_UP_LEVEL.seed);
  const bronx = buildGlattbronx(random);
  const hb = buildZurichHb(random, BIRRE_UP_HB_ZONE.startAltitude);
  const letten = buildLetten(random, BIRRE_UP_LETTEN_ZONE.startAltitude);
  const oktoberfest = buildOktoberfest(random, BIRRE_UP_OKTOBERFEST_ZONE.startAltitude);
  const paradiso = buildParadiso(random, BIRRE_UP_PARADISO_ZONE.startAltitude);

  return {
    platforms: [
      ...bronx.platforms,
      ...hb.platforms,
      ...letten.platforms,
      ...oktoberfest.platforms,
      ...paradiso.platforms,
    ],
    collectibles: [
      ...bronx.collectibles,
      ...hb.collectibles,
      ...letten.collectibles,
      ...oktoberfest.collectibles,
      ...paradiso.collectibles,
    ],
    decor: [...bronx.decor, ...hb.decor, ...letten.decor, ...oktoberfest.decor, ...paradiso.decor],
    hazards: [
      ...bronx.hazards,
      ...hb.hazards,
      ...letten.hazards,
      ...oktoberfest.hazards,
      ...paradiso.hazards,
    ],
    checkpoints: [
      ...bronx.checkpoints,
      ...hb.checkpoints,
      ...letten.checkpoints,
      ...oktoberfest.checkpoints,
      ...paradiso.checkpoints,
    ],
    zones: [...BIRRE_UP_ZONES],
    topAltitude: paradiso.topAltitude,
  };
}
