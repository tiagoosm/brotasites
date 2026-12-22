import type React from "react";
import { Img, interpolateColors, staticFile } from "remotion";
import { brand, textFont } from "../brand/tokens";
import { Arrasto, velocidade } from "./Arrasto";
import {
  easeDrawer,
  easeInOut,
  easeOut,
  keyed,
  lerp,
  mola,
  ramp,
} from "./tempo";

export const CEL = { w: 720, h: 1520, borda: 14, raio: 92 } as const;
const K = (CEL.w - 2 * CEL.borda) / 390;
const VISTA = (CEL.h - 2 * CEL.borda) / K;
const BARRA = 84;

/** One incoming message per customer: same questions, all day long. */
const CLIENTES = [
  {
    em: 9.35,
    hora: "08:04",
    nome: "Carla",
    msg: "Oi! Que horas vocês abrem?",
    cor: "#B9D4C0",
  },
  {
    em: 10.05,
    hora: "09:31",
    nome: "Rafael",
    msg: "Aonde fica a loja?",
    cor: "#E7CFA4",
  },
  {
    em: 10.72,
    hora: "11:12",
    nome: "Dona Lúcia",
    msg: "Quanto custa o bolo?",
    cor: "#D9B7B2",
  },
  {
    em: 11.24,
    hora: "13:47",
    nome: "Bruno",
    msg: "Vocês abrem no sábado?",
    cor: "#B6C6DB",
  },
  {
    em: 11.66,
    hora: "16:20",
    nome: "Marcos",
    msg: "Me manda o endereço?",
    cor: "#CDBFDD",
  },
  {
    em: 12.0,
    hora: "19:05",
    nome: "Paula",
    msg: "Qual o valor da torta?",
    cor: "#C9D8A8",
  },
  {
    em: 12.3,
    hora: "21:38",
    nome: "Igor",
    msg: "Que horas que abre?",
    cor: "#E9C3A6",
  },
] as const;
export const MENSAGENS_EM = CLIENTES.map((c) => c.em);
export const PERGUNTAS_EM = [13.12, 14.02, 14.92] as const;
export const TOQUE_EM = 22.34;
export const ENVIO_EM = 22.72;
const LINHA = 90;
/** Older chats, already read, so the day starts like a real phone. */
const ANTIGAS = [
  {
    nome: "Fornecedor de farinha",
    msg: "Entrega confirmada pra quinta.",
    cor: "#DADFD8",
  },
  { nome: "Família", msg: "Bom dia, gente", cor: "#E3DDCF" },
  { nome: "Contador", msg: "Recebi os documentos.", cor: "#D5DBE0" },
] as const;

const relogio = (t: number) => {
  if (t > 16.5)
    return t < 24
      ? t < 18.8
        ? "14:10"
        : t < 19.95
          ? "23:42"
          : "23:43"
      : "10:15";
  const min = keyed(t, [
    [9.0, 480, (x) => x],
    ...CLIENTES.map((c) => {
      const [h, m] = c.hora.split(":").map(Number);
      return [c.em, h * 60 + m, (x: number) => x] as const;
    }),
    [15.5, 1300, (x) => x],
  ]);
  const h = Math.floor(min / 60);
  return `${String(h).padStart(2, "0")}:${String(Math.floor(min % 60)).padStart(2, "0")}`;
};

const Avatar: React.FC<{ nome: string; cor: string; s: number }> = ({
  nome,
  cor,
  s,
}) => (
  <div
    style={{
      width: s,
      height: s,
      borderRadius: s,
      backgroundColor: cor,
      color: "#3C4A42",
      fontSize: s * 0.42,
      fontWeight: 600,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    }}
  >
    {nome.replace("Dona ", "")[0]}
  </div>
);

