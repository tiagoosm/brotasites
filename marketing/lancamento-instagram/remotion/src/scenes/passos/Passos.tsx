import {
  Easing,
  Interactive,
  interpolate,
  Track,
  useCurrentFrame,
} from "remotion";
import { Label } from "../../brand/Label";
import { StepStem } from "../../brand/StepStem";
import { StepCard } from "./StepCard";
import { StepCounter } from "./StepCounter";

// 3 to 15 s. The 5 steps, one every 2.4 s (72 frames), while one stem climbs the left edge
// and opens a leaf per step (P11, P04, P21).
const PassosInner = () => {
  const frame = useCurrentFrame();

  return (
    <>
      <Track name="Step cards">
        <StepCard
          name="Passo 1"
          durationInFrames={72}
          src="img/passo-1.png"
          cropHeight={950}
          entrance="whip"
          reframeAt={-1}
        />
        <StepCard
          name="Passo 2"
          from={72}
          durationInFrames={72}
          src="img/passo-2.png"
          cropHeight={950}
          entrance="punch"
          reframeAt={-1}
        />
        <StepCard
          name="Passo 3"
          from={144}
          durationInFrames={72}
          src="img/passo-3.png"
          cropHeight={950}
          entrance="punch"
          reframeAt={-1}
        />
        <StepCard
          name="Passo 4"
          from={216}
          durationInFrames={72}
          src="img/passo-4.png"
          cropHeight={950}
          entrance="punch"
          reframeAt={54}
        />
        <StepCard
          name="Passo 5"
          from={288}
          durationInFrames={72}
          src="img/passo-5.png"
          cropHeight={950}
          entrance="punch"
          reframeAt={-1}
        />
      </Track>
      <StepStem name="Step stem" stepFrames={72} />
      <StepCounter
        name="Step counter"
        stepFrames={72}
        style={{
          position: "absolute",
          top: 236,
          left: 540,
          translate: "-50% 0px",
          rotate: interpolate(frame, [176, 192], ["0deg", "360deg"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(0.77, 0, 0.175, 1),
          }),
          scale: interpolate(
            frame,
            [0, 8, 176, 184, 192],
            [0.6, 1, 1, 1.45, 1],
            {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
              easing: [
                Easing.spring({ damping: 10 }),
                Easing.linear,
                Easing.bezier(0.23, 1, 0.32, 1),
                Easing.spring({ damping: 10 }),
              ],
              output: "perceptual-scale",
            },
          ),
        }}
      />
      <Label
        name="Illustration label"
        style={{
          position: "absolute",
          top: 1268,
          left: 540,
          translate: "-50% 0px",
        }}
      >
        Ilustração da página do BrotaSites
      </Label>
    </>
  );
};

export const Passos = Interactive.create({
  Component: PassosInner,
  layout: "absolute-fill",
});
