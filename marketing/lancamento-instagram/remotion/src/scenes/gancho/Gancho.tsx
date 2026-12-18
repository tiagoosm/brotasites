import { Easing, Interactive, interpolate, useCurrentFrame } from "remotion";
import { Logo } from "../../brand/Logo";
import { brand, displayFont } from "../../brand/tokens";

// 0 to 3 s. Hook: "5 passos" lands with an impact zoom, the logo grows its sprout on top.
const GanchoInner = () => {
  const frame = useCurrentFrame();

  return (
    <>
      <Interactive.Div
        name="Leaf wash disc"
        style={{
          position: "absolute",
          left: 90,
          top: 470,
          width: 900,
          height: 900,
          borderRadius: 450,
          backgroundColor: brand.leafWash,
          scale: interpolate(frame, [0, 14, 90], [0.4, 1, 1.08], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: [Easing.spring({ damping: 12 }), Easing.linear],
            output: "perceptual-scale",
          }),
        }}
      />
      <Logo
        name="Logo"
        size={62}
        style={{
          position: "absolute",
          top: 250,
          left: 0,
          width: 1080,
          justifyContent: "center",
        }}
      />
      <Interactive.Div
        name="Big 5"
        style={{
          position: "absolute",
          top: 430,
          left: 0,
          width: 1080,
          textAlign: "center",
          fontFamily: displayFont,
          fontSize: 600,
          lineHeight: 1,
          color: brand.leaf,
          scale: interpolate(frame, [0, 10, 90], [2.8, 1, 1.05], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: [
              Easing.spring({ damping: 9, stiffness: 220 }),
              Easing.linear,
            ],
            output: "perceptual-scale",
          }),
          rotate: interpolate(frame, [0, 10], ["-10deg", "0deg"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.spring({ damping: 9, stiffness: 220 }),
          }),
        }}
      >
        5
      </Interactive.Div>
      <Interactive.Div
        name="Word passos"
        style={{
          position: "absolute",
          top: 1080,
          left: 0,
          width: 1080,
          textAlign: "center",
          fontFamily: displayFont,
          fontSize: 190,
          lineHeight: 1,
          color: brand.ink,
          translate: interpolate(frame, [6, 14], ["1100px 0px", "0px 0px"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(0.23, 1, 0.32, 1),
          }),
          scale: interpolate(frame, [12, 16, 20], [1, 1.12, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            output: "perceptual-scale",
          }),
        }}
      >
        passos
      </Interactive.Div>
    </>
  );
};

export const Gancho = Interactive.create({
  Component: GanchoInner,
  layout: "absolute-fill",
});
