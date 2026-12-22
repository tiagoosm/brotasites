import { FOLHAS_EM } from "./Planta";
import { ENVIO_EM, MENSAGENS_EM, PERGUNTAS_EM, TOQUE_EM } from "./Celular";

export type Som = { em: number; arquivo: string; nome: string; volume: number };

// Recorded sounds only, always well under the voice, each one tied to something that moves.
// Files are normalized to -3 dBFS; `volume` sets how far below the voice they sit.
const som = (
  em: number,
  arquivo: string,
  nome: string,
  volume: number,
): Som => ({
  em,
  arquivo: `${arquivo}.m4a`,
  nome,
  volume,
});

export const SONS: readonly Som[] = [
  som(1.37, "porta-fecha", "Porta desce", 0.34),
  som(2.86, "mechanical-latch-heavy", "Trinco", 0.256),
  som(3.28, "click-tap-soft", "Poste acende", 0.224),
  som(3.62, "passos-chega", "Passos chegando", 0.312),
  som(5.1, "whoosh-slow-soft", "Câmera na placa", 0.117),
  som(7.1, "passos-vai", "Passos indo embora", 0.288),
  som(8.62, "whoosh-medium-soft", "Celular sobe", 0.132),
  // Seven customers: pings and vibrations alternate and get lighter, so they never drum.
  ...MENSAGENS_EM.map((em, i) =>
    i === 1 || i === 4
      ? som(em, "phone-vibrate-table", "Vibra", 0.091)
      : som(
          em,
          "notification-message-in-soft",
          "Mensagem",
          [0.13, 0, 0.11, 0.085, 0, 0.08, 0.1][i],
        ),
  ),
  ...PERGUNTAS_EM.map((em, i) =>
    som(em, "notification-message-in-clear", "Pergunta", [0.13, 0.11, 0.13][i]),
  ),
  som(15.95, "folhas", "Broto sobe", 0.234),
  som(16.05, "porta-abre", "Porta sobe", 0.24),
  som(17.02, "swish-soft", "Rola a página", 0.12),
  som(17.98, "swish-soft", "Rola a página", 0.108),
  som(19.18, "click-tap-soft", "Poste acende", 0.16),
  som(20.02, "swish-soft", "Volta ao topo", 0.108),
  som(TOQUE_EM, "click-tap-medium", "Toque", 0.36),
  som(ENVIO_EM, "pop-small-bubble", "Mensagem enviada", 0.16),
  som(23.05, "whoosh-slow-soft", "Câmera sobe", 0.13),
  ...FOLHAS_EM.map((em, i) =>
    som(em, `tone-step-${i + 1}`, `Folha ${i + 1}`, 0.1),
  ),
  som(27.0, "swish-soft", "Direções", 0.144),
  som(28.06, "whoosh-medium-soft", "Escolhe", 0.121),
  som(28.9, "swish-soft", "Rola a página", 0.096),
  som(31.42, "notification-success-warm", "Publicado", 0.13),
  som(32.1, "whoosh-slow-soft", "Volta para a rua", 0.13),
  som(33.13, "porta-fecha", "Porta desce de novo", 0.221),
  som(34.62, "mechanical-latch-heavy", "Trinco", 0.16),
  som(34.75, "passos-chega", "Alguém chega", 0.192),
  som(36.5, "folhas", "Folhas do broto", 0.18),
  som(36.95, "tone-ding-low", "Fim", 0.117),
];
