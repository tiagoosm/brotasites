import { Audio } from "@remotion/media";
import type React from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  OffthreadVideo,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { useFontsReady } from "../brand/fonts";
import { Sprout } from "../brand/Sprout";
import { displayFont, textFont } from "../brand/tokens";
import { camera, NO_PLANO_DA_TELA, PLACA, TELA } from "./plano";
import { SONS } from "./sons";

export const DURACAO = 28;
// The question, how it is made, the invitation.
const COMO_EM = 6.4;
const CONVITE_EM = 19;
const TAMANHO = 96;

const Frase: React.FC<{
  readonly children: React.ReactNode;
  readonly entra?: number;
  readonly sai?: number;
}> = ({ children, entra, sai }) => {
  const t = useCurrentFrame() / useVideoConfig().fps;
  const chega =
    entra === undefined
      ? 1
      : interpolate(t, [entra, entra + 0.45], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.bezier(0.23, 1, 0.32, 1),
        });
  const vai =
    sai === undefined
      ? 0
      : interpolate(t, [sai, sai + 0.22], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.bezier(0.23, 1, 0.32, 1),
        });
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        width: TELA.width,
        bottom: TELA.height + 62,
        textAlign: "center",
        opacity: chega * (1 - vai),
        translate: `0 ${(1 - chega) * 26 - vai * 14}px`,
        color: "#FBFAF5",
        fontFamily: textFont,
        fontWeight: 700,
        fontSize: TAMANHO,
        lineHeight: 1.16,
        letterSpacing: "-0.02em",
        textShadow: "0 2px 18px rgba(0,0,0,0.55)",
      }}
    >
      {children}
    </div>
  );
};

export const BrotaReelNotebook: React.FC = () => {
  const { fps } = useVideoConfig();
  const t = useCurrentFrame() / fps;
  const ready = useFontsReady();

  return (
    <AbsoluteFill style={{ backgroundColor: "#050506" }}>
      <div
        style={{
          position: "absolute",
          left: (1080 - PLACA.width) / 2,
          top: (1920 - PLACA.height) / 2,
          ...PLACA,
          transform: camera(t),
        }}
      >
        <OffthreadVideo
          muted
          src={staticFile("notebook/placa.mp4")}
          style={{ position: "absolute", ...PLACA }}
        />
        {ready ? (
          <div
            style={{
              position: "absolute",
              ...TELA,
              transformOrigin: "0 0",
              transform: NO_PLANO_DA_TELA,
            }}
          >
            <Frase sai={COMO_EM - 0.22}>
              E se esse site fosse
              <br />
              do seu negócio?
            </Frase>
            <Frase entra={COMO_EM} sai={CONVITE_EM - 0.22}>
              Feito no
              <Sequence from={Math.round(COMO_EM * fps)} layout="none">
                <Sprout
                  size={TAMANHO * 1.02}
                  color="#8FD3A2"
                  style={{
                    verticalAlign: "-0.1em",
                    margin: "0 0.06em 0 0.2em",
                  }}
                />
              </Sequence>
              <span
                style={{
                  fontFamily: displayFont,
                  fontWeight: 400,
                  letterSpacing: 0,
                }}
              >
                BrotaSites
              </span>
              <br />
              em 5 passos, sem código
            </Frase>
            <Frase entra={CONVITE_EM}>
              Crie o seu grátis,
              <br />
              link na bio
              <div style={{ fontSize: 56, fontWeight: 600, marginTop: 10 }}>
                Você só paga para publicar
              </div>
            </Frase>
          </div>
        ) : null}
      </div>
      <Audio
        name="Quarto em silêncio"
        src={staticFile("audio/notebook/quarto.m4a")}
        volume={0.16}
      />
      {SONS.map(({ em, arquivo, volume, tom }) => (
        <Sequence
          key={em}
          from={Math.round(em * fps)}
          durationInFrames={fps}
          name={arquivo}
        >
          <Audio
            src={staticFile(`audio/notebook/${arquivo}.m4a`)}
            volume={volume}
            playbackRate={tom}
          />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
