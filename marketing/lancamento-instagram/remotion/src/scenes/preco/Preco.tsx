import {
  Easing,
  Img,
  Interactive,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { Label } from "../../brand/Label";
import { brand, displayFont } from "../../brand/tokens";

// 24 to 27 s. "grátis" lands hard, a Pollen stroke underlines it, and the home page line
// "Criar é grátis / Paga só para publicar." shows as proof (P03, P21).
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
        name="Home page proof"
        style={{
          position: "absolute",
          left: 180,
          top: 900,
          width: 720,
          height: 210,
          borderRadius: 28,
          overflow: "hidden",
          border: `3px solid ${brand.ink}`,
          boxShadow: "0 12px 0 rgba(20, 36, 27, 0.9)",
          backgroundColor: "#F7F8F3",
          translate: interpolate(frame, [26, 36], ["0px 1100px", "0px 0px"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(0.23, 1, 0.32, 1),
          }),
        }}
      >
        <Img
          name="Home price line"
          src={staticFile("img/home-top.png")}
          style={{
            position: "absolute",
            width: 1620,
            left: -30,
            top: -2535,
          }}
        />
      </Interactive.Div>
      <Label
        name="Illustration label"
        style={{
          position: "absolute",
          top: 1140,
          left: 540,
          translate: "-50% 0px",
          opacity: interpolate(frame, [30, 33], [0, 1], {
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

export const Preco = Interactive.create({
  Component: PrecoInner,
  layout: "absolute-fill",
});
