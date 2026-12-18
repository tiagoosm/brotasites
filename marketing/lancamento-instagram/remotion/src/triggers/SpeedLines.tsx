import type React from "react";
import {
  Easing,
  Interactive,
  interpolate,
  random,
  useCurrentFrame,
} from "remotion";
import { brand } from "../brand/tokens";

type SpeedLinesProps = {
  readonly mode: "radial" | "horizontal";
  readonly count: number;
  readonly seed: string;
  readonly style?: React.CSSProperties;
};

// Speed lines in Stem and Leaf. Radial lines rush out from the centre; horizontal lines
// streak right to left behind a whip cut. Procedural: lines come from a seeded random.
const SpeedLinesInner: React.FC<SpeedLinesProps> = ({
  mode,
  count,
  seed,
  style,
}) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [0, 12], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.23, 1, 0.32, 1),
  });
  const fade = interpolate(frame, [6, 13], [1, 0], {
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
        const r = random(`${seed}-${i}`);
        const r2 = random(`${seed}-b-${i}`);
        const color = i % 2 === 0 ? brand.stem : brand.leaf;
        if (mode === "radial") {
          const angle = (i / count) * Math.PI * 2 + r * 0.2;
          const start = 260 + r2 * 200 + t * 520;
          const len = 120 + r * 220;
          const x1 = 540 + Math.cos(angle) * start;
          const y1 = 960 + Math.sin(angle) * start;
          const x2 = 540 + Math.cos(angle) * (start + len);
          const y2 = 960 + Math.sin(angle) * (start + len);
          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={color}
              strokeWidth={4 + r2 * 6}
              strokeLinecap="round"
              opacity={fade}
            />
          );
        }
        const y = 300 + r * 1300;
        const len = 220 + r2 * 420;
        const x = 1300 - t * (1700 + r * 400);
        return (
          <line
            key={i}
            x1={x}
            y1={y}
            x2={x + len}
            y2={y}
            stroke={color}
            strokeWidth={3 + r2 * 7}
            strokeLinecap="round"
            opacity={fade * 0.9}
          />
        );
      })}
    </svg>
  );
};

export const SpeedLines = Interactive.create({
  Component: SpeedLinesInner,
  layout: "none",
  schema: {
    mode: {
      type: "enum",
      default: "radial",
      description: "Direction",
      variants: { radial: {}, horizontal: {} },
    },
    count: {
      type: "number",
      hiddenFromList: false,
      default: 22,
      min: 1,
      max: 80,
      step: 1,
      description: "Lines",
    },
    seed: { type: "string", default: "lines", description: "Random seed" },
  },
});
