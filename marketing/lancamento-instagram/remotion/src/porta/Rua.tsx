import type React from "react";
import { interpolateColors } from "remotion";
import { brand, textFont } from "../brand/tokens";
import { easeInOut, easeOut, easeSoft, keyed, lerp, ramp } from "./tempo";

// The shop front: one wall, one roll-up door, one lamp. Everything else in the Reel happens on it.
export const PORTA = { x: 84, y: 760, w: 690, h: 820 } as const;
const CALCADA = PORTA.y + PORTA.h;
const PLACA = { x: 838, y: 1010, w: 196, h: 292 } as const;
const RIPA = 41;

/** How closed the door is (0 open, 1 closed). It falls with weight and lands with the question. */
export const portaFechada = (t: number) =>
  keyed(t, [
    [0.35, 0.06],
    [0.95, 0.2, easeInOut],
    [1.35, 0.23, easeSoft],
    [2.86, 1, (x) => x * x * (1.7 - 0.7 * x)],
    [2.95, 0.985, easeOut],
    [3.06, 1, easeSoft],
    [15.98, 1],
    [16.12, 0.93, easeOut],
    [17.0, 0.04, easeInOut],
    [33.1, 0.04],
    [34.62, 1, (x) => x * x * (1.6 - 0.6 * x)],
    [34.71, 0.987, easeOut],
    [34.82, 1, easeSoft],
  ]);

/** Ambient light: 0 day, 1 night. The door itself takes the light away when it closes. */
export const noite = (t: number) =>
  keyed(t, [
    [1.3, 0.1],
    [2.9, 0.82, easeInOut],
    [7.4, 0.82],
    [8.3, 1, easeInOut],
    [16.05, 1],
    [16.95, 0, easeInOut],
    [18.78, 0],
    [19.15, 1, easeInOut],
    [19.86, 1],
    [20.4, 0, easeInOut],
    [31.95, 0],
    [32.9, 1, easeInOut],
  ]);

export const corParede = (n: number) =>
  interpolateColors(n, [0, 1], ["#DDE9DD", "#13221A"]);

type PessoaProps = {
  readonly x: number;
  readonly dir: 1 | -1;
  /** Distance walked since the feet were planted: drives the legs, so feet never slide. */
  readonly passo: number;
  readonly anda: number;
  readonly h: number;
  readonly tipo: "saia" | "casaco" | "bone";
  readonly olhar: number;
};

