import type { FormPageId } from "./form.js";
import { categoryInfo, type Family, familyInfo, type SectionId } from "./taxonomy.js";

// E59: which pages step 3 offers. The family says what it recommends (taxonomy.ts) and what
// else can make sense; a category may differ (an emporium sells products, it has no menu).
// Whatever is in neither list is not offered. Reviewed by the owner in the PR of E59 PR 3.

export type PageChoiceId =
  | Extract<SectionId, "sobre" | "servicos" | "galeria" | "depoimentos" | "faq">
  | FormPageId;

/** Sections that are pages, in the order the lists use. They make sense in every trade. */
const always: readonly PageChoiceId[] = ["sobre", "servicos", "galeria", "depoimentos", "faq"];

const rest: readonly FormPageId[] = ["cardapio", "produtos", "cursos-turmas"];

/** The own pages each family can have besides the recommended ones. */
const familyMore: Record<Family, readonly FormPageId[]> = {
  food: ["promocoes", "pacotes", "equipe", "areas-atendidas"],
  beauty: ["pacotes", "promocoes", "portfolio", "areas-atendidas"],
  // Prices and offers are restricted by the health councils: only the exceptions below.
  health: ["areas-atendidas"],
  automotive: ["precos", "pacotes", "promocoes", "marcas", "equipe", "areas-atendidas"],
  "home-services": ["precos", "pacotes", "promocoes", "marcas", "equipe"],
  retail: ["equipe", "areas-atendidas"],
  education: ["pacotes", "promocoes"],
  professionals: ["precos", "pacotes", "equipe", "areas-atendidas"],
  "events-creative": ["precos", "promocoes", "equipe", "areas-atendidas"],
  "pet-agro-institutions": ["precos", "pacotes", "promocoes", "equipe", "areas-atendidas"],
};

export interface PageException {
  categories: readonly string[];
  /** Instead of the family's; the family's own ones move down to "more". */
  recommended?: readonly PageChoiceId[];
  add?: readonly FormPageId[];
  hide?: readonly FormPageId[];
}

const ids = (text: string) => text.split(" ");

