import { Audio } from "@remotion/media";
import type React from "react";
import {
  AbsoluteFill,
  Interactive,
  Sequence,
  interpolateColors,
  staticFile,
  useVideoConfig,
} from "remotion";
import { useFontsReady } from "../brand/fonts";
import { brand, displayFont, textFont } from "../brand/tokens";
import { Arrasto, velocidade } from "./Arrasto";
import { Celular, CEL, MENSAGENS_EM } from "./Celular";
import { Legendas } from "./Legendas";
import { Planta, velocidadePlanta } from "./Planta";
import { PORTA, Rua, noite } from "./Rua";
import { SONS } from "./sons";
import {
  easeDrawer,
  easeInOut,
  easeOut,
  easeSoft,
  impacto,
  keyed,
  lerp,
  mola,
  ramp,
  useTempo,
} from "./tempo";

export const DURACAO = 38.5;

/** The street camera: where it looks and how close. It breathes, and it feels the door land. */
const camera = (t: number) => {
  const z = keyed(t, [
    [0, 1.13],
    [2.86, 1.0, easeSoft],
    [5.1, 1.03, easeSoft],
    [6.0, 2.2, easeInOut],
    [6.75, 2.25, (x) => x],
    [7.5, 1.0, easeInOut],
    [8.5, 1.02, (x) => x],
    [9.5, 1.16, easeInOut],
    [31.9, 1.16],
    [33.2, 1.0, easeInOut],
    [34.85, 1.03, (x) => x],
    [36.1, 1.1, easeInOut],
    [38, 1.12, (x) => x],
  ]);
  const q = ramp(t, 5.1, 6.0) * (1 - ramp(t, 6.75, 7.5));
  const f = ramp(t, 34.85, 36.1) * 0.9;
  const fx = lerp(lerp(540, 1008, q), 470, f) + Math.sin(t * 0.9) * 3;
  const fy = lerp(lerp(1060, 1062, q), 985, f) + Math.sin(t * 0.63 + 1) * 3;
  const treme = impacto(t, 2.87, 9) + impacto(t, 34.63, 6);
  return { z, x: 540 - fx * z, y: 1060 - fy * z + treme };
};

/** Where the phone's top edge is while it is in the street. */
const alturaCelular = (t: number) =>
  keyed(t, [
    [8.62, 2050],
    [9.4, 640, easeDrawer],
    [23.02, 640],
    [23.72, 2080, (x) => x * x * (2 - x)],
  ]);
const sobeCamera = (t: number) =>
  ramp(t, 23.02, 23.75) * (1 - ramp(t, 31.95, 32.85));

const Rotulo: React.FC<{
  readonly t: number;
  readonly texto: string;
  readonly de: number;
  readonly ate: number;
  readonly cor: string;
}> = ({ t, texto, de, ate, cor }) => {
  const o = ramp(t, de, de + 0.3) * (1 - ramp(t, ate - 0.25, ate));
  if (o <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 82,
        top: 212,
        fontFamily: textFont,
        fontWeight: 600,
        fontSize: 27,
        opacity: o,
      }}
    >
      <span
        style={{
          color: cor,
          backgroundColor: "transparent",
          padding: "0 20px",
          borderRadius: 26,
        }}
      >
        {texto}
      </span>
    </div>
  );
};

