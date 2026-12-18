import type React from "react";
import {
  AbsoluteFill,
  Interactive,
  interpolate,
  useCurrentFrame,
} from "remotion";
import { brand } from "../brand/tokens";

type FlashProps = {
  readonly color: string;
  readonly style?: React.CSSProperties;
};

// One short flash in Leaf wash or Paper: up for 2 frames, gone after 8 (0.27 s).
// The video holds at most one flash every 2 seconds, far under the 3 per second of WCAG 2.3.1.
const FlashInner: React.FC<FlashProps> = ({ color, style }) => {
  const frame = useCurrentFrame();
  return (
    <AbsoluteFill
      style={{
        backgroundColor: color,
        opacity: interpolate(frame, [0, 2, 8], [0.85, 0.85, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }),
        ...style,
      }}
    />
  );
};

export const Flash = Interactive.create({
  Component: FlashInner,
  layout: "none",
  schema: {
    color: {
      type: "color",
      default: brand.leafWash,
      description: "Flash color",
    },
  },
});
