import { Interactive, Track } from "remotion";
import { NODES, Plant, TIP } from "../../brand/Plant";
import { StepName } from "./StepName";

// 3 to 15 s. The 5 steps, one every 2.4 s (72 frames). One big broto grows out of the ground,
// opens a leaf per step and, on step 5, the BrotaSites sprout at the tip. Each step's name
// appears next to its leaf (P04, P11). No screenshots: the names carry the information.
const PassosInner = () => {
  const STEP = 72;
  const names = [
    "Seu negócio",
    "Marca e sensação",
    "Páginas",
    "Conteúdo",
    "Contato",
  ];
  const ys = [...NODES.map((node) => node.y), TIP.y - 60];

  return (
    <>
      <Plant name="Broto" stepFrames={STEP} />
      <Track name="Step names">
        {names.map((name, i) => (
          <StepName
            key={name}
            name={`Passo ${i + 1}`}
            from={i * STEP + 6}
            durationInFrames={360 - i * STEP - 6}
            number={i + 1}
            title={name}
            stepFrames={STEP}
            style={{ position: "absolute", left: 470, top: ys[i] - 92 }}
          />
        ))}
      </Track>
    </>
  );
};

export const Passos = Interactive.create({
  Component: PassosInner,
  layout: "absolute-fill",
});
