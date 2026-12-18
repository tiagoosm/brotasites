import {
  Easing,
  Interactive,
  interpolate,
  useCurrentFrame,
} from "remotion";
import { Logo } from "../../brand/Logo";
import { brand, displayFont, textFont } from "../../brand/tokens";

// 27 to 32 s. The single call to action: the logo zooms in and grows its sprout, "Gere seu
// site agora" lands, then "link na bio" is underlined in Pollen and punches on 30 s (P03).
const ChamadaInner = () => {
  const frame = useCurrentFrame();

  return (
    <>
      <Interactive.Div
        name="Leaf wash disc"
        style={{
          position: "absolute",
          left: 90,
          top: 380,
          width: 900,
          height: 900,
          borderRadius: 450,
          backgroundColor: brand.leafWash,
          scale: interpolate(frame, [0, 14, 150], [0.4, 1, 1.08], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: [Easing.spring({ damping: 12 }), Easing.linear],
            output: "perceptual-scale",
          }),
        }}
      />
      <Logo
        name="Logo"
        size={96}
        style={{
          position: "absolute",
          top: 330,
          left: 0,
          width: 1080,
          justifyContent: "center",
          scale: interpolate(frame, [0, 10], [3.4, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.spring({ damping: 11, stiffness: 200 }),
            output: "perceptual-scale",
          }),
        }}
      />
      <Interactive.Div
        name="Headline"
        style={{
          position: "absolute",
          top: 600,
          left: 108,
          width: 864,
          textAlign: "center",
          fontFamily: displayFont,
          fontSize: 132,
          lineHeight: 1.02,
          color: brand.ink,
          opacity: interpolate(frame, [12, 15], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          scale: interpolate(frame, [12, 22], [1.5, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.spring({ damping: 11, stiffness: 220 }),
            output: "perceptual-scale",
          }),
        }}
      >
        Gere seu site agora
      </Interactive.Div>
      <Interactive.Div
        name="Link na bio"
        style={{
          position: "absolute",
          top: 1000,
          left: 108,
          width: 864,
          textAlign: "center",
          fontFamily: textFont,
          fontWeight: 700,
          fontSize: 76,
          lineHeight: 1,
          color: brand.leaf,
          opacity: interpolate(frame, [30, 34], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
          translate: interpolate(frame, [30, 40], ["0px 60px", "0px 0px"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(0.23, 1, 0.32, 1),
          }),
          scale: interpolate(frame, [88, 92, 100], [1, 1.14, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: [
              Easing.bezier(0.23, 1, 0.32, 1),
              Easing.spring({ damping: 10 }),
            ],
            output: "perceptual-scale",
          }),
        }}
      >
        link na bio
      </Interactive.Div>
      <Interactive.Svg
        name="Pollen underline"
        viewBox="0 0 480 50"
        width={480}
        height={50}
        style={{
          position: "absolute",
          left: 300,
          top: 1090,
          overflow: "visible",
        }}
      >
        <Interactive.Path
          name="Underline stroke"
          d="M 10 30 C 140 8, 320 8, 470 24"
          stroke={brand.pollen}
          strokeWidth={16}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={480}
          strokeDashoffset={interpolate(frame, [44, 60], [480, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(0.23, 1, 0.32, 1),
          })}
        />
      </Interactive.Svg>
    </>
  );
};

export const Chamada = Interactive.create({
  Component: ChamadaInner,
  layout: "absolute-fill",
});
