import { Composition, Folder } from "remotion";
import { BrotaReelAcao } from "./BrotaReelAcao";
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