// A person's shadow on the door. Proportions are a real adult's (about 7.5 heads).
const Pessoa: React.FC<PessoaProps> = ({
  x,
  dir,
  passo,
  anda,
  h,
  tipo,
  olhar,
}) => {
  const ciclo = (passo / 118) * Math.PI;
  const perna = (fase: number) => {
    const s = Math.sin(ciclo + fase) * anda;
    const coxa = s * 27;
    const joelho = Math.max(0, Math.cos(ciclo + fase)) * 40 * anda + 3;
    return { coxa, joelho };
  };
  const sobe = Math.abs(Math.cos(ciclo)) * 7 * anda;
  const membro = (
    ox: number,
    oy: number,
    a: number,
    b: number,
    l1: number,
    l2: number,
    w: number,
  ) => {
    const r = Math.PI / 180;
    const jx = ox + Math.sin(a * r) * l1;
    const jy = oy + Math.cos(a * r) * l1;
    const ex = jx + Math.sin((a + b) * r) * l2;
    const ey = jy + Math.cos((a + b) * r) * l2;
    return { d: `M ${ox} ${oy} L ${jx} ${jy} L ${ex} ${ey}`, ex, ey, w };
  };
  const p1 = perna(0);
  const p2 = perna(Math.PI);
  const l1 = membro(-8, -262, p1.coxa, -p1.joelho, 128, 128, 36);
  const l2 = membro(10, -262, p2.coxa, -p2.joelho, 128, 128, 36);
  const balanco = Math.sin(ciclo + Math.PI) * 20 * anda;
  const b1 = membro(-16, -438, balanco - 4, 14, 84, 80, 23);
  const b2 = membro(
    18,
    -438,
    lerp(-balanco + 4, 12, olhar),
    lerp(14, 118, olhar),
    84,
    76,
    23,
  );
  return (
    <g
      transform={`translate(${x} ${CALCADA + 6 - sobe}) scale(${(dir * h) / 560} ${h / 560})`}
    >
      {[l1, l2, b1, b2].map((m, i) => (
        <path
          key={i}
          d={m.d}
          fill="none"
          stroke="#0B1510"
          strokeWidth={m.w}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {[l1, l2].map((m, i) => (
        <path
          key={`pe${i}`}
          d={`M ${m.ex - 6} ${m.ey + 6} L ${m.ex + 24} ${m.ey + 8}`}
          stroke="#0B1510"
          strokeWidth={22}
          strokeLinecap="round"
        />
      ))}
      {tipo === "saia" ? (
        <path
          d="M -38 -448 C -46 -400 -32 -360 -34 -322 C -46 -270 -62 -220 -66 -178 L 66 -178 C 60 -230 44 -270 34 -322 C 34 -360 48 -400 40 -448 C 20 -466 -20 -466 -38 -448 Z"
          fill="#0B1510"
        />
      ) : (
        <path
          d={`M -46 -446 C -52 -390 -44 -330 -46 ${tipo === "casaco" ? -196 : -246} L 48 ${tipo === "casaco" ? -196 : -246} C 48 -330 54 -390 48 -446 C 26 -468 -26 -468 -46 -446 Z`}
          fill="#0B1510"
        />
      )}
      <path d="M -13 -480 L 15 -480 L 17 -440 L -15 -440 Z" fill="#0B1510" />
      <g transform={`rotate(${lerp(2, -7, olhar)} 0 -480)`}>
        <ellipse cx={3} cy={-514} rx={31} ry={38} fill="#0B1510" />
        {tipo === "saia" ? (
          <path
            d="M 26 -536 C 14 -562 -34 -562 -40 -520 C -44 -490 -40 -470 -30 -452 C -20 -452 -14 -470 -10 -490 Z"
            fill="#0B1510"
          />
        ) : null}
        {tipo === "bone" ? (
          <path
            d="M -30 -524 C -30 -566 34 -566 36 -530 L 66 -524 L 64 -516 L -28 -516 Z"
            fill="#0B1510"
          />
        ) : null}
      </g>
      {tipo === "casaco" ? (
        <path
          d="M -58 -286 h 46 v 62 h -46 Z M -50 -286 C -50 -312 -20 -312 -20 -286"
          fill="#0B1510"
          stroke="#0B1510"
          strokeWidth={6}
        />
      ) : null}
    </g>
  );
};

const andar = (t: number, keys: Parameters<typeof keyed>[1]) => {
  const x = keyed(t, keys);
  const v = Math.abs(keyed(t + 0.04, keys) - keyed(t - 0.04, keys)) / 0.08;
  return { x, anda: Math.min(1, v / 210) };
};
const passoSuave = (x: number) => x;

const Pessoas: React.FC<{ readonly t: number }> = ({ t }) => {
  if (t < 3.1 || (t > 9.4 && t < 34.4) || t > 38) return null;
  const chega = (x: number) => 1 - (1 - x) ** 1.8;
  const parte = (x: number) => x ** 1.5;
  const a = andar(t, [
    [3.4, 1240],
    [5.0, 262, chega],
    [7.0, 256, passoSuave],
    [8.6, -260, parte],
  ]);
  const b = andar(t, [
    [3.3, -190],
    [4.95, 652, chega],
    [6.9, 656, passoSuave],
    [8.6, 1290, parte],
  ]);
  const c = andar(t, [
    [4.3, -420],
    [5.95, 452, chega],
    [7.35, 456, passoSuave],
    [9.2, 1300, parte],
  ]);
  const f = andar(t, [
    [34.55, 1240],
    [35.75, 748, chega],
    [40, 744, passoSuave],
  ]);
  const olhar = ramp(t, 5.2, 5.7) * (1 - ramp(t, 6.85, 7.15));
  const tardio = t > 30;
  return (
    <g
      opacity={
        tardio ? 0.8 : 0.62 * ramp(t, 3.2, 3.7) * (1 - ramp(t, 8.3, 9.1))
      }
      style={{ filter: "blur(4px)" }}
    >
      {tardio ? (
        <Pessoa
          x={f.x}
          dir={-1}
          passo={f.x}
          anda={f.anda}
          h={600}
          tipo="saia"
          olhar={ramp(t, 35.7, 36.1)}
        />
      ) : (
        <>
          <Pessoa
            x={c.x}
            dir={1}
            passo={c.x}
            anda={c.anda}
            h={545}
            tipo="bone"
            olhar={olhar * 0.4}
          />
          <Pessoa
            x={a.x}
            dir={-1}
            passo={a.x}
            anda={a.anda}
            h={590}
            tipo="saia"
            olhar={0}
          />
          <Pessoa
            x={b.x}
            dir={1}
            passo={b.x}
            anda={b.anda}
            h={640}
            tipo="casaco"
            olhar={olhar}
          />
        </>
      )}
    </g>
  );
};

const Interior: React.FC = () => (
  <g>
    <rect x={0} y={0} width={PORTA.w} height={PORTA.h} fill="#F2DFB4" />
    <rect x={0} y={PORTA.h - 150} width={PORTA.w} height={150} fill="#D9BC85" />
    {/* Shelves with jars and loaves */}
    {[250, 392].map((y, r) => (
      <g key={y}>
        <rect
          x={70}
          y={y}
          width={PORTA.w - 140}
          height={12}
          rx={3}
          fill="#8A5F38"
        />
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const px = 104 + i * 88 + (r ? 14 : 0);
          const alto = [64, 48, 78, 40, 70, 54][(i + r * 2) % 6];
          const cor = [
            "#C9793F",
            "#E8C9A0",
            "#7F9C6B",
            "#B85C4A",
            "#F6EAD2",
            "#A7763F",
          ][(i * 5 + r) % 6];
          return (
            <g key={i}>
              <rect
                x={px}
                y={y - alto}
                width={46}
                height={alto}
                rx={8}
                fill={cor}
              />
              <rect
                x={px + 5}
                y={y - alto - 9}
                width={36}
                height={11}
                rx={4}
                fill="#6E4A2B"
              />
            </g>
          );
        })}
      </g>
    ))}
    {/* Pendant lamps */}
    {[190, 500].map((x) => (
      <g key={x}>
        <rect x={x - 1.5} y={0} width={3} height={96} fill="#3B2E20" />
        <path
          d={`M ${x - 44} 134 C ${x - 42} 96 ${x + 42} 96 ${x + 44} 134 Z`}
          fill={brand.stem}
        />
        <ellipse cx={x} cy={135} rx={30} ry={8} fill="#FFF6DC" />
      </g>
    ))}
    {/* Glass counter with cakes */}
    <rect
      x={48}
      y={518}
      width={PORTA.w - 96}
      height={PORTA.h - 518}
      rx={10}
      fill="#8A5F38"
    />
    <rect
      x={64}
      y={534}
      width={PORTA.w - 128}
      height={150}
      rx={6}
      fill="#FFF8E8"
    />
    <g transform="translate(150 684)">
      <rect x={-58} y={-12} width={116} height={8} rx={4} fill="#CFC4AB" />
      <path
        d="M -46 -12 V -66 C -46 -84 46 -84 46 -66 V -12 Z"
        fill="#EBD9BE"
      />
      <path
        d="M -46 -62 C -46 -86 46 -86 46 -62 C 40 -50 32 -64 22 -52 C 12 -42 4 -62 -8 -50 C -20 -40 -28 -62 -46 -50 Z"
        fill="#A4243B"
      />
    </g>
    <g transform="translate(345 684)">
      <rect x={-66} y={-12} width={132} height={8} rx={4} fill="#CFC4AB" />
      <path d="M -56 -12 L -48 -46 H 48 L 56 -12 Z" fill="#C98A45" />
      <ellipse cx={0} cy={-47} rx={50} ry={12} fill="#F3DDA8" />
      <circle cx={-20} cy={-54} r={8} fill="#31486B" />
      <circle cx={0} cy={-58} r={8} fill="#3C567F" />
      <circle cx={19} cy={-54} r={8} fill="#31486B" />
    </g>
    <g transform="translate(540 684)">
      <rect x={-58} y={-12} width={116} height={8} rx={4} fill="#CFC4AB" />
      <path d="M -44 -12 V -50 H 44 V -12 Z" fill="#6A3E28" />
      <path d="M -44 -30 H 44" stroke="#E9CFA8" strokeWidth={7} />
      <path d="M -46 -50 C -40 -70 40 -70 46 -50 Z" fill="#7C4A31" />
    </g>
    <rect x={48} y={694} width={PORTA.w - 96} height={14} fill="#734D2C" />
  </g>
);

