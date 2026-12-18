import { getLength, getPointAtLength } from "@remotion/paths";
import type React from "react";
import {
  Easing,
  Interactive,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { brand } from "./tokens";

// The big broto of the steps scene: it grows out of the ground in the middle of the screen,
// opens one leaf per step (alternating sides) and, on the last step, opens the BrotaSites
// sprout at the tip with its pollen bud. Procedural: everything is computed per frame from
// `stepFrames`, so the leaves always land on the step changes.

export const STEM_PATH =
  "M 300 1400 C 250 1230, 350 1090, 300 920 S 250 600, 300 420";
const STEM_LENGTH = getLength(STEM_PATH);

/** The y of each step's leaf; the fifth step opens at the tip. */
export const NODE_Y = [1210, 1010, 810, 610] as const;
export const TIP = getPointAtLength(STEM_PATH, STEM_LENGTH) ?? { x: 300, y: 420 };

/** Length along the stem where it crosses a given y (the stem only climbs). */
const lengthAtY = (y: number) => {
  let best = 0;
  let bestDistance = Infinity;
  for (let at = 0; at <= STEM_LENGTH; at += 2) {
    const point = getPointAtLength(STEM_PATH, at);
    if (!point) continue;
    const distance = Math.abs(point.y - y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = at;
    }
  }
  return best;
};
const NODE_AT = NODE_Y.map(lengthAtY);
export const NODES = NODE_AT.map(
  (at) => getPointAtLength(STEM_PATH, at) ?? { x: 300, y: 0 },
);

// A natural leaf, base at (0, 0), tip at (L, 0); a midrib and two side veins.
const L = 190;
const W = 74;
const LEAF = `M 0 0 C ${L * 0.25} ${-W}, ${L * 0.72} ${-W * 0.95}, ${L} 0 C ${L * 0.7} ${W * 0.55}, ${L * 0.28} ${W * 0.7}, 0 0 Z`;
const RIB = `M 6 0 Q ${L * 0.5} ${-7} ${L - 14} ${-2}`;
const VEINS = `M ${L * 0.3} -3 L ${L * 0.42} ${-W * 0.42} M ${L * 0.55} -5 L ${L * 0.68} ${-W * 0.38}`;

type PlantProps = {
  readonly stepFrames: number;
  readonly style?: React.CSSProperties;
};

const PlantInner: React.FC<PlantProps> = ({ stepFrames, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const step = Math.min(4, Math.floor(frame / stepFrames));
  const inStep = frame - step * stepFrames;
  const target = step === 4 ? STEM_LENGTH : NODE_AT[step] + 26;
  const previous = step === 0 ? 0 : NODE_AT[step - 1] + 26;
  const drawn = interpolate(inStep, [0, 14], [previous, target], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.77, 0, 0.175, 1),
  });
  const sway = Math.sin(frame / 16) * 3;
  const bloom = spring({
    frame: frame - (4 * stepFrames + 12),
    fps,
    config: { damping: 11, stiffness: 150, mass: 0.8 },
  });
  const active =
    step === 4 ? TIP : NODES[step] ?? { x: 300, y: 1000 };
  const glow = spring({
    frame: inStep,
    fps,
    config: { damping: 14, stiffness: 140 },
  });

  return (
    <svg
      viewBox="0 0 1080 1920"
      width={1080}
      height={1920}
      style={{ position: "absolute", inset: 0, overflow: "visible", ...style }}
      aria-hidden
    >
      <defs>
        <linearGradient id="leafFill" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={brand.leafDeep} />
          <stop offset="1" stopColor={brand.leaf} />
        </linearGradient>
        <radialGradient id="nodeGlow">
          <stop offset="0" stopColor={brand.leafWash} stopOpacity={1} />
          <stop offset="1" stopColor={brand.leafWash} stopOpacity={0} />
        </radialGradient>
      </defs>
      {/* The glow follows the leaf that is opening now. */}
      <circle
        cx={active.x + 30}
        cy={active.y - 30}
        r={250 * (0.4 + 0.6 * glow)}
        fill="url(#nodeGlow)"
      />
      {/* Ground: a low mound of soil lines the stem grows from. */}
      <path
        d="M 170 1402 Q 300 1372 430 1402"
        stroke={brand.stem}
        strokeWidth={6}
        strokeLinecap="round"
        fill="none"
        opacity={interpolate(frame, [0, 8], [0, 0.5], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })}
      />
      <path
        d={STEM_PATH}
        stroke={brand.stem}
        strokeWidth={14}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={STEM_LENGTH}
        strokeDashoffset={STEM_LENGTH - drawn}
      />
      <path
        d={STEM_PATH}
        stroke={brand.leaf}
        strokeWidth={4}
        strokeLinecap="round"
        fill="none"
        opacity={0.55}
        transform="translate(-3 0)"
        strokeDasharray={STEM_LENGTH}
        strokeDashoffset={STEM_LENGTH - drawn}
      />
      {NODES.map((node, i) => {
        const open = spring({
          frame: frame - (i * stepFrames + 9),
          fps,
          config: { damping: 9, stiffness: 160, mass: 0.7 },
        });
        // Leaves alternate: right, left, right, left.
        const side = i % 2 === 0 ? 1 : -1;
        const angle = -28 - 50 * (1 - open) + sway * side;
        return (
          <g
            key={NODE_Y[i]}
            transform={`translate(${node.x} ${node.y}) scale(${side} 1) rotate(${angle}) scale(${0.05 + 0.95 * open})`}
            opacity={open > 0.01 ? 1 : 0}
          >
            <path d={LEAF} fill="url(#leafFill)" />
            <path
              d={RIB}
              stroke={brand.leafWash}
              strokeWidth={3}
              strokeLinecap="round"
              fill="none"
              opacity={0.7}
            />
            <path
              d={VEINS}
              stroke={brand.leafWash}
              strokeWidth={2}
              strokeLinecap="round"
              fill="none"
              opacity={0.45}
            />
          </g>
        );
      })}
      {/* Step 5: the BrotaSites sprout (brand.tsx, viewBox 24) opens at the tip. */}
      <g
        transform={`translate(${TIP.x} ${TIP.y + 6}) scale(${(0.05 + 0.95 * bloom) * 11}) rotate(${-18 * (1 - bloom)})`}
        opacity={bloom > 0.01 ? 1 : 0}
      >
        <g transform="translate(-12 -22)">
          <path
            d="M12 13C12 8 8.5 5 3 5c0 5.5 3.5 8 9 8Z"
            fill={brand.leaf}
            transform={`rotate(${sway} 12 13)`}
          />
          <path
            d="M12 11c0-4.5 3-7.5 9-7.5 0 5-3 7.5-9 7.5Z"
            fill={brand.leafDeep}
            transform={`rotate(${-sway} 12 11)`}
          />
          <circle cx={12} cy={10.6} r={1.4} fill={brand.pollen} />
        </g>
      </g>
    </svg>
  );
};

export const Plant = Interactive.create({
  Component: PlantInner,
  layout: "none",
  schema: {
    stepFrames: {
      type: "number",
      hiddenFromList: false,
      default: 72,
      min: 10,
      step: 1,
      description: "Frames per step",
    },
  },
});