const Final: React.FC<{
  readonly t: number;
  readonly rect: { x: number; y: number; w: number; h: number };
}> = ({ t, rect }) => {
  const p = ramp(t, 36.22, 36.86, easeInOut);
  if (p <= 0) return null;
  const e = (a: number) => a * (1 - p);
  const logo = mola(t, 36.38, 1.8, 0.85);
  const linha = ramp(t, 36.92, 37.4, easeOut);
  const abre = (a: number) => mola(t, a, 1.9, 0.6);
  return (
    <AbsoluteFill
      style={{
        opacity: ramp(t, 36.22, 36.4),
        clipPath: `inset(${e(rect.y)}px ${e(1080 - rect.x - rect.w)}px ${e(1920 - rect.y - rect.h)}px ${e(rect.x)}px round ${e(18)}px)`,
        backgroundColor: interpolateColors(
          p,
          [0, 0.6],
          ["#EAE4DD", brand.paper],
        ),
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 640,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          opacity: Math.min(1, logo * 1.6),
          translate: `0px ${(1 - logo) * 30}px`,
        }}
      >
        <svg
          viewBox="0 0 24 24"
          width={230}
          height={230}
          style={{ overflow: "visible" }}
          aria-hidden
        >
          <path
            d="M12 22V11"
            stroke={brand.leaf}
            strokeWidth={2}
            strokeLinecap="round"
            strokeDasharray={11}
            strokeDashoffset={11 * (1 - ramp(t, 36.4, 36.75))}
            fill="none"
          />
          <g
            transform={`translate(12 13) rotate(${-34 * (1 - abre(36.6)) + Math.sin(t * 2) * 1.6}) scale(${0.3 + 0.7 * abre(36.6)}) translate(-12 -13)`}
            opacity={ramp(t, 36.58, 36.66)}
          >
            <path
              d="M12 13C12 8 8.5 5 3 5c0 5.5 3.5 8 9 8Z"
              fill={brand.leaf}
            />
          </g>
          <g
            transform={`translate(12 11) rotate(${34 * (1 - abre(36.7)) - Math.sin(t * 2) * 1.6}) scale(${0.3 + 0.7 * abre(36.7)}) translate(-12 -11)`}
            opacity={ramp(t, 36.68, 36.76)}
          >
            <path
              d="M12 11c0-4.5 3-7.5 9-7.5 0 5-3 7.5-9 7.5Z"
              fill="#82AF92"
            />
          </g>
        </svg>
        <div
          style={{
            fontFamily: displayFont,
            fontSize: 132,
            color: brand.ink,
            lineHeight: 1.1,
            letterSpacing: -2,
          }}
        >
          BrotaSites
        </div>
        <svg
          width={420}
          height={30}
          viewBox="0 0 420 30"
          style={{ marginTop: 14 }}
          aria-hidden
        >
          <path
            d="M 8 18 C 110 6 220 24 412 11"
            stroke={brand.pollen}
            strokeWidth={9}
            strokeLinecap="round"
            fill="none"
            pathLength={1}
            strokeDasharray={1}
            strokeDashoffset={1 - linha}
            opacity={linha > 0 ? 1 : 0}
          />
        </svg>
        <div
          style={{
            marginTop: 34,
            display: "flex",
            gap: 20,
            fontFamily: textFont,
            fontWeight: 700,
            fontSize: 84,
            letterSpacing: -1,
          }}
        >
          {["Link", "na", "bio"].map((w, i) => {
            const em = [36.47, 36.74, 36.87][i];
            const m = mola(t, em - 0.05, 2.6, 0.7);
            const verde = i === 2 ? 1 : 1 - ramp(t, em + 0.2, em + 0.4);
            return (
              <span
                key={w}
                style={{
                  display: "inline-block",
                  opacity: Math.min(1, m * 2),
                  translate: `0px ${(1 - m) * 26}px`,
                  color: interpolateColors(
                    verde,
                    [0, 1],
                    [brand.ink, brand.leaf],
                  ),
                }}
              >
                {w}
              </span>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Cena: React.FC<{ readonly t: number }> = ({ t }) => {
  const cam = camera(t);
  const n = noite(t);
  // The bright scene: the camera tilts up from the street into plain paper, then comes back down.
  const papel = sobeCamera(t);
  const fundo = ramp(t, 8.75, 9.5) * (1 - ramp(t, 32.0, 32.9));
  const vibra = MENSAGENS_EM.reduce(
    (s, em) =>
      s +
      (t > em && t < em + 0.3
        ? Math.sin((t - em) * 88) * Math.exp(-(t - em) * 13) * 5
        : 0),
    0,
  );

  // Phone, in screen space
  const lado = ramp(t, 16.7, 17.5) * (1 - ramp(t, 23, 23.6));
  const perto =
    ramp(t, 18.3, 19.0) * (1 - ramp(t, 19.84, 20.4)) * 0.09 +
    ramp(t, 20.7, 22.1, easeSoft) * (1 - ramp(t, 22.42, 22.9)) * 0.13;
  const cartoes = t > 25;
  const nasce = mola(t, 27.18, 1.7, 0.74);
  const escolhe = ramp(t, 28.0, 28.72);
  const cartaz = ramp(t, 32.2, 33.25);
  let cx = 540 + lado * 48;
  let top = alturaCelular(t) + vibra;
  let s = 1 + perto + 0.012 * Math.sin(t * 0.7);
  let op = 1;
  let altura: number = CEL.h;
  if (cartoes) {
    cx = 540;
    top = lerp(lerp(1010, 792, nasce), 640, escolhe);
    s =
      lerp(lerp(0.26, 0.43, nasce), 1, escolhe) +
      0.035 * ramp(t, 28.72, 31.9, easeSoft);
    op = ramp(t, 27.16, 27.3);
    altura = lerp(CEL.h, 790, cartaz);
    // Lands on the door as a lit page, in street space
    cx = lerp(cx, (PORTA.x + PORTA.w / 2) * cam.z + cam.x, cartaz);
    top = lerp(top, (PORTA.y + 92) * cam.z + cam.y, cartaz);
    s = lerp(s, 0.83 * cam.z, cartaz);
  }
  const larg = CEL.w * s;
  const lados = [
    {
      pagina: "jeito" as const,
      nome: "Do seu jeito",
      x: 222,
      de: 27.02,
      d: -1,
    },
    {
      pagina: "caminho" as const,
      nome: "Outro caminho",
      x: 858,
      de: 27.34,
      d: 1,
    },
  ];
  const nomes = ramp(t, 27.45, 27.75) * (1 - ramp(t, 27.98, 28.2));
  const escuro =
    ramp(n, 0.35, 0.62) *
    (1 - ramp(papel, 0.3, 0.7)) *
    (1 - ramp(t, 36.4, 36.7));
  const cheio = { position: "absolute", inset: 0 } as const;
  const planta = (
    <Arrasto v={velocidadePlanta(t)} style={cheio}>
      <Planta t={t} />
    </Arrasto>
  );
  return (
    <AbsoluteFill style={{ backgroundColor: brand.paper, overflow: "hidden" }}>
      {papel < 1 ? (
        <Arrasto v={velocidade(sobeCamera, t) * 1500} style={cheio}>
          <AbsoluteFill
            style={{
              transformOrigin: "0 0",
              transform: `translate(${cam.x}px, ${cam.y + papel * 1500}px) scale(${cam.z})`,
              filter: fundo > 0.01 ? `blur(${fundo * 7}px)` : undefined,
            }}
          >
            <Rua t={t} />
          </AbsoluteFill>
        </Arrasto>
      ) : null}
      {papel > 0 ? (
        <AbsoluteFill
          style={{ backgroundColor: brand.paper, opacity: papel }}
        />
      ) : null}
      {t > 24 ? planta : null}
      {t > 26.9 && t < 28.9
        ? lados.map((l) => {
            const p = mola(t, l.de, 1.7, 0.74);
            if (p <= 0) return null;
            return (
              <Celular
                key={l.pagina}
                t={t}
                pagina={l.pagina}
                cx={lerp(lerp(540, l.x, p), l.x + l.d * 620, escolhe)}
                top={lerp(1010, 836, p) + escolhe * 120}
                s={lerp(0.24, 0.385, p)}
                rot={l.d * 4.5 * p + l.d * escolhe * 8}
                opacidade={ramp(t, l.de, l.de + 0.14)}
              />
            );
          })
        : null}
      {(t > 8.6 && t < 23.8) || t > 27.14 ? (
        <Arrasto v={t < 24 ? velocidade(alturaCelular, t) : 0} style={cheio}>
          <Celular
            t={t}
            cx={cx}
            top={top}
            s={s}
            opacidade={op}
            cartaz={cartaz}
            altura={altura}
          />
        </Arrasto>
      ) : null}
      {nomes > 0
        ? [
            ...lados.map((l) => ({ nome: l.nome, x: l.x })),
            { nome: "Um passo além", x: 540 },
          ].map((l) => (
            <div
              key={l.nome}
              style={{
                position: "absolute",
                left: l.x - 160,
                width: 320,
                top: 1478,
                textAlign: "center",
                fontFamily: textFont,
                fontWeight: 700,
                fontSize: 36,
                color: brand.ink,
                opacity: nomes,
              }}
            >
              {l.nome}
            </div>
          ))
        : null}
      {t <= 24 ? planta : null}
      <Rotulo
        t={t}
        texto="Conversa de exemplo"
        de={9.3}
        ate={15.95}
        cor="#A9BDB0"
      />
      <Rotulo
        t={t}
        texto="Exemplo: negócio fictício"
        de={17.2}
        ate={23.0}
        cor={escuro > 0.5 ? "#A9BDB0" : "#4A5C51"}
      />
      <Rotulo
        t={t}
        texto="Exemplo: negócio fictício"
        de={27.3}
        ate={32.0}
        cor="#4A5C51"
      />
      <Final
        t={t}
        rect={{ x: cx - larg / 2, y: top, w: larg, h: altura * s }}
      />
      {t < 36.3 ? <Legendas t={t} escuro={escuro} /> : null}
    </AbsoluteFill>
  );
};

export const BrotaReelPorta: React.FC = () => {
  const t = useTempo();
  const { fps } = useVideoConfig();
  const pronto = useFontsReady();
  return (
    <AbsoluteFill>
      {pronto ? (
        <Interactive.Div name="Cena" style={{ position: "absolute", inset: 0 }}>
          <Cena t={t} />
        </Interactive.Div>
      ) : null}
      <Audio name="Voz" src={staticFile("audio/porta/voz.m4a")} />
      {SONS.map((s) => (
        <Sequence
          key={`${s.arquivo}-${s.em}`}
          name={s.nome}
          from={Math.round(s.em * fps)}
          layout="none"
        >
          <Audio
            src={staticFile(`audio/porta/${s.arquivo}`)}
            volume={s.volume}
          />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
