import { Audio } from "@remotion/media";
import {
  AbsoluteFill,
  Interactive,
  interpolate,
  staticFile,
  Track,
  useCurrentFrame,
} from "remotion";
import { brand } from "./brand/tokens";
import captions from "./captions/legenda-acao.json";
import { Legendas } from "./captions/Legendas";
import { Celular } from "./scenes/celular/Celular";
import { Chamada } from "./scenes/chamada/Chamada";
import { Direcoes } from "./scenes/direcoes/Direcoes";
import { Escolha } from "./scenes/escolha/Escolha";
import { Gancho } from "./scenes/gancho/Gancho";
import { Passos } from "./scenes/passos/Passos";
import { Preco } from "./scenes/preco/Preco";
import { Flash } from "./triggers/Flash";
import { LeafBurst } from "./triggers/LeafBurst";
import { SpeedLines } from "./triggers/SpeedLines";

// "BrotaSites em ação": 1080x1920, 30 fps, 32 s, no audio.
// A visible pattern break lands on every multiple of 3 s (see REVIEW-remotion.md).
export const BrotaReelAcao = () => {
  const frame = useCurrentFrame();

  return (
    <AbsoluteFill style={{ backgroundColor: brand.paper }}>
      <Interactive.Div
        name="Camera"
        style={{
          position: "absolute",
          inset: 0,
          translate: interpolate(
            frame,
            [178, 180, 182, 184, 186, 188, 718, 720, 722, 724, 726, 728],
            [
              "0px 0px",
              "-22px 12px",
              "18px -10px",
              "-12px 7px",
              "6px -3px",
              "0px 0px",
              "0px 0px",
              "24px -10px",
              "-18px 12px",
              "10px -6px",
              "-5px 3px",
              "0px 0px",
            ],
            { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
          ),
        }}
      >
        <Track name="Scenes">
          <Gancho name="Gancho" durationInFrames={90} />
          <Passos name="Passos" from={90} durationInFrames={360} />
          <Escolha name="Escolha" from={450} durationInFrames={90} />
          <Direcoes name="Direcoes" from={540} durationInFrames={90} />
          <Celular name="Celular" from={630} durationInFrames={90} />
          <Preco name="Preco" from={720} durationInFrames={90} />
          <Chamada name="Chamada" from={810} durationInFrames={150} />
        </Track>
      </Interactive.Div>
      <Track name="Speed lines">
        <SpeedLines
          name="Whip lines 3s"
          from={88}
          durationInFrames={14}
          mode="horizontal"
          count={24}
          seed="whip"
        />
        <SpeedLines
          name="Radial lines 27s"
          from={810}
          durationInFrames={14}
          mode="radial"
          count={28}
          seed="cta"
        />
      </Track>
      <Track name="Leaf bursts">
        <LeafBurst
          name="Leaves 6s"
          from={176}
          durationInFrames={40}
          x={330}
          y={980}
          count={28}
          power={640}
          seed="six"
        />
        <LeafBurst
          name="Leaves 9s"
          from={266}
          durationInFrames={40}
          x={330}
          y={790}
          count={24}
          power={560}
          seed="nine"
        />
        <LeafBurst
          name="Leaves 30s"
          from={896}
          durationInFrames={40}
          x={540}
          y={1040}
          count={34}
          power={720}
          seed="thirty"
        />
      </Track>
      <Track name="Flashes">
        <Flash
          name="Leaf wash flash 12s"
          from={360}
          durationInFrames={9}
          color={brand.leafWash}
        />
        <Flash
          name="Paper flash 24s"
          from={720}
          durationInFrames={9}
          color={brand.paper}
        />
      </Track>
      <Legendas name="Captions" captions={captions} />
      {/* The owner's own voice; the captions are its transcript. */}
      <Audio name="Voice" src={staticFile("audio/voz.m4a")} />
    </AbsoluteFill>
  );
};
