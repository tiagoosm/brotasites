import { Composition, Folder } from "remotion";
import { BrotaReelAcao } from "./BrotaReelAcao";
import { BrotaReelPorta, DURACAO } from "./porta/BrotaReelPorta";
import {
  BrotaReelNotebook,
  DURACAO as DURACAO_NOTEBOOK,
} from "./notebook/BrotaReelNotebook";
import { Passos } from "./scenes/passos/Passos";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="BrotaReelAcao"
        component={BrotaReelAcao}
        durationInFrames={960}
        fps={30}
        width={1080}
        height={1920}
      />
      <Composition
        id="BrotaReelPorta"
        component={BrotaReelPorta}
        durationInFrames={Math.round(DURACAO * 30)}
        fps={30}
        width={1080}
        height={1920}
      />
      {/* Same film at 240 fps, silent: scripts/render-porta.mjs averages it into motion blur. */}
      <Composition
        id="BrotaReelPorta240"
        component={BrotaReelPorta}
        durationInFrames={Math.round(DURACAO * 240)}
        fps={240}
        width={1080}
        height={1920}
      />
      <Composition
        id="BrotaReelNotebook"
        component={BrotaReelNotebook}
        durationInFrames={DURACAO_NOTEBOOK * 30}
        fps={30}
        width={1080}
        height={1920}
      />
      <Folder name="Scenes">
        <Composition
          id="Passos"
          component={Passos}
          durationInFrames={360}
          fps={30}
          width={1080}
          height={1920}
          defaultProps={{ style: { backgroundColor: "#F7F8F3" } }}
        />
      </Folder>
    </>
  );
};
