import type React from "react";
import { velocidade } from "./Arrasto";
import { brand, textFont } from "../brand/tokens";
import { easeInOut, keyed, lerp, mola, ramp } from "./tempo";

// The broto. It is one single plant from the moment it lifts the messages (16 s) until the three
// looks grow out of it (27 s): it is what carries one scene into the next.
type P = { x: number; y: number };

const ponto = (a: P, b: P, c: P, d: P, u: number): P & { ang: number } => {
  const v = 1 - u;
  const x =
    v ** 3 * a.x + 3 * v * v * u * b.x + 3 * v * u * u * c.x + u ** 3 * d.x;
  const y =
    v ** 3 * a.y + 3 * v * v * u * b.y + 3 * v * u * u * c.y + u ** 3 * d.y;
  const dx =
    3 * v * v * (b.x - a.x) + 6 * v * u * (c.x - b.x) + 3 * u * u * (d.x - c.x);
  const dy =
    3 * v * v * (b.y - a.y) + 6 * v * u * (c.y - b.y) + 3 * u * u * (d.y - c.y);
  return { x, y, ang: (Math.atan2(dy, dx) * 180) / Math.PI };
};

const L = 210;
const W = 88;
const LEAF = `M 0 0 C ${L * 0.2} ${-W * 0.95}, ${L * 0.7} ${-W}, ${L} -6 C ${L * 0.74} ${W * 0.5}, ${L * 0.28} ${W * 0.68}, 0 0 Z`;
const RIB = `M 8 -1 Q ${L * 0.5} -15 ${L - 18} -7`;
const VEIAS = `M ${L * 0.26} -9 L ${L * 0.4} ${-W * 0.52} M ${L * 0.48} -13 L ${L * 0.62} ${-W * 0.5} M ${L * 0.36} -10 L ${L * 0.5} ${W * 0.3} M ${L * 0.58} -12 L ${L * 0.7} ${W * 0.2}`;

const PASSOS = ["Negócio", "Marca", "Páginas", "Conteúdo", "Contato"] as const;
/** The five notes: when each leaf opens. */
export const FOLHAS_EM = [25.3, 25.56, 25.82, 26.04, 26.26] as const;
const FOLHAS_U = [0.3, 0.45, 0.6, 0.76, 0.9] as const;

const Folha: React.FC<{
  readonly p: P & { ang: number };
  readonly lado: 1 | -1;
  readonly abre: number;
  readonly s: number;
  readonly vento: number;
  readonly texto?: string;
  readonly numero?: number;
  readonly rotulo?: number;
  readonly afasta?: number;
}> = ({ p, lado, abre, s, vento, texto, numero, rotulo = 0, afasta = 300 }) => {
  if (abre <= 0.004) return null;
  const a = Math.min(1.08, abre);
  return (
    <g transform={`translate(${p.x} ${p.y})`}>
      <g
        transform={`scale(${lado} 1) rotate(${lerp(-78, -16, a) + vento}) scale(${s * lerp(0.35, 1, a)} ${s * lerp(0.2, 1, a)})`}
        opacity={Math.min(1, abre * 5)}
      >
        <path d={LEAF} fill="url(#folhaP)" />
        <path
          d={RIB}
          stroke="#CFE6D3"
          strokeWidth={3.2}
          strokeLinecap="round"
          fill="none"
          opacity={0.75}
        />
        <path
          d={VEIAS}
          stroke="#CFE6D3"
          strokeWidth={1.8}
          strokeLinecap="round"
          fill="none"
          opacity={0.4}
        />
      </g>
      {texto ? (
        <g
          transform={`translate(${lado * afasta} ${-66 + (1 - rotulo) * 14})`}
          opacity={rotulo}
          fontFamily={textFont}
          textAnchor={lado === 1 ? "start" : "end"}
        >
          <text fontSize={78} fontWeight={700} fill={brand.leaf} y={-2}>
            {numero}
          </text>
          <text fontSize={44} fontWeight={600} fill={brand.ink} y={48}>
            {texto}
          </text>
        </g>
      ) : null}
    </g>
  );
};

/** Height (screen y) of the growing tip while it pushes the chat up. */
export const pontaSubindo = (t: number) =>
  keyed(t, [
    [15.86, 2010],
    [16.12, 1830],
    [16.98, 700, easeInOut],
  ]);

/** The plant leaves downwards once the looks are out. */
const desce = (t: number) => ramp(t, 27.2, 28.0, (x) => x * x * (2 - x));

export const velocidadePlanta = (t: number) =>
  t < 20 ? velocidade(pontaSubindo, t) : velocidade(desce, t) * 1500;

