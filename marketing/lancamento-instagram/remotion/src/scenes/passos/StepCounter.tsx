import type React from "react";
import { Easing, Interactive, interpolate, useCurrentFrame } from "remotion";
import { brand, textFont } from "../../brand/tokens";

type StepCounterProps = {
  readonly stepFrames: number;
  readonly style?: React.CSSProperties;
};

// "Passo N de 5" (P21). The number flips on every step change. Procedural: N follows the frame.
const StepCounterInner: React.FC<StepCounterProps> = ({
  stepFrames,
  style,
}) => {
  const frame = useCurrentFrame();
  const step = Math.min(5, Math.floor(frame / stepFrames) + 1);
  const inStep = frame - (step - 1) * stepFrames;
  const flip = interpolate(inStep, [0, 7], [90, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.23, 1, 0.32, 1),
  });

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 14,
        fontFamily: textFont,
        fontWeight: 700,
        fontSize: 50,
        lineHeight: 1,
        color: brand.paper,
        backgroundColor: brand.stem,
        borderRadius: 999,
        padding: "18px 34px",
        perspective: 400,
        ...style,
      }}
    >
      <span>Passo</span>
      <span
        style={{
          display: "inline-block",
          minWidth: 34,
          textAlign: "center",
          color: brand.pollen,
          transform: `rotateX(${flip}deg)`,
        }}
      >
        {step}
      </span>
      <span>de 5</span>
    </div>
  );
};

export const StepCounter = Interactive.create({
  Component: StepCounterInner,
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
