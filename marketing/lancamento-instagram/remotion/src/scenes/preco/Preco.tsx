import {
  Easing,
  Interactive,
  interpolate,
  useCurrentFrame,
} from "remotion";
import { brand, displayFont } from "../../brand/tokens";

// 24 to 27 s. "grátis" lands hard, a Pollen stroke underlines it, then "Você só paga para
// publicar." rises in (P03).
const PrecoInner = () => {
  const frame = useCurrentFrame();

  return (
    <>
      <Interactive.Div
        name="Criar e"
        style={{
          position: "absolute",
          top: 300,
          left: 108,
          width: 864,
          textAlign: "center",
          fontFamily: displayFont,
          fontSize: 120,
          lineHeight: 1,
          color: brand.ink,
          opacity: interpolate(frame, [0, 3], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        Criar é
      </Interactive.Div>
      <Interactive.Div
        name="Word gratis"
        style={{
          position: "absolute",
          top: 440,
          left: 108,
          width: 864,
          textAlign: "center",
          fontFamily: displayFont,
          fontSize: 250,
          lineHeight: 1.1,
          color: brand.leaf,
          scale: interpolate(frame, [0, 8, 90], [3.2, 1, 1.06], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: [
              Easing.spring({ damping: 9, stiffness: 240 }),
              Easing.linear,
            ],
            output: "perceptual-scale",
          }),
          rotate: interpolate(frame, [0, 8], ["8deg", "-2deg"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.spring({ damping: 9, stiffness: 240 }),
          }),
          opacity: 1,
        }}
      >
        grátis
      </Interactive.Div>
      <Interactive.Svg
        name="Pollen underline"
        viewBox="0 0 700 60"
        width={700}
        height={60}
        style={{
          position: "absolute",
          left: 190,
          top: 745,
          overflow: "visible",
        }}
      >
        <Interactive.Path
          name="Underline stroke"
          d="M 10 40 C 180 10, 420 10, 690 30"
          stroke={brand.pollen}
          strokeWidth={22}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={700}
          strokeDashoffset={interpolate(frame, [12, 24], [700, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(0.23, 1, 0.32, 1),
          })}
        />
      </Interactive.Svg>
      <Interactive.Div
        name="Pay to publish"
        style={{
          position: "absolute",
          top: 880,
          left: 108,
          width: 864,
          textAlign: "center",
          fontFamily: displayFont,
          fontSize: 76,
          lineHeight: 1.1,
          color: brand.ink,
          opacity: interpolate(frame, [40, 46], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          translate: interpolate(frame, [40, 52], ["0px 80px", "0px 0px"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(0.23, 1, 0.32, 1),
          }),
        }}
      >
        Você só paga para publicar.
      </Interactive.Div>
    </>
  );
};

export const Preco = Interactive.create({
  Component: PrecoInner,
  layout: "absolute-fill",
});
