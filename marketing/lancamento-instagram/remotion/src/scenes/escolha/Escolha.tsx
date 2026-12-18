import {
  Easing,
  Interactive,
  interpolate,
  useCurrentFrame,
} from "remotion";
import { Sprout } from "../../brand/Sprout";
import { brand, displayFont, safe } from "../../brand/tokens";
import { LeafBurst } from "../../triggers/LeafBurst";

// 15 to 18 s. The full sprout grows in the middle of the screen, bursts into leaves, and a
// big "3 direções" lands (P02).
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
        name="Number 3"
        style={{
          position: "absolute",
          left: safe.left,
          top: 330,
          width: safe.width,
          textAlign: "center",
          fontFamily: displayFont,
          fontSize: 560,
          lineHeight: 1,
          color: brand.leaf,
          opacity: interpolate(frame, [25, 26], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          scale: interpolate(frame, [25, 35, 90], [2.4, 1, 1.05], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: [
              Easing.spring({ damping: 10, stiffness: 220 }),
              Easing.linear,
            ],
            output: "perceptual-scale",
          }),
        }}
      >
        3
      </Interactive.Div>
      <Interactive.Div
        name="Word direcoes"
        style={{
          position: "absolute",
          left: safe.left,
          top: 930,
          width: safe.width,
          textAlign: "center",
          fontFamily: displayFont,
          fontSize: 120,
          lineHeight: 1,
          color: brand.ink,
          opacity: interpolate(frame, [31, 35], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          translate: interpolate(frame, [31, 41], ["0px 90px", "0px 0px"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(0.23, 1, 0.32, 1),
          }),
        }}
      >
        direções
      </Interactive.Div>
    </>
  );
};

export const Escolha = Interactive.create({
  Component: EscolhaInner,
  layout: "absolute-fill",
});
