import type React from "react";
import {
  Easing,
  Interactive,
  interpolate,
  useCurrentFrame,
} from "remotion";
import { brand, displayFont, textFont } from "../../brand/tokens";

type StepNameProps = {
  readonly number: number;
  readonly title: string;
  readonly stepFrames: number;
  readonly style?: React.CSSProperties;
};

// A step's name beside its leaf: it slides in with the leaf, stays strong for its step,
// then steps back so the next one leads.
const StepNameInner: React.FC<StepNameProps> = ({
  number,
  title,
  stepFrames,
  style,
}) => {
  const frame = useCurrentFrame();
  return (
    <div
      style={{
        width: 500,
        opacity: interpolate(
          frame,
          [0, 5, stepFrames - 6, stepFrames + 2],
          [0, 1, 1, 0.32],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        ),
        translate: interpolate(frame, [0, 10], ["-60px 0px", "0px 0px"], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.bezier(0.23, 1, 0.32, 1),
        }),
        filter: `blur(${interpolate(frame, [0, 6], [10, 0], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })}px)`,
        ...style,
      }}
    >
      <div
        style={{
          fontFamily: textFont,
          fontWeight: 700,
          fontSize: 42,
          lineHeight: 1,
          color: brand.leaf,
          marginBottom: 8,
        }}
      >
        {number}
      </div>
      <div
        style={{
          fontFamily: displayFont,
          fontSize: 66,
          lineHeight: 1.02,
          color: brand.ink,
        }}
      >
        {title}
      </div>
    </div>
  );
};

export const StepName = Interactive.create({
  Component: StepNameInner,
  layout: "none",
  schema: {
    number: {
      type: "number",
      hiddenFromList: false,
      default: 1,
      min: 1,
      max: 5,
      step: 1,
      description: "Step number",
    },
    title: { type: "string", default: "Seu negócio", description: "Step name" },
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
