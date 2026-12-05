/** Stroke paths of the oil-field line-art (see sketches.tsx). */
export type SketchDef = { viewBox: string; paths: string[]; moving?: { paths: string[]; origin: [number, number] } };

export const SKETCHES = {
  // Beam pumping unit (SRP): base, samson post, crank + counterweight, pitman, walking beam with horsehead, bridle to the wellhead.
  pumpjack: {
    viewBox: "0 0 220 150",
    paths: [
      "M4 140 H214",
      "M70 140 L98 44 L126 140",
      "M82 100 H114",
      "M10 140 V114 H40 V140",
      "M40 124 H56",
      "M56 124 m-16 0 a16 16 0 1 0 32 0 a16 16 0 1 0 -32 0",
      "M186 140 V112 M180 112 H192 M178 124 H194",
    ],
    moving: {
      origin: [98, 44],
      paths: ["M24 44 H178", "M178 34 c 18 0 22 12 22 26 v 8", "M200 68 V112", "M28 44 L56 120", "M18 36 h 16 v 16 h -16 z"],
    },
  },
  // Drilling / workover derrick.
  derrick: {
    viewBox: "0 0 130 230",
    paths: [
      "M18 224 L58 14 M112 224 L72 14 M58 14 H72",
      "M28 172 H102 M36 128 H94 M44 86 H86 M51 50 H79",
      "M28 172 L94 128 M102 172 L36 128 M36 128 L86 86 M94 128 L44 86 M44 86 L79 50 M86 86 L51 50",
      "M8 196 H122 M8 196 V224 M122 196 V224",
      "M65 14 V4 M58 4 H72",
      "M65 20 V150 M60 150 H70 V160 H60 Z",
    ],
  },
  // Wellhead / Christmas tree with its wing valves.
  wellhead: {
    viewBox: "0 0 120 150",
    paths: [
      "M52 144 V20 M68 144 V20 M48 20 H72 M52 10 H68 V20",
      "M40 144 H80 M36 132 H84",
      "M68 70 H104 M52 70 H16",
      "M60 44 m-10 0 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0",
      "M60 100 m-10 0 a10 10 0 1 0 20 0 a10 10 0 1 0 -20 0",
      "M92 70 m-8 0 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0",
      "M28 70 m-8 0 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0",
      "M104 62 V78 M16 62 V78",
    ],
  },
  // Storage tanks with a stair.
  tanks: {
    viewBox: "0 0 240 120",
    paths: [
      "M10 30 V110 M100 30 V110 M10 110 H100",
      "M10 30 a45 10 0 1 0 90 0 a45 10 0 1 0 -90 0",
      "M120 50 V110 M190 50 V110 M120 110 H190",
      "M120 50 a35 8 0 1 0 70 0 a35 8 0 1 0 -70 0",
      "M100 40 L120 70 M100 55 L120 85",
      "M190 90 H234 M210 90 V110 M230 90 V110",
    ],
  },
  // Flow line on supports.
  pipeline: {
    viewBox: "0 0 400 70",
    paths: ["M0 30 H400 M0 40 H400", "M40 40 V66 M30 66 H50", "M140 40 V66 M130 66 H150", "M240 40 V66 M230 66 H250", "M340 40 V66 M330 66 H350", "M190 20 H210 V30 M200 10 V20 M194 10 H206"],
  },
  // ESP string downhole: casing, tubing, pump, intake, protector, motor.
  esp: {
    viewBox: "0 0 60 320",
    paths: [
      "M8 0 V320 M52 0 V320",
      "M26 0 V120 M34 0 V120",
      "M22 120 H38 V184 H22 Z M22 136 H38 M22 152 H38 M22 168 H38",
      "M24 184 H36 V200 H24 Z M24 192 H36",
      "M22 200 H38 V236 H22 Z",
      "M22 236 H38 V300 H22 Z M26 300 L30 312 L34 300",
      "M38 140 C 46 160 46 250 38 270",
    ],
  },
  // Horizontal three-phase separator on saddles, with its inlet and outlets.
  separator: {
    viewBox: "0 0 220 110",
    paths: [
      "M40 20 H180 a30 30 0 0 1 0 60 H40 a30 30 0 0 1 0 -60 Z",
      "M60 80 L52 102 H88 L80 80 M140 80 L132 102 H168 L160 80",
      "M10 34 H22 M10 28 V40",
      "M110 20 V6 M104 6 H116",
      "M190 80 V96 H214",
      "M70 50 H150 M96 34 V66",
    ],
  },
  // Flare stack with its guy wires and flame.
  flare: {
    viewBox: "0 0 90 240",
    paths: [
      "M41 236 V40 M49 236 V40 M41 40 H49",
      "M45 60 L8 236 M45 60 L82 236 M45 140 L20 236 M45 140 L70 236",
      "M30 236 H60",
      "M45 36 C 34 26 40 14 45 4 C 50 14 58 24 45 36 Z",
      "M45 30 C 41 25 43 19 45 14 C 47 19 49 25 45 30",
    ],
  },
  // Valve manifold: header pipe with three gate-valve risers.
  manifold: {
    viewBox: "0 0 240 110",
    paths: [
      "M6 86 H234 M6 96 H234",
      "M50 86 V30 M70 86 V30 M110 86 V30 M130 86 V30 M170 86 V30 M190 86 V30",
      "M44 30 H76 M104 30 H136 M164 30 H196",
      "M60 22 m-10 0 a10 4 0 1 0 20 0 a10 4 0 1 0 -20 0 M60 22 V10",
      "M120 22 m-10 0 a10 4 0 1 0 20 0 a10 4 0 1 0 -20 0 M120 22 V10",
      "M180 22 m-10 0 a10 4 0 1 0 20 0 a10 4 0 1 0 -20 0 M180 22 V10",
      "M30 96 V106 M120 96 V106 M210 96 V106",
    ],
  },
} satisfies Record<string, SketchDef>;

export type SketchName = keyof typeof SKETCHES;