const Status: React.FC<{ t: number; cor: string }> = ({ t, cor }) => (
  <div
    style={{
      height: 40,
      padding: "8px 30px 0",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      fontSize: 16,
      fontWeight: 600,
      color: cor,
      fontVariantNumeric: "tabular-nums",
    }}
  >
    <span>{relogio(t)}</span>
    <svg width={54} height={14} viewBox="0 0 54 14" aria-hidden>
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          x={i * 5}
          y={9 - i * 2.6}
          width={3.4}
          height={4 + i * 2.6}
          rx={1}
          fill={cor}
        />
      ))}
      <rect
        x={27}
        y={1.5}
        width={22}
        height={11}
        rx={3.4}
        fill="none"
        stroke={cor}
        strokeWidth={1.2}
      />
      <rect x={29} y={3.5} width={14} height={7} rx={1.8} fill={cor} />
      <rect x={50.4} y={5} width={1.8} height={4} rx={0.9} fill={cor} />
    </svg>
  </div>
);

const Lista: React.FC<{ t: number }> = ({ t }) => {
  const novas = CLIENTES.filter((c) => t >= c.em).length;
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundColor: "#FFFFFF",
        color: "#0A0A0A",
      }}
    >
      <Status t={t} cor="#0A0A0A" />
      <div
        style={{
          padding: "8px 18px 6px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span
          style={{
            fontSize: 29,
            fontWeight: 700,
            color: "#1DAA61",
            letterSpacing: -0.4,
          }}
        >
          WhatsApp
        </span>
        <svg
          width={62}
          height={26}
          viewBox="0 0 62 26"
          fill="none"
          stroke="#0A0A0A"
          strokeWidth={2}
          aria-hidden
        >
          <rect x={2} y={6} width={22} height={16} rx={4} />
          <circle cx={13} cy={14} r={4.4} />
          <g fill="#0A0A0A" stroke="none">
            <circle cx={54} cy={6} r={2.1} />
            <circle cx={54} cy={13} r={2.1} />
            <circle cx={54} cy={20} r={2.1} />
          </g>
        </svg>
      </div>
      <div
        style={{
          display: "flex",
          gap: 8,
          padding: "4px 18px 10px",
          fontSize: 16,
          fontWeight: 500,
        }}
      >
        <span
          style={{
            padding: "5px 14px",
            borderRadius: 20,
            backgroundColor: "#F0F2F1",
            color: "#54656F",
          }}
        >
          Todas
        </span>
        <span
          style={{
            padding: "5px 14px",
            borderRadius: 20,
            backgroundColor: "#D8FDD2",
            color: "#15603E",
          }}
        >
          Não lidas {novas > 0 ? novas : ""}
        </span>
      </div>
      <div style={{ position: "relative", height: 700, overflow: "hidden" }}>
        {CLIENTES.map((c, i) => {
          const p = mola(t, c.em, 2.5, 0.86);
          if (p <= 0) return null;
          const desce = CLIENTES.slice(i + 1).reduce(
            (s, d) => s + mola(t, d.em, 2.5, 0.86),
            0,
          );
          const novo = 1 - ramp(t, c.em + 0.15, c.em + 0.9);
          return (
            <div
              key={c.nome}
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: 0,
                height: LINHA,
                padding: "0 18px",
                display: "flex",
                alignItems: "center",
                gap: 14,
                backgroundColor: interpolateColors(
                  novo,
                  [0, 1],
                  ["#FFFFFF", "#EAF8EC"],
                ),
                opacity: Math.min(1, p * 1.6),
                translate: `0px ${(desce - (1 - p) * 0.55) * LINHA}px`,
                zIndex: 20 - i,
              }}
            >
              <Avatar nome={c.nome} cor={c.cor} s={56} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{ fontSize: 21, fontWeight: 600, lineHeight: 1.25 }}
                >
                  {c.nome}
                </div>
                <div
                  style={{
                    fontSize: 18.5,
                    color: "#3B4A43",
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                  }}
                >
                  {c.msg}
                </div>
              </div>
              <div
                style={{
                  textAlign: "right",
                  fontSize: 14,
                  fontWeight: 600,
                  color: "#1DAA61",
                }}
              >
                {c.hora}
                <div
                  style={{
                    marginTop: 5,
                    marginLeft: "auto",
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: "#1DAA61",
                    color: "#FFF",
                    fontSize: 14,
                    textAlign: "center",
                    lineHeight: "24px",
                  }}
                >
                  1
                </div>
              </div>
            </div>
          );
        })}
        {ANTIGAS.map((c, i) => (
          <div
            key={c.nome}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              top: 0,
              height: LINHA,
              padding: "0 18px",
              display: "flex",
              alignItems: "center",
              gap: 14,
              translate: `0px ${(i + CLIENTES.reduce((s, d) => s + mola(t, d.em, 2.5, 0.86), 0)) * LINHA}px`,
            }}
          >
            <Avatar nome={c.nome} cor={c.cor} s={56} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 21, fontWeight: 600, lineHeight: 1.25 }}>
                {c.nome}
              </div>
              <div
                style={{
                  fontSize: 18.5,
                  color: "#7B8A83",
                  whiteSpace: "nowrap",
                }}
              >
                {c.msg}
              </div>
            </div>
            <div
              style={{
                fontSize: 14,
                color: "#7B8A83",
                alignSelf: "flex-start",
                marginTop: 22,
              }}
            >
              ontem
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