export const Planta: React.FC<{ readonly t: number }> = ({ t }) => {
  if (t < 15.84 || t > 28.2) return null;
  const lado = ramp(t, 16.72, 17.5); // leans out of the way, to the phone's left edge
  const centro = ramp(t, 23.1, 24.5); // comes back to the middle
  const some = desce(t);
  const vento = Math.sin(t * 1.9) * 2 + Math.sin(t * 3.1 + 1) * 1;
  const topo = pontaSubindo(t);
  const base = { x: lerp(lerp(540, 92, lado), 540, centro), y: 1990 };
  const ponta = {
    x: lerp(lerp(540, 78, lado), 548, centro) + vento * 3,
    y: lerp(lerp(topo, 820, lado), 690, centro),
  };
  const altura = base.y - ponta.y;
  const b = {
    x: base.x + lerp(lerp(36, -44, lado), -78, centro),
    y: base.y - altura * 0.34,
  };
  const c = {
    x: ponta.x + lerp(lerp(-30, 40, lado), 92, centro),
    y: ponta.y + altura * 0.34,
  };
  const N = 44;
  const esq: string[] = [];
  const dir: string[] = [];
  for (let i = 0; i <= N; i++) {
    const p = ponto(base, b, c, ponta, i / N);
    const g = lerp(lerp(13, 19, centro), lerp(4.5, 6, centro), (i / N) ** 1.3);
    const r = ((p.ang + 90) * Math.PI) / 180;
    esq.push(`${p.x + Math.cos(r) * g} ${p.y + Math.sin(r) * g}`);
    dir.unshift(`${p.x - Math.cos(r) * g} ${p.y - Math.sin(r) * g}`);
  }
  const pt = ponto(base, b, c, ponta, 1);
  const broto = mola(t, 16.0, 2, 0.6);
  const baixo = ramp(t, 26.85, 27.1);
  return (
    <svg
      viewBox="0 0 1080 1920"
      width={1080}
      height={1920}
      style={{
        position: "absolute",
        inset: 0,
        overflow: "visible",
        translate: `0px ${some * 1500}px`,
      }}
      aria-hidden
    >
      <defs>
        <linearGradient id="folhaP" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor={brand.leafDeep} />
          <stop offset="1" stopColor="#3B8E59" />
        </linearGradient>
        <linearGradient id="cauleP" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3F8059" />
          <stop offset="1" stopColor={brand.stem} />
        </linearGradient>
      </defs>
      <path
        d={`M ${esq.join(" L ")} L ${dir.join(" L ")} Z`}
        fill="url(#cauleP)"
      />
      {/* While it leans by the phone it has two small leaves of its own */}
      {[0.5, 0.74].map((u, i) => (
        <Folha
          key={u}
          p={ponto(base, b, c, ponta, u)}
          lado={i ? 1 : -1}
          abre={mola(t, 16.75 + i * 0.16, 1.9, 0.62) * (1 - centro)}
          s={0.62}
          vento={vento * (i ? -1 : 1)}
        />
      ))}
      {PASSOS.map((nome, i) => (
        <Folha
          key={nome}
          p={ponto(base, b, c, ponta, FOLHAS_U[i])}
          lado={i % 2 ? -1 : 1}
          abre={mola(t, FOLHAS_EM[i], 2, 0.58)}
          s={1.5 - i * 0.09}
          vento={vento * (i % 2 ? 1 : -1)}
          texto={nome}
          numero={i + 1}
          afasta={336 - i * 18}
          rotulo={
            ramp(t, FOLHAS_EM[i] + 0.06, FOLHAS_EM[i] + 0.3) * (1 - baixo)
          }
        />
      ))}
      {/* The brand's sprout at the tip */}
      <g
        transform={`translate(${pt.x} ${pt.y + 8}) rotate(${(pt.ang + 90) * 0.6}) scale(${lerp(lerp(3, 7.6, broto), 10.5, centro)})`}
      >
        <g transform="translate(-12 -13)">
          <path
            d="M12 13C12 8 8.5 5 3 5c0 5.5 3.5 8 9 8Z"
            fill={brand.leaf}
            transform={`rotate(${vento + 30 * (1 - broto)} 12 13)`}
          />
          <path
            d="M12 11c0-4.5 3-7.5 9-7.5 0 5-3 7.5-9 7.5Z"
            fill="#6FA982"
            transform={`translate(0 2) rotate(${-vento - 30 * (1 - broto)} 12 11)`}
          />
        </g>
      </g>
    </svg>
  );
};
