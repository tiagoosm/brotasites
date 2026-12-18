import { HtmlInCanvasMotionBlur } from "@remotion/motion-blur";
import { Interactive } from "remotion";
import { Label } from "../../brand/Label";
import { DirectionCard } from "./DirectionCard";

// 18 to 21 s. The 3 directions of Doce Lar Confeitaria (a fictional test business) slam down
// one after the other, with a motion-blur trail on the drop; then the middle one is picked and
// the others step back (P05, P22).
const DirecoesInner = () => {
  return (
    <>
      <HtmlInCanvasMotionBlur
        name="Drop motion blur"
        width={1080}
        height={1920}
        samples={8}
        shutterAngle={270}
      >
        <DirectionCard
          name="Do seu jeito"
          src="img/doce-lar-do-seu-jeito.png"
          title="Do seu jeito"
          width={255}
          picked={false}
          style={{ left: 108, top: 594 }}
        />
        <DirectionCard
          name="Um passo além"
          from={4}
          src="img/doce-lar-um-passo-alem.png"
          title="Um passo além"
          width={330}
          picked
          style={{ left: 375, top: 460 }}
        />
        <DirectionCard
          name="Outro caminho"
          from={8}
          src="img/doce-lar-outro-caminho.png"
          title="Outro caminho"
          width={255}
          picked={false}
          style={{ left: 717, top: 594 }}
        />
      </HtmlInCanvasMotionBlur>
      <Label
        name="Fictional business label"
        style={{
          position: "absolute",
          top: 1160,
          left: 540,
          translate: "-50% 0px",
        }}
      >
        Exemplo: negócio fictício. Fotos de teste.
      </Label>
    </>
  );
};

export const Direcoes = Interactive.create({
  Component: DirecoesInner,
  layout: "absolute-fill",
});
