import type { Family } from "./taxonomy.js";

// The photo tip (E41): real photos make the site the client's own. Data, not JSX; pt-BR.

/** The full tip, next to the photo upload. */
export const photoTip =
  "Fotos reais deixam o site com a sua cara. Use fotos do seu espaço, dos seus produtos e do seu trabalho, com boa luz e sem filtro. Evite imagens da internet. Para a capa, uma foto deitada funciona melhor.";

/** The short version, on the finished site when the client sent no photo. */
export const photoTipShort =
  "Seu site ficaria mais com a sua cara com fotos reais do seu espaço, dos seus produtos ou do seu trabalho.";

/** E64: what to photograph, by family. Things most businesses of the kind really have. */
export const photoIdeas: Record<Family, string> = {
  food: "o prato mais pedido de perto, o balcão, a cozinha em movimento e a fachada",
  beauty: "o espaço arrumado, as mãos trabalhando, os produtos que você usa e a fachada",
  health: "a recepção, a sala de atendimento, você ou a equipe e a fachada. Nunca pacientes",
  automotive: "o carro no elevador, as ferramentas, a equipe trabalhando e a fachada",
  "home-services": "um trabalho pronto, um trabalho em andamento, suas ferramentas e você",
  retail: "a vitrine, os produtos mais vendidos, o interior da loja e a fachada",
  education: "a sala, o material de estudo, você explicando e a fachada",
  professionals: "você na sua mesa, a sala de reunião, um detalhe do trabalho e a entrada",
  "events-creative": "um trabalho pronto, a montagem, um detalhe de perto e a equipe",
  "pet-agro-institutions": "o espaço, os animais ou a produção, a equipe e a entrada",
};

/** E64: one line above the item photos. */
export const itemPhotoTip = "Use luz do dia, um fundo liso e mostre o item inteiro.";
