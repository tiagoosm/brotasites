import { measureText } from "@remotion/layout-utils";
import type React from "react";
import { interpolateColors } from "remotion";
import { brand, displayFont, textFont } from "../brand/tokens";
import dados from "./legendas.json";
import { easeOut, mola, ramp } from "./tempo";

type Palavra = { t: string; at: number; big: boolean };
type Pagina = { w: Palavra[]; end: number };
export const paginas = dados as Pagina[];

const LARGURA = 880;
const BASE = 590;
const ESPACO = 0.24;

const linhasDe = (p: Pagina) => {
  const linhas: { big: boolean; w: Palavra[] }[] = [];
  for (const w of p.w) {
    const ultima = linhas[linhas.length - 1];
    if (ultima && ultima.big === w.big) ultima.w.push(w);
    else linhas.push({ big: w.big, w: [w] });
  }
  // A long plain page breaks in two balanced lines.
  if (
    linhas.length === 1 &&
    linhas[0].w.map((w) => w.t).join(" ").length > 14 &&
    linhas[0].w.length > 2
  ) {
    const { big, w } = linhas[0];
    const total = w.reduce((s, x) => s + x.t.length, 0);
    let soma = 0;
    let corte = 1;
    let melhor = Infinity;
    for (let i = 1; i < w.length; i++) {
      soma += w[i - 1].t.length;
      if (Math.abs(total / 2 - soma) < melhor) {
        melhor = Math.abs(total / 2 - soma);
        corte = i;
      }
    }
    return [
      { big, w: w.slice(0, corte) },
      { big, w: w.slice(corte) },
    ];
  }
  return linhas;
};

/** Captions word by word: the word being said turns green and grows, and keeps its place. */
export const Legendas: React.FC<{
  readonly t: number;
  readonly escuro: number;
}> = ({ t, escuro }) => {
  const i = paginas.findIndex((p) => t >= p.w[0].at - 0.05 && t < p.end - 0.05);
  if (i < 0) return null;
  const p = paginas[i];
  const seguinte = paginas[i + 1];
  const pausa = !seguinte || seguinte.w[0].at - p.end > 0.02;
  const sai = pausa ? ramp(t, p.end - 0.2, p.end - 0.05, easeOut) : 0;
  const normal = interpolateColors(escuro, [0, 1], [brand.ink, "#F7F8F3"]);
  const verde = interpolateColors(escuro, [0, 1], [brand.leaf, "#8FD3A3"]);
  return (
    <div
      style={{
        position: "absolute",
        left: 100,
        width: LARGURA,
        bottom: 1920 - BASE,
        opacity: 1 - sai,
        translate: `0px ${-10 * sai}px`,
      }}
    >
      {linhasDe(p).map((l, k) => {
        const fam = l.big ? displayFont : textFont;
        const peso = l.big ? 400 : 700;
        const alvo = l.big ? 166 : 118;
        const texto = l.w.map((w) => w.t).join(" ");
        const { width } = measureText({
          text: texto,
          fontFamily: fam,
          fontWeight: peso,
          fontSize: 100,
          letterSpacing: "-1px",
        });
        const fs = Math.min(alvo, (LARGURA - 24) / (width / 100));
        return (
          <div
            key={k}
            style={{
              display: "flex",
              gap: fs * ESPACO,
              fontFamily: fam,
              fontWeight: peso,
              fontSize: fs,
              lineHeight: l.big ? 1.12 : 1.1,
              letterSpacing: -0.01 * fs,
              whiteSpace: "nowrap",
            }}
          >
            {l.w.map((w) => {
              const j = p.w.indexOf(w);
              const prox = p.w[j + 1]?.at ?? p.end;
              const entra = mola(t, w.at - 0.07, 2.9, 0.7);
              const ativo =
                ramp(t, w.at - 0.05, w.at + 0.05, easeOut) *
                (1 - ramp(t, prox - 0.04, prox + 0.1, easeOut));
              return (
                <span
                  key={j}
                  style={{
                    display: "inline-block",
                    color: interpolateColors(ativo, [0, 1], [normal, verde]),
                    opacity: Math.min(1, Math.max(0, entra * 2.2)),
                    translate: `0px ${(1 - entra) * fs * 0.26}px`,
                    scale: String(1 + 0.055 * ativo),
                    transformOrigin: "0% 80%",
                  }}
                >
                  {w.t}
                </span>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};
