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

type SproutProps = {
  readonly size: number;
  readonly color: string;
  readonly style?: React.CSSProperties;
};

// The BrotaSites sprout (apps/platform/src/components/brand.tsx, viewBox 24, one stem and two leaves).
// It grows: the stem is drawn with stroke-dashoffset, then each leaf opens on a spring with a slight
// turn, and both keep a 2.5° sway. Procedural: the growth is computed per frame.
const SproutInner: React.FC<SproutProps> = ({ size, color, style }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const stemOffset = interpolate(frame, [0, 10], [11, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.77, 0, 0.175, 1),
  });
  const leftOpen = spring({
    frame: frame - 7,
    fps,
    config: { damping: 11, stiffness: 170, mass: 0.7 },
  });
  const rightOpen = spring({
    frame: frame - 11,
    fps,
    config: { damping: 11, stiffness: 170, mass: 0.7 },
  });
  const sway = Math.sin(frame / 14) * 2.5;

  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      style={{ overflow: "visible", ...style }}
      aria-hidden
    >
      <path
        d="M12 22V11"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeDasharray={11}
        strokeDashoffset={stemOffset}
        fill="none"
      />
      <path
        d="M12 13C12 8 8.5 5 3 5c0 5.5 3.5 8 9 8Z"
        fill={color}
        style={{
          transformBox: "view-box",
          transformOrigin: "12px 13px",
          scale: String(0.1 + 0.9 * leftOpen),
          rotate: `${-32 * (1 - leftOpen) + sway}deg`,
          opacity: leftOpen > 0.01 ? 1 : 0,
        }}
      />
      <path
        d="M12 11c0-4.5 3-7.5 9-7.5 0 5-3 7.5-9 7.5Z"
        fill={color}
        opacity={0.65}
        style={{
          transformBox: "view-box",
          transformOrigin: "12px 11px",
          scale: String(0.1 + 0.9 * rightOpen),
          rotate: `${32 * (1 - rightOpen) - sway}deg`,
          opacity: rightOpen > 0.01 ? 0.65 : 0,
        }}
      />
    </svg>
  );
};

export const Sprout = Interactive.create({
  Component: SproutInner,
  layout: "none",
  schema: {
    size: {
      type: "number",
      hiddenFromList: false,
      default: 120,
      min: 8,
      max: 800,
      description: "Size (px)",
    },
    color: { type: "color", default: brand.leaf, description: "Color" },
  },
});
