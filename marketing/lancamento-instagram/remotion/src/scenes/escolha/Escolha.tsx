import {
  Easing,
  Img,
  Interactive,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { Label } from "../../brand/Label";
import { Sprout } from "../../brand/Sprout";
import { brand, safe } from "../../brand/tokens";
import { LeafBurst } from "../../triggers/LeafBurst";

// 15 to 18 s. The full sprout grows in the middle of the screen, bursts into leaves, and the
// "Escolha entre 3 visuais" illustration lands (P02, P21).
const EscolhaInner = () => {
  const frame = useCurrentFrame();

  return (
    <>
      <Sprout
        name="Big sprout"
        from={-14}
        durationInFrames={44}
        size={460}
        color={brand.leaf}
        style={{
          position: "absolute",
          left: 310,
          top: 560,
          scale: interpolate(frame, [0, 22, 28], [0.7, 1, 1.25], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: [
              Easing.bezier(0.23, 1, 0.32, 1),
              Easing.bezier(0.77, 0, 0.175, 1),
            ],
            output: "perceptual-scale",
          }),
          opacity: interpolate(frame, [24, 29], [1, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      />
      <LeafBurst
        name="Sprout burst"
        from={24}
        durationInFrames={36}
        x={540}
        y={800}
        count={26}
        power={620}
        seed="escolha"
      />
      <Interactive.Div
        name="Choice card"
        style={{
          position: "absolute",
          left: safe.left,
          top: 300,
          width: safe.width,
          height: 919,
          borderRadius: 32,
          overflow: "hidden",
          backgroundColor: "#FFFFFF",
          border: `3px solid ${brand.ink}`,
          boxShadow: "0 16px 0 rgba(20, 36, 27, 0.9)",
          opacity: interpolate(frame, [25, 26], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          scale: interpolate(frame, [25, 35, 90], [1.35, 1, 1.04], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: [
              Easing.spring({ damping: 11, stiffness: 220 }),
              Easing.linear,
            ],
            output: "perceptual-scale",
          }),
        }}
      >
        <Img
          name="Choice illustration"
          src={staticFile("img/escolha.png")}
          style={{
            position: "absolute",
            left: -129,
            top: 0,
            width: 993,
          }}
        />
      </Interactive.Div>
      <Label
        name="Illustration label"
        style={{
          position: "absolute",
          top: 1250,
          left: 540,
          translate: "-50% 0px",
          opacity: interpolate(frame, [25, 26], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        Ilustração da página do BrotaSites
      </Label>
    </>
  );
};

export const Escolha = Interactive.create({
  Component: EscolhaInner,
  layout: "absolute-fill",
});