const PortaDeEnrolar: React.FC<{
  readonly p: number;
  readonly n: number;
  readonly luz: number;
}> = ({ p, n, luz }) => {
  const clara = interpolateColors(
    n,
    [0, 1],
    ["#C3CFC5", interpolateColors(luz, [0, 1], ["#2C3F34", "#74897B"])],
  );
  const media = interpolateColors(
    n,
    [0, 1],
    ["#A9B8AC", interpolateColors(luz, [0, 1], ["#22332A", "#5C7164"])],
  );
  const sombra = interpolateColors(n, [0, 1], ["#82938700", "#0D1812"]);
  const base = p * PORTA.h;
  return (
    <g transform={`translate(0 ${base - PORTA.h})`}>
      <defs>
        <linearGradient id="ripa" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={clara} />
          <stop offset="0.55" stopColor={media} />
          <stop offset="0.93" stopColor={media} />
          <stop
            offset="1"
            stopColor={interpolateColors(n, [0, 1], ["#7F9085", "#111D16"])}
          />
        </linearGradient>
      </defs>
      {Array.from({ length: PORTA.h / RIPA }, (_, i) => (
        <rect
          key={i}
          x={0}
          y={i * RIPA}
          width={PORTA.w}
          height={RIPA + 0.5}
          fill="url(#ripa)"
        />
      ))}
      <rect x={0} y={PORTA.h - 34} width={PORTA.w} height={34} fill={media} />
      <rect x={0} y={PORTA.h - 34} width={PORTA.w} height={4} fill={clara} />
      <rect
        x={PORTA.w / 2 - 64}
        y={PORTA.h - 23}
        width={128}
        height={11}
        rx={5.5}
        fill={sombra}
        opacity={0.7}
      />
      <rect
        x={PORTA.w / 2 - 64}
        y={PORTA.h - 23}
        width={128}
        height={11}
        rx={5.5}
        fill="#0B1510"
        opacity={0.55}
      />
    </g>
  );
};

