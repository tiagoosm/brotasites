import { offeredEndingsText } from "@/config/domains";
import { limits } from "@/config/limits";
import {
  adjustmentsList,
  LEGAL_REVIEW_PENDING,
  planOf,
  planPriceList,
  pricing,
  renewalList,
} from "@/config/pricing";
import { EXAMPLE_SITES_DOMAIN } from "@/lib/site-url";

// Questions and answers for /ajuda; the ones marked `main` also appear on the home page.
// Answers state only what the product does today (see docs/platform-copy.md).

// Prices and conditions come from src/config/pricing.ts.
const hostingMonths = planOf(pricing.defaultPlan).hostingMonths;
const legalNote = pricing.legalReviewed ? "" : ` (texto ${LEGAL_REVIEW_PENDING})`;

export interface Faq {
  slug: string;
  question: string;
  answer: string;
  main?: boolean;
}

export interface FaqGroup {
  slug: string;
  title: string;
  items: Faq[];
}

/**
 * The questions, with the answers that depend on what is on now: `domainAutomated` says whether
 * BrotaSites registers the domain itself (E51, lib/domains/automated.ts, read on the server).
 */
export function faqGroupsFor(domainAutomated: boolean): FaqGroup[] {
  return [
    {
      slug: "comecar",
      title: "Começar",
      items: [
        {
          slug: "preciso-entender-de-tecnologia",
          question: "Preciso entender de tecnologia?",
          answer: "Não. Se você usa WhatsApp, consegue. 5 passos, um por tela.",
          main: true,
        },
        {
          slug: "quanto-tempo-leva",
          question: "Quanto tempo leva?",
          answer: "Depende de você. Tudo fica salvo: continue de onde parou.",
        },
        {
          slug: "preciso-de-conta",
          question: "Preciso criar uma conta?",
          answer:
            "Sim: nome, e-mail e senha, e você confirma o e-mail. É onde suas respostas e sites ficam guardados.",
        },
      ],
    },
    {
      slug: "os-5-passos",
      title: "Os 5 passos",
      items: [
        {
          slug: "posso-voltar-e-mudar",
          question: "Posso voltar e mudar uma resposta?",
          answer:
            "Pode, a qualquer momento. Depois de escolher o visual, só cores e estilo ficam fixos.",
        },
        {
          slug: "sem-fotos",
          question: "E se eu não tiver fotos agora?",
          answer: "Sem problema. O site fica bonito sem fotos, e você envia depois.",
          main: true,
        },
        {
          slug: "o-que-sao-as-direcoes",
          question: "O que são as 3 direções?",
          answer: `3 propostas de visual feitas com as suas respostas: Do seu jeito, Um passo além e Outro caminho. Se você escolheu cores, as 3 usam exatamente essas cores e mudam o resto: letras, formas, claro ou escuro. Escolha uma ou peça outras 3: são ${limits.freeDirectionRounds - 1} refazeres grátis, depois 1 por hora.`,
        },
      ],
    },
    {
      slug: "seus-dados",
      title: "Seus dados e informações",
      items: [
        {
          slug: "inventam-informacoes",
          question: "Vocês vão inventar informações sobre o meu negócio?",
          answer:
            "Não. Preços, horários, endereço, contatos e depoimentos vêm só das suas respostas.",
          main: true,
        },
        {
          slug: "quem-ve-o-rascunho",
          question: "Quem vê o meu rascunho?",
          answer: "Só você. Até publicar, o site fica num endereço particular, fora do Google.",
        },
        {
          slug: "apagar-conta",
          question: "Como apago a minha conta?",
          answer:
            "Em Conta, Excluir minha conta. Tudo é apagado e os sites saem do ar. Antes, se quiser, baixe uma cópia dos seus dados.",
        },
      ],
    },
    {
      slug: "preco-e-publicacao",
      title: "Preço e publicação",
      items: [
        {
          slug: "quanto-custa",
          question: "Quanto custa?",
          answer: `Criar é grátis. Publicar é um pagamento único, no plano que você escolher: ${planPriceList()}. Todos incluem ${hostingMonths} meses de hospedagem. Depois, se quiser renovar, por ano: ${renewalList()}.`,
          main: true,
        },
        {
          slug: "endereco-do-site",
          question: "Qual vai ser o endereço do meu site?",
          answer: `seu-negocio.${EXAMPLE_SITES_DOMAIN}, escolhido na hora de publicar. ${
            domainAutomated
              ? `Nos planos Completo e Premium, um domínio próprio ${offeredEndingsText()} está incluído: o BrotaSites o registra em nome dele, depois dos ${pricing.guaranteeDays} dias de garantia, e cuida dele enquanto a hospedagem estiver paga. Se você já tem um domínio (um .com.br, por exemplo), pode conectá-lo.`
              : "Nos planos Completo e Premium, você pode usar o seu próprio domínio (seunegocio.com.br): a conexão está incluída, e o registro e a renovação do domínio são por sua conta, no registrador."
          }`,
        },
        {
          slug: "mudar-depois",
          question: "Posso mudar o site depois de publicar?",
          answer: `Pode. Os ajustes pelo painel estão incluídos por um tempo, conforme o plano: ${adjustmentsList()}. Depois, à parte, com o valor informado antes.`,
        },
        {
          slug: "nao-quiser-mais",
          question: "E se eu não quiser mais?",
          answer: `O site passa a ser seu depois dos ${pricing.guaranteeDays} dias de garantia; nos planos Completo e Premium, a cópia para baixar fica disponível a partir daí. Sem renovar, depois de ${hostingMonths} meses ele fica ${limits.renewal.graceDays} dias em carência, ainda no ar, e então sai do ar. Em até ${pricing.guaranteeDays} dias do pagamento, você pode desistir em Meus sites e receber o valor integral de volta; depois disso, não há devolução${legalNote}. O mesmo vale para uma renovação, na página do site, em até ${pricing.guaranteeDays} dias do pagamento dela.`,
        },
      ],
    },
  ];
}

export const faqGroups = faqGroupsFor(false);

export const mainFaqs = faqGroups.flatMap((group) => group.items.filter((item) => item.main));
