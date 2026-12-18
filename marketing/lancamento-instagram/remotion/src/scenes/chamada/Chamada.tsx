import {
  Easing,
  Img,
  Interactive,
  interpolate,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { Label } from "../../brand/Label";
import { Logo } from "../../brand/Logo";
import { brand } from "../../brand/tokens";

// 27 to 32 s. The single call to action: the logo zooms in and grows its sprout, then the real
// "Criar meu site" button from the home page lands and is pressed (P03, P21).
const ChamadaInner = () => {
  const frame = useCurrentFrame();

  return (
    <>
      <Interactive.Div
        name="Leaf wash band"
        style={{
          position: "absolute",
          left: 0,
          top: 330,
          width: 1080,
          height: 360,
          backgroundColor: brand.leafWash,
          scale: interpolate(frame, [0, 10], ["1 0", "1 1"], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
            easing: Easing.bezier(0.23, 1, 0.32, 1),
          }),
        }}
      />
      <Logo
        name="Logo"
        size={108}
        style={{
          position: "absolute",
          top: 440,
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
        name="Create button"
        style={{
          position: "absolute",
          left: 228,
          top: 720,
          width: 624,
          height: 216,
          scale: interpolate(
            frame,
            [10, 20, 88, 92, 98],
            [0.4, 1, 1, 0.94, 1],
            {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
              easing: [
                Easing.spring({ damping: 10, stiffness: 220 }),
                Easing.linear,
                Easing.bezier(0.23, 1, 0.32, 1),
                Easing.spring({ damping: 10 }),
              ],
              output: "perceptual-scale",
            },
          ),
          opacity: interpolate(frame, [10, 12], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        <Img
          name="Criar meu site button"
          src={staticFile("img/botao-criar.png")}
          style={{ width: 624, height: 216, borderRadius: 24 }}
        />
      </Interactive.Div>
      <Label
        name="Illustration label"
        style={{
          position: "absolute",
          top: 975,
          left: 540,
          translate: "-50% 0px",
          opacity: interpolate(frame, [14, 17], [0, 1], {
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

export const Chamada = Interactive.create({
  Component: ChamadaInner,
  layout: "absolute-fill",
});