/** Each category appears in one exception at most. */
export const pageExceptions: readonly PageException[] = [
  // Food
  {
    categories: ids(
      "hortifruti-acougue acougue distribuidora-bebidas emporio queijaria produtos-naturais temperos",
    ),
    recommended: ["produtos", "promocoes", "sobre"],
    add: ["marcas"],
    hide: ["cardapio", "pacotes"],
  },
  {
    categories: ids("doces-encomenda bolos-caseiros marmitaria comida-congelada buffet-domicilio"),
    recommended: ["cardapio", "pacotes", "sobre", "galeria"],
  },
  {
    categories: ids("chocolateria cervejaria-artesanal paes-artesanais quitandas-mineiras"),
    add: ["produtos"],
  },
  // Beauty
  {
    categories: ids(
      "maquiadora noivas estudio-maquiagem tatuagem-piercing trancas mega-hair design-unhas sobrancelha-cilios camuflagem-capilar",
    ),
    recommended: ["servicos", "portfolio", "precos", "galeria"],
  },
  {
    categories: ids("perfumes-artesanais cosmeticos-loja"),
    recommended: ["produtos", "marcas", "promocoes", "sobre"],
    hide: ["precos", "pacotes", "portfolio", "equipe"],
  },
  {
    categories: ids("maquiagem-cursos"),
    recommended: ["cursos-turmas", "precos", "portfolio", "galeria"],
    hide: ["areas-atendidas"],
  },
  {
    categories: ids("barbearia-delivery maquiagem-domicilio"),
    recommended: ["servicos", "precos", "areas-atendidas", "galeria"],
  },
  {
    categories: ids(
      "massagem-spa massagem-modeladora massagem-shiatsu sauna spa-dos-pes podologia depilacao bronzeamento",
    ),
    hide: ["portfolio"],
  },
  {
    categories: ids("salao-beleza barbearia barbearia-classica"),
    add: ["produtos"],
  },
  // Health
  {
    categories: ids("pilates-personal educador-fisico"),
    recommended: ["servicos", "precos", "sobre", "faq"],
    add: ["pacotes", "cursos-turmas"],
  },
  { categories: ids("terapias-integrativas psicopedagogia"), add: ["precos"] },
  { categories: ids("veterinario clinica-veterinaria-24h"), add: ["precos", "produtos"] },
  {
    categories: ids("enfermagem-domiciliar fisioterapia-domiciliar"),
    recommended: ["servicos", "areas-atendidas", "sobre", "faq"],
  },
  // Automotive
  {
    categories: ids("autopecas acessorios-moto acessorios-automotivos"),
    recommended: ["produtos", "marcas", "promocoes", "sobre"],
    hide: ["antes-depois", "precos", "pacotes"],
  },
  {
    categories: ids("bicicletaria"),
    recommended: ["produtos", "servicos", "marcas", "galeria"],
    hide: ["antes-depois", "pacotes"],
  },
  {
    categories: ids("loja-carros"),
    recommended: ["produtos", "sobre", "galeria"],
    hide: ["antes-depois", "precos", "pacotes", "areas-atendidas"],
  },
  {
    categories: ids("aluguel-carros"),
    recommended: ["servicos", "precos", "galeria", "faq"],
    hide: ["antes-depois", "marcas"],
  },
  {
    categories: ids("autoescola"),
    recommended: ["cursos-turmas", "precos", "equipe", "faq"],
    hide: ["antes-depois", "marcas", "areas-atendidas"],
  },
  {
    categories: ids("guincho motoboy chaveiro-automotivo"),
    recommended: ["servicos", "areas-atendidas", "faq"],
    hide: ["antes-depois", "marcas"],
  },
  {
    categories: ids("estacionamento despachante-veicular vistoria-veicular rastreamento"),
    recommended: ["servicos", "precos", "faq"],
    hide: ["antes-depois", "marcas"],
  },
  { categories: ids("borracharia som-insulfilme"), add: ["produtos"] },
  // Home and technical services
  {
    categories: ids(
      "chaveiro desentupidora dedetizacao mudancas-fretes antenista gas-instalacao passadeira poco-artesiano cameras-seguranca reciclagem-entulho portao-automatico eletrodomesticos-instalacao assistencia-tecnica climatizacao-industrial",
    ),
    recommended: ["servicos", "areas-atendidas", "galeria"],
    hide: ["antes-depois"],
  },
  {
    categories: ids("lavanderia celular-reparo informatica-reparo conserto-relogios afiacao"),
    recommended: ["servicos", "precos", "galeria"],
    hide: ["antes-depois"],
  },
  {
    categories: ids("sapateiro costureira"),
    recommended: ["servicos", "precos", "antes-depois", "galeria"],
  },
  {
    categories: ids(
      "marcenaria serralheria-vidracaria cortinas-persianas toldos-coberturas arquitetura-paisagismo piscinas-construcao",
    ),
    recommended: ["servicos", "portfolio", "areas-atendidas", "galeria"],
  },
  {
    categories: ids(
      "pintor-reformas gesso-drywall pisos-revestimentos telhados vidraceiro jardinagem energia-solar tapeceiro",
    ),
    add: ["portfolio"],
  },
  // Retail
  {
    categories: ids("floricultura presentes artigos-festa papelaria-criativa loja-camisetas"),
    recommended: ["produtos", "pacotes", "promocoes", "sobre"],
    hide: ["marcas"],
  },
  {
    categories: ids("brecho livraria-sebo artesanato-loja loja-religiosa"),
    recommended: ["produtos", "galeria", "sobre"],
    hide: ["marcas"],
  },
  {
    categories: ids("otica joalheria relojoaria celulares loja-instrumentos"),
    recommended: ["produtos", "marcas", "servicos", "sobre"],
  },
  // Education
  {
    categories: ids("creche escola-particular educacao-especial"),
    recommended: ["servicos", "sobre", "equipe", "faq"],
    hide: ["pacotes", "promocoes"],
  },
  {
    categories: ids("reforco-escolar idiomas musica alfabetizacao aula-direcao-moto"),
    add: ["areas-atendidas"],
  },
  // Professionals
  {
    categories: ids(
      "arquiteto engenheiro fotografo-videomaker fotografo-produto designer-grafico designer-moda design-interiores escritorio-arquitetura-paisagem web-designer desenvolvedor marketing-digital redator editor-video locutor assessoria-casamentos personal-organizer",
    ),
    recommended: ["servicos", "portfolio", "sobre"],
  },
  // The bar association restricts prices and offers.
  {
    categories: ids("advogado advocacia-trabalhista advocacia-familia advocacia-previdenciaria"),
    recommended: ["servicos", "sobre", "equipe", "faq"],
    hide: ["precos", "pacotes"],
  },
  {
    categories: ids("agencia-viagens"),
    recommended: ["pacotes", "servicos", "sobre", "faq"],
    add: ["promocoes"],
  },
  {
    categories: ids("grafica"),
    recommended: ["produtos", "servicos", "portfolio"],
    add: ["promocoes"],
  },
  { categories: ids("consultor-coach"), add: ["cursos-turmas"] },
  { categories: ids("corretor-imoveis"), add: ["produtos"] },
  {
    categories: ids(
      "babysitter cuidadores motorista-particular transporte-escolar transporte-passageiros pet-sitter-profissional",
    ),
    recommended: ["servicos", "areas-atendidas", "sobre", "faq"],
  },
  // Events and creative work
  {
    categories: ids("buffet-festas salgados-doces-festa bolos-festa"),
    recommended: ["cardapio", "pacotes", "depoimentos", "galeria"],
  },
  {
    categories: ids(
      "artesanato-atelie estamparia convites ceramica lembrancinhas marcenaria-artistica velas-sabonetes bijuteria-artesanal confeccao serigrafia quadros-molduras artista-plastico flores-eventos",
    ),
    recommended: ["produtos", "portfolio", "depoimentos"],
  },
  {
    categories: ids("aluguel-festas aluguel-trajes"),
    recommended: ["produtos", "pacotes", "depoimentos"],
    hide: ["portfolio"],
  },
  {
    categories: ids("espaco-eventos pousada-chale chacara-aluguel camping hotel-fazenda"),
    recommended: ["galeria", "servicos", "pacotes", "depoimentos"],
    hide: ["portfolio", "areas-atendidas"],
  },
  {
    categories: ids("turismo-local passeio-barco guia-pesca"),
    recommended: ["pacotes", "galeria", "depoimentos", "faq"],
    hide: ["portfolio", "areas-atendidas"],
  },
  {
    categories: ids("oficinas"),
    recommended: ["cursos-turmas", "portfolio", "galeria"],
  },
  { categories: ids("decoracao-cerimonial iluminacao-eventos"), add: ["antes-depois"] },
  // Pet, agro and institutions
  {
    categories: ids(
      "igreja-templo igreja-evangelica ong-associacao sindicato clube-recreativo grupo-escoteiro biblioteca-comunitaria protetora-animais centro-comunitario",
    ),
    recommended: ["sobre", "servicos", "equipe", "galeria"],
    add: ["cursos-turmas"],
    hide: ["produtos", "precos", "pacotes", "promocoes"],
  },
  {
    categories: ids("casa-repouso"),
    recommended: ["servicos", "sobre", "equipe", "galeria"],
    hide: ["produtos", "pacotes", "promocoes", "areas-atendidas"],
  },
  {
    categories: ids(
      "produtor-rural feiras viveiro-mudas horta-organica apicultura ovos-caipiras leite-derivados cafe-produtor cachaca-alambique vinicola piscicultura floricultura-produtor petiscos-pet roupas-pet",
    ),
    recommended: ["produtos", "sobre", "galeria"],
    hide: ["precos"],
  },
  {
    categories: ids("pet-shop racao-delivery aquarismo agropecuaria maquinas-agricolas"),
    recommended: ["produtos", "servicos", "marcas", "promocoes"],
  },
  {
    categories: ids("hotel-creche-pet cuidador-pet taxi-dog ferrador veterinario-rural"),
    recommended: ["servicos", "precos", "galeria"],
    hide: ["produtos"],
  },
  {
    categories: ids("adestrador-passeador adestramento-gatos cao-esporte"),
    recommended: ["servicos", "precos", "galeria"],
    add: ["cursos-turmas"],
    hide: ["produtos"],
  },
  {
    categories: ids("fotografia-pet paisagismo-rural"),
    recommended: ["servicos", "portfolio", "galeria"],
    hide: ["produtos"],
  },
];