type Balao = { em: number; texto: string; hora: string; meu?: boolean };

const Conversa: React.FC<{
  t: number;
  nome: string;
  cor: string;
  baloes: readonly Balao[];
  digitando: boolean;
  campo: string;
}> = ({ t, nome, cor, baloes, digitando, campo }) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      backgroundColor: "#EFE9E0",
      color: "#0A0A0A",
    }}
  >
    <svg
      width={390}
      height={VISTA}
      style={{ position: "absolute", inset: 0 }}
      aria-hidden
    >
      <defs>
        <pattern
          id="papelZap"
          width={92}
          height={92}
          patternUnits="userSpaceOnUse"
        >
          <g
            fill="none"
            stroke="#D9D0C2"
            strokeWidth={1.5}
            strokeLinecap="round"
          >
            <path d="M12 18 q8 -10 16 0 t16 0" />
            <circle cx={68} cy={20} r={8} />
            <path d="M22 56 l9 -9 l9 9 v12 h-18 z" />
            <path d="M64 54 v16 M56 62 h16" />
          </g>
        </pattern>
      </defs>
      <rect width={390} height={VISTA} fill="url(#papelZap)" />
    </svg>
    <div
      style={{
        position: "relative",
        backgroundColor: "#FFFFFF",
        paddingBottom: 10,
      }}
    >
      <Status t={t} cor="#0A0A0A" />
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "8px 16px 0",
        }}
      >
        <svg
          width={14}
          height={24}
          viewBox="0 0 14 24"
          fill="none"
          stroke="#0A0A0A"
          strokeWidth={2.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M12 3 L3 12 L12 21" />
        </svg>
        <Avatar nome={nome} cor={cor} s={46} />
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 21, fontWeight: 600, lineHeight: 1.15 }}>
            {nome}
          </div>
          <div
            style={{
              fontSize: 15,
              color: digitando ? "#1DAA61" : "#5B6B64",
              fontWeight: digitando ? 600 : 400,
            }}
          >
            {digitando ? "digitando…" : "online"}
          </div>
        </div>
        <svg
          width={64}
          height={24}
          viewBox="0 0 64 24"
          fill="none"
          stroke="#0A0A0A"
          strokeWidth={2}
          strokeLinejoin="round"
          aria-hidden
        >
          <rect x={2} y={5} width={18} height={14} rx={3.5} />
          <path d="M20 10 l7 -4 v12 l-7 -4" />
          <path d="M44 4 c-2 8 6 17 15 16 l1 -5 l-5 -2 l-2 2 c-3 -1 -5 -4 -6 -6 l2 -2 l-2 -4 z" />
        </svg>
      </div>
    </div>
    <div
      style={{
        position: "relative",
        padding: "20px 16px",
        display: "flex",
        flexDirection: "column",
        gap: 14,
      }}
    >
      {baloes.map((b) => {
        const p = mola(t, b.em, 2.6, 0.66);
        return (
          <div
            key={b.texto}
            style={{
              alignSelf: b.meu ? "flex-end" : "flex-start",
              backgroundColor: b.meu ? "#D9FDD3" : "#FFFFFF",
              borderRadius: 20,
              borderTopLeftRadius: b.meu ? 20 : 4,
              borderTopRightRadius: b.meu ? 4 : 20,
              padding: "13px 18px 9px",
              boxShadow: "0 1px 1.5px rgba(11,20,26,.16)",
              transformOrigin: b.meu ? "100% 0%" : "0% 0%",
              scale: String(lerp(0.86, 1, p)),
              opacity: p <= 0 ? 0 : Math.min(1, p * 3),
              translate: `0px ${(1 - p) * 16}px`,
            }}
          >
            <div
              style={{
                fontSize: 32,
                fontWeight: 600,
                lineHeight: 1.18,
                letterSpacing: -0.3,
              }}
            >
              {b.texto}
            </div>
            <div
              style={{
                fontSize: 14,
                color: "#667781",
                textAlign: "right",
                marginTop: 2,
              }}
            >
              {b.hora}
              {b.meu ? (
                <span style={{ color: "#53BDEB", fontWeight: 700 }}> ✓✓</span>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
    {campo ? (
      <div
        style={{
          position: "absolute",
          left: 14,
          right: 14,
          top: 470,
          height: 52,
          borderRadius: 26,
          backgroundColor: "#FFF",
          padding: "0 20px",
          display: "flex",
          alignItems: "center",
          fontSize: 20,
          color: "#0A0A0A",
        }}
      >
        {campo}
      </div>
    ) : null}
  </div>
);

export type Pagina = "site" | "jeito" | "caminho";

/** Scroll of the real page, in CSS pixels of its 390 px wide capture. */
export const rolagem = (t: number) =>
  keyed(t, [
    [16.9, 0],
    [17.32, 2008, easeInOut],
    [17.86, 2064, (x) => x],
    [18.24, 4500, easeInOut],
    [19.84, 4512, (x) => x],
    [20.36, 0, easeInOut],
    [28.75, 0],
    [29.25, 700, easeInOut],
    [29.95, 1010, (x) => x],
    [30.05, 1040, (x) => x],
    [30.62, 0, easeInOut],
    [32.3, 0],
    [33.1, 4522, easeInOut],
  ]);

const Pagina: React.FC<{
  t: number;
  pagina: Pagina;
  publicado: number;
  semBarra: number;
}> = ({ t, pagina, publicado, semBarra }) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      backgroundColor: pagina === "site" ? "#F7F4EE" : "#FFF7E3",
    }}
  >
    <Arrasto
      v={pagina === "site" ? velocidade(rolagem, t) : 0}
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: BARRA * (1 - semBarra),
        bottom: 0,
        overflow: "hidden",
        backgroundColor: "#EFEAE3",
      }}
    >
      <Img
        src={staticFile(`img/porta/${pagina}.jpg`)}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 390,
          height: "auto",
          translate: `0px ${pagina === "site" ? -rolagem(t) : 0}px`,
          willChange: "transform",
        }}
      />
      {pagina === "site" && ((t > 18.82 && t < 24) || t > 32.4) ? (
        // The same page captured at 21:43: it now says "Fechado agora · Abre amanhã às 09:00".
        <Img
          src={staticFile("img/porta/contato-noite.jpg")}
          style={{
            position: "absolute",
            left: 0,
            top: 4250.3,
            width: 390,
            height: "auto",
            translate: `0px ${-rolagem(t)}px`,
            opacity: t > 30 ? 1 : ramp(t, 18.84, 19.1),
            willChange: "transform",
          }}
        />
      ) : null}
    </Arrasto>
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: -BARRA * semBarra,
        height: BARRA,
        backgroundColor: "#FFFFFF",
        borderBottom: "1px solid #E4E8E2",
      }}
    >
      <Status t={t} cor={brand.ink} />
      <div
        style={{
          margin: "2px 16px 0",
          height: 34,
          borderRadius: 17,
          overflow: "hidden",
          position: "relative",
          backgroundColor: "#EEF2EC",
          fontSize: 17,
          fontWeight: 600,
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: brand.leafWash,
            transformOrigin: "0% 50%",
            clipPath: `inset(0 ${(1 - publicado) * 100}% 0 0)`,
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#5B6B64",
            opacity: 1 - ramp(publicado, 0, 0.4),
            translate: `0px ${-publicado * 14}px`,
          }}
        >
          Prévia, só você vê
        </div>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            gap: 8,
            alignItems: "center",
            justifyContent: "center",
            color: brand.leafDeep,
            opacity: ramp(publicado, 0.4, 0.9),
            translate: `0px ${(1 - publicado) * 14}px`,
          }}
        >
          <svg width={13} height={16} viewBox="0 0 13 16" aria-hidden>
            <rect
              x={0.5}
              y={6.5}
              width={12}
              height={9}
              rx={2.4}
              fill={brand.leafDeep}
            />
            <path
              d="M3 7 V4.6 a3.5 3.5 0 0 1 7 0 V7"
              fill="none"
              stroke={brand.leafDeep}
              strokeWidth={1.8}
            />
          </svg>
          doce-lar.brotasites.com
        </div>
      </div>
    </div>
  </div>
);

