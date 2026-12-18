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

// 21 to 24 s. The picked Doce Lar Confeitaria page on a phone-sized card: an impact zoom on entry, then a
// push into the "Chamar no WhatsApp" button with a ring (P07, P19, P22).
const CelularInner = () => {
  const frame = useCurrentFrame();

  return (
    <>
      <Interactive.Div
        name="Phone page"
        style={{
          position: "absolute",
          left: 290,
          top: 356,
          width: 500,
          height: 889,
          borderRadius: 40,
          overflow: "hidden",
          border: `4px solid ${brand.ink}`,
          boxShadow: "0 16px 0 rgba(20, 36, 27, 0.9)",
          backgroundColor: "#FFFFFF",
          transformOrigin: "33% 42%",
          scale: interpolate(frame, [0, 9, 30, 42], [1.6, 1, 1, 1.2], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: [
              Easing.spring({ damping: 10, stiffness: 230 }),
              Easing.linear,
              Easing.bezier(0.77, 0, 0.175, 1),
            ],
            output: "perceptual-scale",
          }),
        }}
      >
        <Img
          name="Doce Lar page"
          src={staticFile("img/doce-lar-celular-pagina.png")}
          style={{ position: "absolute", left: 0, top: 0, width: 500 }}
        />
        <Interactive.Div
          name="WhatsApp ring"
          style={{
            position: "absolute",
            left: 9,
            top: 344,
            width: 293,
            height: 85,
            borderRadius: 999,
            border: `6px solid ${brand.leaf}`,
            scale: interpolate(frame, [42, 50, 58, 66], [0.8, 1.12, 1, 1.1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
              easing: Easing.bezier(0.23, 1, 0.32, 1),
              output: "perceptual-scale",
            }),
            opacity: interpolate(frame, [42, 45], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            }),
          }}
        />
      </Interactive.Div>
      <Interactive.Div
        name="Title"
        style={{
          position: "absolute",
          top: 232,
          left: 540,
          textAlign: "center",
          whiteSpace: "nowrap",
          backgroundColor: brand.paper,
          border: `3px solid ${brand.ink}`,
          borderRadius: 999,
          padding: "14px 36px",
          fontFamily: displayFont,
          fontSize: 62,
          lineHeight: 1.05,
          color: brand.ink,
          translate: interpolate(frame, [2, 10], ["-50% -200px", "-50% 0px"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(0.23, 1, 0.32, 1),
          }),
          opacity: interpolate(frame, [2, 5], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        <span style={{ color: brand.leaf }}>WhatsApp</span> a um toque
      </Interactive.Div>
      <Label
        name="Fictional business label"
        style={{
          position: "absolute",
          top: 1268,
          left: 540,
          translate: "-50% 0px",
        }}
      >
        Exemplo: negócio fictício. Fotos de teste.
      </Label>
    </>
  );
};

export const Celular = Interactive.create({
  Component: CelularInner,
  layout: "absolute-fill",
});
