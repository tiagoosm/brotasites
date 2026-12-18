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

const STEM_PATH = "M 64 1660 C 24 1420, 104 1170, 64 930 S 24 520, 64 300";
const STEM_LENGTH = getLength(STEM_PATH);
// One leaf per step (steps 1 to 4). Step 5 opens the whole sprout at the tip.
const LEAF_AT = [0.16, 0.36, 0.56, 0.76];
const LEAF_PATH = "M12 13C12 8 8.5 5 3 5c0 5.5 3.5 8 9 8Z";

type StepStemProps = {
  readonly stepFrames: number;
  readonly style?: React.CSSProperties;
};

// The home page stem (docs/platform-design.md, "Home page stem") retold for the video: one stem
// climbs the left edge and opens one leaf per step; on step 5 the tip opens the full sprout.
// Procedural: lengths and leaf springs are computed per frame from `stepFrames`.
const StepStemInner: React.FC<StepStemProps> = ({ stepFrames, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const stepIndex = Math.min(4, Math.floor(frame / stepFrames));
  const inStep = frame - stepIndex * stepFrames;
  const from =
    stepIndex === 0
      ? 0
      : (stepIndex === 4 ? 0.76 : LEAF_AT[stepIndex - 1]) + 0.02;
  const to = stepIndex === 4 ? 1 : LEAF_AT[stepIndex] + 0.02;
  const fraction = interpolate(
    inStep,
    [0, 16],
    [stepIndex === 0 ? 0 : from, to],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.bezier(0.77, 0, 0.175, 1),
    },
  );
  const drawn = fraction * STEM_LENGTH;
  const tip = getPointAtLength(STEM_PATH, STEM_LENGTH) ?? { x: 64, y: 300 };
  const bloom = spring({
    frame: frame - (4 * stepFrames + 14),
    fps,
    config: { damping: 10, stiffness: 160, mass: 0.8 },
  });
  const sway = Math.sin(frame / 14) * 2.5;

  return (
    <svg
      viewBox="0 0 1080 1920"
      width={1080}
      height={1920}
      style={{ position: "absolute", inset: 0, overflow: "visible", ...style }}
      aria-hidden
    >
      <path
        d={STEM_PATH}
        stroke={brand.line}
        strokeWidth={3}
        strokeDasharray="10 12"
        fill="none"
      />
      <path
        d={STEM_PATH}
        stroke={brand.stem}
        strokeWidth={8}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={STEM_LENGTH}
        strokeDashoffset={STEM_LENGTH - drawn}
      />
      {LEAF_AT.map((at, i) => {
        const point = getPointAtLength(STEM_PATH, at * STEM_LENGTH) ?? {
          x: 64,
          y: 300,
        };
        const open = spring({
          frame: frame - (i * stepFrames + 12),
          fps,
          config: { damping: 10, stiffness: 170, mass: 0.7 },
        });
        const side = i % 2 === 0 ? 1 : -1;
        return (
          <g key={at} transform={`translate(${point.x} ${point.y})`}>
            <g
              style={{
                transformBox: "view-box",
                transformOrigin: "0px 0px",
                scale: `${-side * (0.1 + 0.9 * open) * 6} ${(0.1 + 0.9 * open) * 6}`,
                rotate: `${side * (-40 * (1 - open) + sway)}deg`,
                opacity: open > 0.01 ? 1 : 0,
              }}
            >
              <path
                d={LEAF_PATH}
                transform="translate(-12 -13)"
                fill={i % 2 === 0 ? brand.leaf : brand.leafDeep}
              />
            </g>
          </g>
        );
      })}
      <g
        transform={`translate(${tip.x} ${tip.y})`}
        style={{ opacity: bloom > 0.01 ? 1 : 0 }}
      >
        <g
          style={{
            transformBox: "view-box",
            transformOrigin: "0px 0px",
            scale: String((0.1 + 0.9 * bloom) * 7),
            rotate: `${-20 * (1 - bloom)}deg`,
          }}
        >
          <g transform="translate(-12 -22)">
            <path
              d="M12 13C12 8 8.5 5 3 5c0 5.5 3.5 8 9 8Z"
              fill={brand.leaf}
              style={{
                transformBox: "view-box",
                transformOrigin: "12px 13px",
                rotate: `${sway}deg`,
              }}
            />
            <path
              d="M12 11c0-4.5 3-7.5 9-7.5 0 5-3 7.5-9 7.5Z"
              fill={brand.leaf}
              opacity={0.65}
              style={{
                transformBox: "view-box",
                transformOrigin: "12px 11px",
                rotate: `${-sway}deg`,
              }}
            />
            <circle cx={12} cy={10.6} r={1.3} fill={brand.pollen} />
          </g>
        </g>
      </g>
    </svg>
  );
};

export const StepStem = Interactive.create({
  Component: StepStemInner,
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
