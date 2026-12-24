import type { IconName } from "../icons.js";
import type { Family } from "../v1.2/index.js";
import type { SiteConfig13Input } from "./form13.js";
import type { SiteConfig13 } from "./site-config.js";

// E63 (docs/schema-1.3.md, "Fine finish"): the details a visitor reads as careless, put right for
// directions drawn since. Written by the build only; a stored config without the marker is drawn
// as it always was.

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/**
 * The start of a word -> its icon, by family; first match wins. A trailing space matches the whole
 * word only ("som" is not "sombrinha").
 */
const iconWords: Partial<Record<Family, [string, IconName][]>> = {
  food: [
    ["pao|paes|baguete|sonho|croissant", "bread"],
    ["bolo|torta|doce|brigadeiro|cupcake|sobremesa", "cake"],
    ["cafe|cappuccino|cha |chas ", "coffee"],
  ],
  beauty: [
    ["corte|cabelo|barba|escova|tranca|penteado", "scissors"],
    ["hidrata|limpeza|massagem|lavagem|banho", "droplets"],
  ],
  health: [
    ["consulta |consultas |avalia|exame|check", "stethoscope"],
    ["pilates|treino|exerc|fortalec|academia", "dumbbell"],
  ],
  automotive: [
    ["carro|automovel|veiculo", "car"],
    ["oleo|lavagem|arrefec|higieniz", "droplets"],
    ["eletric|bateria|injecao|farol", "zap"],
    ["funilaria|martelinho|lanternagem", "hammer"],
    ["pintura|polimento", "paint-roller"],
  ],
  "home-services": [
    ["eletric|tomada|chuveiro|ilumina|luz |disjuntor|quadro de luz|quadro de distrib", "zap"],
    ["encan|hidraul|vazamento|desentup|limpeza|caixa d", "droplets"],
    ["pintura|pintor", "paint-roller"],
    ["jardi|grama|poda|paisag", "leaf"],
    ["reforma|obra|marcen|movei|montagem", "hammer"],
  ],
  retail: [
    ["roupa|vestid|camis|calca |calcas |moda |blusa", "shirt"],
    ["presente|cesta|kit", "gift"],
    ["flor|buque|planta |plantas |arranjo|vaso ", "leaf"],
  ],
  education: [
    ["ingles|espanhol|frances|idioma|convers", "languages"],
    ["musica|violao|piano|canto", "music"],
    ["reforco|leitura|redacao", "book-open"],
  ],
  professionals: [
    ["imposto|contab|folha|fiscal|financ", "calculator"],
    ["advoc|jurid|direito|acao|defesa", "scale"],
    ["contrato|abertura|document|declara|certid", "file-text"],
  ],
  "events-creative": [
    ["festa|aniversario|casamento|debutante", "party-popper"],
    ["foto|ensaio|filmagem|video", "camera"],
    ["musica|som |dj |djs |banda", "music"],
    ["buffet|jantar|almoco|coquetel|churras", "utensils"],
    ["lembranc|convite|presente", "gift"],
  ],
  "pet-agro-institutions": [
    ["tosa|corte", "scissors"],
    ["banho|higien", "droplets"],
    ["consulta |consultas |vacina|veterin", "stethoscope"],
    ["cao |caes |gato|pet |filhote|passeio", "paw-print"],
    ["muda |mudas |racao|semente|adubo|planta |plantas ", "leaf"],
  ],
};

/** What an item without a known word gets: any of these suits any item of the family. */
const familyIcons: Record<Family, readonly [IconName, ...IconName[]]> = {
  food: ["utensils"],
  beauty: ["sparkles", "heart"],
  health: ["heart-pulse", "heart"],
  automotive: ["wrench"],
  "home-services": ["house", "wrench"],
  retail: ["shopping-bag"],
  education: ["graduation-cap", "star"],
  professionals: ["briefcase"],
  "events-creative": ["sparkles", "heart"],
  "pet-agro-institutions": ["heart", "star"],
};

export function iconForItem(family: Family, name: string, index: number): IconName {
  const text = ` ${plain(name)} `;
  const known = iconWords[family]?.find(([words]) =>
    words.split("|").some((word) => text.includes(` ${word}`)),
  );
  const pool = familyIcons[family];
  return known?.[1] ?? pool[index % pool.length] ?? pool[0];
}

/** Reasons to choose the business: about when, where and how, never a product. */
function iconForReason(title: string, index: number): IconName {
  const text = ` ${plain(title)} `;
  if (/ (horario|rapid|pontual|prazo|agil|hora)/.test(text)) return "clock";
  if (/ (perto|bairro|centro|entrega|local|regiao)/.test(text)) return "pin";
  if (/ (atend|convers|equipe|familia)/.test(text)) return "chat";
  return (["star", "check", "heart"] as const)[index % 3] ?? "star";
}

/**
 * An about with no photo that only says the hero's line again: the page plan leaves it out. Read
 * at every build, after the copy and the client's edits, so nothing the client wrote is lost.
 */
export function repeatsHero(config: SiteConfig13): boolean {
  if (config.design.finish !== "fine") return false;
  const hero = config.sections.find((section) => section.id === "hero");
  const about = config.sections.find((section) => section.id === "sobre");
  if (hero?.id !== "hero" || about?.id !== "sobre" || about.content.image) return false;
  if (config.ai.userEditedFields.includes("sections.sobre.content.text")) return false;
  const line = plain(hero.content.subtitle ?? "");
  return line !== "" && plain(about.content.text) === line;
}

export function withFineFinish<T extends SiteConfig13 | SiteConfig13Input>(config: T): T {
  const { family } = config.business;
  const sections = config.sections.map((section) => {
    if (section.id === "servicos") {
      const items = section.content.items.map((item, index) => ({
        ...item,
        icon: iconForItem(family, item.name, index),
      }));
      return { ...section, content: { ...section.content, items } };
    }
    if (section.id === "diferenciais") {
      const items = section.content.items.map((item, index) => ({
        ...item,
        icon: iconForReason(item.title, index),
      }));
      return { ...section, content: { ...section.content, items } };
    }
    return section;
  });
  return { ...config, sections, design: { ...config.design, finish: "fine" as const } } as T;
}