export const Rua: React.FC<{ readonly t: number }> = ({ t }) => {
  const n = noite(t);
  const p = portaFechada(t);
  const luzRua =
    ramp(t, 3.2, 3.5, easeOut) *
    (1 - ramp(t, 7.7, 8.5)) *
    (1 - 0.12 * Math.max(0, Math.sin(t * 37)) * (t < 3.7 ? 1 : 0));
  const luzSite = ramp(t, 34.0, 34.9);
  const aberta = 1 - p;
  const parede = corParede(n);
  const relevo = interpolateColors(n, [0, 1], ["#C9D8CB", "#1B2E23"]);
  const calcada = interpolateColors(n, [0, 1], ["#BCC9BE", "#0E1913"]);
  const toldoA = interpolateColors(n, [0, 1], [brand.leaf, "#1F5133"]);
  const toldoB = interpolateColors(n, [0, 1], ["#F7F8F3", "#5D7566"]);
  const { x, y, w, h } = PORTA;
  return (
    <svg
      viewBox="0 0 1080 1920"
      width={1080}
      height={1920}
      style={{ position: "absolute", inset: 0, overflow: "visible" }}
      aria-hidden
    >
      <defs>
        <clipPath id="vao">
          <rect x={0} y={0} width={w} height={h} />
        </clipPath>
        <radialGradient id="poste" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#FFE9B8" stopOpacity={0.5} />
          <stop offset="0.45" stopColor="#FFE2A3" stopOpacity={0.16} />
          <stop offset="1" stopColor="#FFE2A3" stopOpacity={0} />
        </radialGradient>
        <radialGradient id="siteLuz" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#F6F1E4" stopOpacity={0.55} />
          <stop offset="0.5" stopColor="#F6F1E4" stopOpacity={0.15} />
          <stop offset="1" stopColor="#F6F1E4" stopOpacity={0} />
        </radialGradient>
        <linearGradient id="feixe" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F2DFB4" stopOpacity={0.75} />
          <stop offset="1" stopColor="#F2DFB4" stopOpacity={0} />
        </linearGradient>
      </defs>
      <rect x={-600} y={-2400} width={2280} height={4900} fill={parede} />
      {/* Tiled skirting along the wall */}
      <rect x={-600} y={y + h - 150} width={2280} height={150} fill={relevo} />
      {/* Pavement */}
      <rect x={-600} y={CALCADA} width={2280} height={900} fill={calcada} />
      <rect x={-600} y={CALCADA} width={2280} height={7} fill={relevo} />
      {[-420, -140, 140, 420, 700].map((k) => (
        <path
          key={k}
          d={`M ${540 + k * 0.75} ${CALCADA + 7} L ${540 + k * 1.6} ${CALCADA + 420}`}
          stroke={relevo}
          strokeWidth={3}
          opacity={0.7}
        />
      ))}
      <path
        d={`M ${x} ${CALCADA + 7} h ${w} l 110 330 h ${-w - 220} Z`}
        fill="url(#feixe)"
        opacity={aberta * lerp(0.25, 0.75, n)}
      />
      {/* Opening */}
      <rect
        x={x - 16}
        y={y - 6}
        width={w + 32}
        height={h + 6}
        fill={interpolateColors(n, [0, 1], ["#8FA295", "#0C1711"])}
      />
      <g transform={`translate(${x} ${y})`} clipPath="url(#vao)">
        <Interior />
        <rect
          x={0}
          y={0}
          width={w}
          height={h}
          fill="#0D1812"
          opacity={0.42 * ramp(t, 2.0, 2.9) * (t < 10 ? 1 : 0)}
        />
        <rect
          x={0}
          y={p * h}
          width={w}
          height={70}
          fill="#0B1510"
          opacity={0.16}
        />
        <PortaDeEnrolar p={p} n={n} luz={Math.max(luzRua, luzSite * 0.8)} />
      </g>
      {/* Awning: its scallops swing a little when the door lands */}
      <g transform={`translate(${x - 54} ${y - 106})`}>
        {Array.from({ length: 10 }, (_, i) => {
          const lw = (w + 108) / 10;
          const s = Math.sin(t * 2.1 + i * 0.7) * 1.6;
          const c = i % 2 ? toldoB : toldoA;
          return (
            <path
              key={i}
              d={`M ${i * lw + (4.5 - i) * -3.4 * -1} 0 h ${lw - 3.4} L ${(i + 1) * lw} 96 v 14 a ${lw / 2} ${30 + s} 0 0 1 ${-lw} 0 v -14 Z`}
              fill={c}
            />
          );
        })}
        <rect
          x={12}
          y={-10}
          width={w + 84}
          height={14}
          rx={4}
          fill={interpolateColors(n, [0, 1], [brand.stem, "#173524"])}
        />
      </g>
      {/* The sign that should hold the opening hours and the address, and holds nothing */}
      <g transform={`translate(${PLACA.x} ${PLACA.y})`}>
        <rect
          x={6}
          y={9}
          width={PLACA.w}
          height={PLACA.h}
          rx={10}
          fill="#0B1510"
          opacity={0.28}
        />
        <rect
          width={PLACA.w}
          height={PLACA.h}
          rx={10}
          fill={interpolateColors(
            Math.max(0, n - luzRua * 0.85),
            [0, 1],
            ["#F7F3E8", "#38483E"],
          )}
        />
        {["Horário", "Endereço"].map((r, i) => (
          <g key={r} transform={`translate(22 ${48 + i * 136})`}>
            <text
              fontFamily={textFont}
              fontWeight={700}
              fontSize={29}
              fill="#14241B"
            >
              {r}
            </text>
            {[34, 66].map((ly) => (
              <path
                key={ly}
                d={`M 0 ${ly} H ${PLACA.w - 44}`}
                stroke="#14241B"
                strokeOpacity={0.34}
                strokeWidth={3}
                strokeDasharray="2 9"
                strokeLinecap="round"
              />
            ))}
          </g>
        ))}
        {[
          [12, 12],
          [PLACA.w - 12, 12],
          [12, PLACA.h - 12],
          [PLACA.w - 12, PLACA.h - 12],
        ].map(([cx, cy]) => (
          <circle
            key={`${cx}-${cy}`}
            cx={cx}
            cy={cy}
            r={4}
            fill="#14241B"
            opacity={0.5}
          />
        ))}
      </g>
      {/* Wall lamp */}
      <g transform={`translate(${PLACA.x + PLACA.w / 2} 900)`}>
        <ellipse
          cx={-240}
          cy={330}
          rx={820}
          ry={720}
          fill="url(#poste)"
          opacity={luzRua}
        />
        <path
          d="M 0 -46 C 0 -18 -26 -18 -26 6"
          stroke={interpolateColors(n, [0, 1], [brand.stem, "#3D5A49"])}
          strokeWidth={8}
          fill="none"
          strokeLinecap="round"
        />
        <path
          d="M -62 34 C -60 4 8 4 10 34 Z"
          fill={interpolateColors(n, [0, 1], [brand.stem, "#3D5A49"])}
        />
        <ellipse
          cx={-26}
          cy={36}
          rx={26}
          ry={7}
          fill={interpolateColors(luzRua, [0, 1], ["#7E8F84", "#FFF2CC"])}
        />
      </g>
      <Pessoas t={t} />
      <ellipse
        cx={x + w / 2}
        cy={y + h / 2}
        rx={760}
        ry={860}
        fill="url(#siteLuz)"
        opacity={luzSite * n}
      />
    </svg>
  );
};