type CelularProps = {
  readonly t: number;
  readonly cx: number;
  readonly top: number;
  readonly s: number;
  readonly rot?: number;
  readonly pagina?: Pagina;
  readonly opacidade?: number;
  /** 0 phone, 1 the page alone, lit on the door. */
  readonly cartaz?: number;
  readonly altura?: number;
};

/** The chat goes up like the shop door, on the broto's tip. */
const conversaSobe = (t: number) => ramp(t, 16.05, 16.98);

export const Celular: React.FC<CelularProps> = ({
  t,
  cx,
  top,
  s,
  rot = 0,
  pagina = "site",
  opacidade = 1,
  cartaz = 0,
  altura = CEL.h,
}) => {
  const sobe = conversaSobe(t);
  const abreConversa = ramp(t, 12.62, 13.02, easeDrawer);
  const abreZap = ramp(t, 22.44, 22.84, easeDrawer);
  const principal = pagina === "site";
  const publicado = principal ? (t < 25 ? 1 : ramp(t, 31.08, 31.62)) : 0;
  const b = lerp(CEL.borda, 0, cartaz);
  return (
    <div
      style={{
        position: "absolute",
        left: cx - CEL.w / 2,
        top,
        width: CEL.w,
        height: altura,
        borderRadius: lerp(CEL.raio, 18, cartaz),
        backgroundColor: "#0C1410",
        scale: String(s),
        rotate: `${rot}deg`,
        transformOrigin: "50% 0%",
        opacity: opacidade,
        boxShadow: `0 ${lerp(38, 0, cartaz)}px ${lerp(90, 0, cartaz)}px rgba(9,20,14,${lerp(0.34, 0, cartaz)}), 0 0 ${120 * cartaz}px rgba(246,241,228,${0.5 * cartaz})`,
      }}
    >
      <div
        style={{
          position: "absolute",
          left: b,
          right: b,
          top: b,
          bottom: b,
          borderRadius: lerp(CEL.raio - CEL.borda, 18, cartaz),
          overflow: "hidden",
          isolation: "isolate",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 390,
            height: VISTA,
            transformOrigin: "0 0",
            scale: String((CEL.w - 2 * b) / 390),
            fontFamily: textFont,
          }}
        >
          <Pagina
            t={t}
            pagina={pagina}
            publicado={publicado}
            semBarra={cartaz}
          />
          {principal && t > 21.6 && t < 22.75 ? <Toque t={t} /> : null}
          {principal && t < 17 ? (
            <Arrasto
              v={velocidade(conversaSobe, t) * (VISTA + 30)}
              style={{ position: "absolute", inset: 0, overflow: "hidden" }}
            >
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  overflow: "hidden",
                  translate: `0px ${-sobe * (VISTA + 30)}px`,
                }}
              >
                {t < 13.1 ? (
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      translate: `${-abreConversa * 110}px 0px`,
                    }}
                  >
                    <Lista t={t} />
                  </div>
                ) : null}
                {abreConversa > 0 ? (
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      translate: `${(1 - abreConversa) * 390}px 0px`,
                      boxShadow: "0 0 40px rgba(0,0,0,.18)",
                    }}
                  >
                    <Conversa
                      t={t}
                      nome="Igor"
                      cor="#E9C3A6"
                      campo=""
                      digitando={
                        (t > 13.4 && t < 14.02) || (t > 14.3 && t < 14.92)
                      }
                      baloes={[
                        {
                          em: PERGUNTAS_EM[0],
                          texto: "Que horas que abre?",
                          hora: "21:38",
                        },
                        {
                          em: PERGUNTAS_EM[1],
                          texto: "Aonde que fica?",
                          hora: "21:39",
                        },
                        {
                          em: PERGUNTAS_EM[2],
                          texto: "Quanto custa?",
                          hora: "21:40",
                        },
                      ]}
                    />
                  </div>
                ) : null}
              </div>
            </Arrasto>
          ) : null}
          {principal && t > 22.4 && t < 25 ? (
            <div
              style={{
                position: "absolute",
                inset: 0,
                translate: `${(1 - abreZap) * 390}px 0px`,
                boxShadow: "0 0 40px rgba(0,0,0,.18)",
              }}
            >
              <Conversa
                t={t}
                nome="Doce Lar"
                cor="#BFD8C6"
                campo=""
                digitando={t > 23.0}
                baloes={[
                  {
                    em: ENVIO_EM,
                    texto: "Oi! Quero um bolo.",
                    hora: "23:43",
                    meu: true,
                  },
                ]}
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

/** One finger tap on the page's real button (captured at x 16, y 258, 216 x 54). */
const Toque: React.FC<{ t: number }> = ({ t }) => {
  const chega = ramp(t, 21.65, 22.2, easeOut);
  const aperta = ramp(t, 22.22, TOQUE_EM) * (1 - ramp(t, TOQUE_EM, 22.52));
  const onda = ramp(t, TOQUE_EM, 22.74, easeOut);
  const x = lerp(290, 178, chega);
  const y = BARRA + lerp(420, 288, chega);
  return (
    <>
      <div
        style={{
          position: "absolute",
          left: 16,
          top: BARRA + 258,
          width: 216,
          height: 54,
          backgroundColor: "#FFFFFF",
          opacity: 0.22 * aperta,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: x - 60,
          top: y - 60,
          width: 120,
          height: 120,
          borderRadius: 60,
          border: `3px solid ${brand.pollen}`,
          opacity: onda > 0 ? 1 - onda : 0,
          scale: String(lerp(0.45, 1.25, onda)),
        }}
      />
      <div
        style={{
          position: "absolute",
          left: x - 27,
          top: y - 27,
          width: 54,
          height: 54,
          borderRadius: 27,
          backgroundColor: "rgba(20,36,27,.34)",
          border: "3px solid rgba(255,255,255,.92)",
          boxShadow: "0 4px 14px rgba(0,0,0,.25)",
          opacity: chega,
          scale: String(1 - 0.2 * aperta),
        }}
      />
    </>
  );
};