const exceptionOf = new Map(
  pageExceptions.flatMap((rule) => rule.categories.map((id) => [id, rule] as const)),
);

export interface PageChoices {
  /** On from the start, at the top. */
  recommended: PageChoiceId[];
  /** Offered below, off from the start. */
  more: PageChoiceId[];
}

/** The pages a category is offered. Without one, everything but before and after. */
export function pageChoicesFor(categoryId: string | undefined): PageChoices {
  const info = categoryId ? categoryInfo(categoryId) : undefined;
  if (!info) {
    return {
      recommended: ["servicos", "sobre"],
      more: [...new Set([...Object.values(familyMore).flat(), ...rest, ...always])].filter(
        (id) => id !== "servicos" && id !== "sobre",
      ),
    };
  }
  const rule = exceptionOf.get(info.id);
  const family = familyInfo[info.family].recommendedPages.filter(
    (id): id is PageChoiceId => id !== "contato",
  );
  const hidden = new Set<PageChoiceId>(rule?.hide);
  const recommended = [...(rule?.recommended ?? family)];
  const more = new Set([...family, ...(rule?.add ?? []), ...familyMore[info.family], ...always]);
  return {
    recommended,
    more: [...more].filter((id) => !hidden.has(id) && !recommended.includes(id)),
  };
}
