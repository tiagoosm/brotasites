import type { Personality } from "@brotasites/catalog";
import type { Family } from "@brotasites/schema/v1.2";
import type { EngineInput } from "./input.js";

// E62: where the 3 directions of a round start. Trades that ask for the same feel share a group,
// and each group has several trios of personalities (in the order of the directions): the round's
// seed picks one, and the art director reads them as suggestions. What the client said about the
// business always comes first (`directionPersonalities`).

export type Trio = readonly [Personality, Personality, Personality];

interface Group {
  /** The categories of the group; the family's first group takes the ones no other lists. */
  categories?: string;
  trios: readonly Trio[];
}

const groups: Record<Family, readonly Group[]> = {
  food: [
    {
      trios: [
        ["acolhedor", "moderno", "elegante"],
        ["robusto", "acolhedor", "moderno"],
        ["moderno", "acolhedor", "ousado"],
        ["acolhedor", "ousado", "elegante"],
      ],
    },
    {
      // Quick bites, street food and bars.
      categories:
        "lanchonete food-truck hot-dog acai-sorveteria acai-delivery espetinho pastelaria salgaderia casa-de-sucos comida-mexicana bar-petiscos cervejaria-artesanal distribuidora-bebidas tapiocaria pizzaria",
      trios: [
        ["ousado", "robusto", "moderno"],
        ["robusto", "ousado", "acolhedor"],
        ["moderno", "ousado", "acolhedor"],
        ["ousado", "acolhedor", "robusto"],
      ],
    },
    {
      // A treat or an occasion.
      categories:
        "confeitaria doces-encomenda chocolateria cafeteria cafe-colonial queijaria emporio japones comida-italiana buffet-domicilio frutos-do-mar churrascaria",
      trios: [
        ["elegante", "acolhedor", "moderno"],
        ["acolhedor", "elegante", "ousado"],
        ["elegante", "robusto", "acolhedor"],
        ["moderno", "elegante", "acolhedor"],
      ],
    },
  ],
  beauty: [
    {
      trios: [
        ["elegante", "moderno", "ousado"],
        ["moderno", "elegante", "acolhedor"],
        ["elegante", "acolhedor", "moderno"],
        ["acolhedor", "ousado", "elegante"],
      ],
    },
    {
      categories:
        "barbearia barbearia-classica barbearia-delivery barbearia-infantil salao-masculino camuflagem-capilar tatuagem-piercing",
      trios: [
        ["robusto", "moderno", "elegante"],
        ["robusto", "elegante", "ousado"],
        ["moderno", "robusto", "ousado"],
        ["elegante", "robusto", "moderno"],
      ],
    },
    {
      // Care and rest.
      categories:
        "massagem-spa massagem-modeladora massagem-shiatsu sauna spa-dos-pes estetica podologia terapia-capilar",
      trios: [
        ["acolhedor", "elegante", "moderno"],
        ["elegante", "acolhedor", "robusto"],
        ["moderno", "acolhedor", "elegante"],
      ],
    },
  ],
  health: [
    {
      trios: [
        ["acolhedor", "moderno", "elegante"],
        ["moderno", "acolhedor", "elegante"],
        ["elegante", "moderno", "acolhedor"],
        ["moderno", "elegante", "acolhedor"],
      ],
    },
    {
      // Care that starts with a conversation.
      categories:
        "psicologia terapias-integrativas nutricao fonoaudiologia terapia-ocupacional psiquiatria psicopedagogia neuropsicologia pediatria",
      trios: [
        ["acolhedor", "elegante", "moderno"],
        ["elegante", "acolhedor", "moderno"],
        ["moderno", "acolhedor", "elegante"],
        ["acolhedor", "moderno", "elegante"],
      ],
    },
    {
      // Movement, and animals.
      categories:
        "fisioterapia fisioterapia-domiciliar pilates-personal educador-fisico ortopedia veterinario clinica-veterinaria-24h",
      trios: [
        ["moderno", "acolhedor", "robusto"],
        ["robusto", "moderno", "acolhedor"],
        ["acolhedor", "moderno", "robusto"],
        ["moderno", "robusto", "elegante"],
      ],
    },
  ],
  automotive: [
    {
      trios: [
        ["robusto", "moderno", "elegante"],
        ["moderno", "robusto", "ousado"],
        ["robusto", "ousado", "moderno"],
        ["robusto", "acolhedor", "moderno"],
      ],
    },
    {
      // How the car looks.
      categories:
        "lava-jato martelinho-polimento som-insulfilme estofaria-automotiva envelopamento higienizacao-automotiva capotaria acessorios-moto acessorios-automotivos loja-carros aluguel-carros",
      trios: [
        ["moderno", "elegante", "robusto"],
        ["ousado", "moderno", "robusto"],
        ["elegante", "robusto", "moderno"],
        ["robusto", "elegante", "ousado"],
      ],
    },
    {
      // Services around the car, not the workshop.
      categories:
        "autoescola despachante-veicular estacionamento rastreamento vistoria-veicular motoboy bicicletaria",
      trios: [
        ["moderno", "acolhedor", "robusto"],
        ["moderno", "ousado", "acolhedor"],
        ["acolhedor", "moderno", "robusto"],
      ],
    },
  ],
  "home-services": [
    {
      trios: [
        ["moderno", "robusto", "acolhedor"],
        ["robusto", "moderno", "acolhedor"],
        ["robusto", "ousado", "moderno"],
        ["acolhedor", "moderno", "robusto"],
      ],
    },
    {
      // Care of the house and of clothes.
      categories:
        "limpeza limpeza-comercial passadeira lavanderia lavagem-estofados costureira sapateiro jardinagem conserto-relogios tapeceiro",
      trios: [
        ["acolhedor", "moderno", "elegante"],
        ["moderno", "acolhedor", "ousado"],
        ["acolhedor", "elegante", "moderno"],
      ],
    },
    {
      // Work the client keeps looking at.
      categories:
        "marcenaria arquitetura-paisagismo cortinas-persianas gesso-drywall pisos-revestimentos serralheria-vidracaria piscinas-construcao",
      trios: [
        ["elegante", "moderno", "robusto"],
        ["moderno", "elegante", "acolhedor"],
        ["robusto", "elegante", "moderno"],
      ],
    },
  ],
  retail: [
    {
      trios: [
        ["moderno", "acolhedor", "ousado"],
        ["acolhedor", "moderno", "elegante"],
        ["ousado", "moderno", "acolhedor"],
        ["moderno", "robusto", "acolhedor"],
      ],
    },
    {
      // Fashion, gifts and the home.
      categories:
        "roupas calcados joalheria otica perfumaria moda-fitness moda-plus-size lingerie bolsas-acessorios relojoaria loja-noivas loja-cosmeticos-naturais moveis-decoracao loja-artigos-casa adega floricultura presentes",
      trios: [
        ["elegante", "moderno", "ousado"],
        ["moderno", "elegante", "acolhedor"],
        ["ousado", "elegante", "moderno"],
        ["acolhedor", "elegante", "ousado"],
      ],
    },
    {
      // For children.
      categories: "moda-infantil brinquedos loja-bebe",
      trios: [
        ["acolhedor", "ousado", "moderno"],
        ["ousado", "acolhedor", "moderno"],
        ["moderno", "acolhedor", "ousado"],
      ],
    },
    {
      // Supplies and equipment.
      categories:
        "material-construcao ferragens tintas eletrica-hidraulica eletronicos celulares loja-agro-jardim loja-pesca embalagens suplementos loja-esportes loja-revestimentos",
      trios: [
        ["robusto", "moderno", "acolhedor"],
        ["moderno", "robusto", "ousado"],
        ["robusto", "ousado", "moderno"],
      ],
    },
  ],
  education: [
    {
      trios: [
        ["acolhedor", "moderno", "ousado"],
        ["moderno", "acolhedor", "elegante"],
        ["acolhedor", "ousado", "moderno"],
        ["moderno", "elegante", "acolhedor"],
      ],
    },
    {
      // Sport; the first four were the only category profiles before E62.
      categories:
        "artes-marciais escolinha-esportes natacao academia muay-thai jiu-jitsu boxe mma crossfit escolinha-futebol escola-tenis escola-surf escola-equitacao ginastica patinacao tiro-com-arco volei-praia corrida-grupo aula-direcao-moto",
      trios: [
        ["robusto", "ousado", "moderno"],
        ["ousado", "robusto", "moderno"],
        ["moderno", "acolhedor", "robusto"],
        ["robusto", "moderno", "ousado"],
        ["moderno", "robusto", "acolhedor"],
      ],
    },
    {
      // Arts and crafts.
      categories:
        "musica danca artes-visuais teatro canto escola-circo escola-gastronomia escola-costura escola-fotografia escola-musica-infantil escola-dj",
      trios: [
        ["ousado", "acolhedor", "moderno"],
        ["acolhedor", "ousado", "elegante"],
        ["elegante", "ousado", "acolhedor"],
        ["moderno", "ousado", "acolhedor"],
      ],
    },
    {
      // Calm and close attention.
      categories: "yoga meditacao hidroginastica educacao-especial escola-libras alfabetizacao",
      trios: [
        ["acolhedor", "elegante", "moderno"],
        ["moderno", "acolhedor", "elegante"],
        ["elegante", "acolhedor", "moderno"],
      ],
    },
  ],
  professionals: [
    {
      trios: [
        ["elegante", "moderno", "acolhedor"],
        ["moderno", "elegante", "robusto"],
        ["elegante", "robusto", "moderno"],
        ["moderno", "acolhedor", "elegante"],
      ],
    },
    {
      // Creative work.
      categories:
        "fotografo-videomaker designer-grafico marketing-digital desenvolvedor redator grafica designer-moda fotografo-produto editor-video locutor web-designer",
      trios: [
        ["ousado", "moderno", "elegante"],
        ["moderno", "ousado", "elegante"],
        ["elegante", "ousado", "moderno"],
        ["moderno", "elegante", "ousado"],
      ],
    },
    {
      // People who look after people, trips and homes.
      categories:
        "cuidadores babysitter pet-sitter-profissional personal-organizer motorista-particular transporte-escolar transporte-passageiros agencia-viagens assessoria-casamentos",
      trios: [
        ["acolhedor", "moderno", "elegante"],
        ["moderno", "acolhedor", "ousado"],
        ["acolhedor", "elegante", "moderno"],
      ],
    },
  ],
  "events-creative": [
    {
      trios: [
        ["ousado", "acolhedor", "elegante"],
        ["acolhedor", "ousado", "moderno"],
        ["ousado", "moderno", "acolhedor"],
        ["elegante", "ousado", "acolhedor"],
      ],
    },
    {
      // Weddings and ceremonies.
      categories:
        "mini-wedding decoracao-cerimonial casamento-religioso flores-eventos convites aluguel-trajes",
      trios: [
        ["elegante", "acolhedor", "moderno"],
        ["acolhedor", "elegante", "ousado"],
        ["elegante", "moderno", "acolhedor"],
      ],
    },
    {
      // Places to stay and to celebrate.
      categories:
        "espaco-eventos pousada-chale chacara-aluguel camping hotel-fazenda turismo-local passeio-barco guia-pesca",
      trios: [
        ["elegante", "acolhedor", "ousado"],
        ["acolhedor", "elegante", "moderno"],
        ["acolhedor", "robusto", "elegante"],
        ["elegante", "moderno", "acolhedor"],
      ],
    },
    {
      // Studios and makers.
      categories:
        "fotografo-eventos filmagem-eventos estudio-gravacao estudio-fotografico artista-plastico ceramica artesanato-atelie quadros-molduras oficinas marcenaria-artistica velas-sabonetes bijuteria-artesanal tatuagem-artistica serigrafia estamparia confeccao",
      trios: [
        ["elegante", "moderno", "ousado"],
        ["acolhedor", "elegante", "ousado"],
        ["ousado", "elegante", "moderno"],
        ["moderno", "acolhedor", "ousado"],
      ],
    },
  ],
  "pet-agro-institutions": [
    {
      trios: [
        ["acolhedor", "moderno", "ousado"],
        ["moderno", "acolhedor", "robusto"],
        ["acolhedor", "ousado", "moderno"],
        ["ousado", "acolhedor", "moderno"],
      ],
    },
    {
      // The countryside and what it makes.
      categories:
        "agropecuaria produtor-rural feiras viveiro-mudas horta-organica apicultura ovos-caipiras leite-derivados cafe-produtor cachaca-alambique vinicola piscicultura maquinas-agricolas veterinario-rural haras-cavalos ferrador paisagismo-rural floricultura-produtor",
      trios: [
        ["robusto", "acolhedor", "moderno"],
        ["acolhedor", "robusto", "elegante"],
        ["robusto", "elegante", "acolhedor"],
        ["moderno", "robusto", "acolhedor"],
      ],
    },
    {
      // Churches, clubs, homes and associations.
      categories:
        "igreja-templo igreja-evangelica ong-associacao sindicato clube-recreativo grupo-escoteiro casa-repouso biblioteca-comunitaria centro-comunitario",
      trios: [
        ["acolhedor", "elegante", "moderno"],
        ["moderno", "acolhedor", "elegante"],
        ["elegante", "acolhedor", "moderno"],
        ["acolhedor", "moderno", "robusto"],
      ],
    },
  ],
};

/** The trios that suit a business; the art director reads them as suggestions, never an order. */
export function startingTrios(input: Pick<EngineInput, "category" | "family">): readonly Trio[] {
  const [general, ...special] = groups[input.family];
  const own = special.find((group) => group.categories?.split(" ").includes(input.category));
  return (own ?? (general as Group)).trios;
}

/** Every category id a group names, by family (checked against the taxonomy in the tests). */
export const groupedCategories: readonly { family: Family; id: string }[] = (
  Object.entries(groups) as [Family, readonly Group[]][]
).flatMap(([family, list]) =>
  list.flatMap((group) => (group.categories?.split(" ") ?? []).map((id) => ({ family, id }))),
);
