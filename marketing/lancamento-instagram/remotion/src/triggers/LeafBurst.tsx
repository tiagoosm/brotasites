import type React from "react";
import {
  Easing,
  Interactive,
  interpolate,
  random,
  useCurrentFrame,
} from "remotion";
import { brand } from "../brand/tokens";

type LeafBurstProps = {
  readonly x: number;
  readonly y: number;
  readonly count: number;
  readonly power: number;
  readonly seed: string;
  readonly style?: React.CSSProperties;
};

const LEAF = "M12 13C12 8 8.5 5 3 5c0 5.5 3.5 8 9 8Z";

// Leaf particles in Leaf and Leaf wash. Procedural: positions come from a seeded random and
// a little gravity, so the burst is the same on every render. Edit x, y, count, power or seed.
const LeafBurstInner: React.FC<LeafBurstProps> = ({
  x,
  y,
  count,
  power,
  seed,
  style,
}) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [0, 34], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.23, 1, 0.32, 1),
  });
  const fade = interpolate(frame, [18, 34], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <svg
      viewBox="0 0 1080 1920"
      width={1080}
      height={1920}
      style={{ position: "absolute", inset: 0, overflow: "visible", ...style }}
      aria-hidden
    >
      {new Array(count).fill(true).map((_, i) => {
        const angle = random(`${seed}-a-${i}`) * Math.PI * 2;
        const speed = (0.35 + random(`${seed}-s-${i}`) * 0.65) * power;
        const size = 2.2 + random(`${seed}-z-${i}`) * 2.6;
        const spin = (random(`${seed}-r-${i}`) - 0.5) * 540;
        const wash = i % 3 === 0;
        const px = x + Math.cos(angle) * speed * t;
        const py = y + Math.sin(angle) * speed * t + 160 * t * t;
        return (
          <g key={i} transform={`translate(${px} ${py})`} opacity={fade}>
            <path
              d={LEAF}
              transform={`rotate(${spin * t + angle * 57}) scale(${size}) translate(-8 -9)`}
              fill={wash ? brand.leafWash : brand.leaf}
              stroke={wash ? brand.leaf : "none"}
              strokeWidth={wash ? 0.6 : 0}
            />
          </g>
        );
      })}
    </svg>
  );
};

export const LeafBurst = Interactive.create({
  Component: LeafBurstInner,
  layout: "none",
  schema: {
    x: {
      type: "number",
      hiddenFromList: false,
      default: 540,
      description: "Origin x",
    },
    y: {
      type: "number",
      hiddenFromList: false,
      default: 960,
      description: "Origin y",
    },
    count: {
      type: "number",
      hiddenFromList: false,
      default: 24,
      min: 1,
      max: 80,
      step: 1,
      description: "Leaves",
    },
    power: {
      type: "number",
      hiddenFromList: false,
      default: 520,
      min: 0,
      max: 2000,
      description: "Spread (px)",
    },
    seed: { type: "string", default: "burst", description: "Random seed" },
  },
});
