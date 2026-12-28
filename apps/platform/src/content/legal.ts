import { domainsConfig, offeredEndingsText } from "@/config/domains";
import { limits } from "@/config/limits";
import { adjustmentsList, planOf, planPriceList, pricing, renewalList } from "@/config/pricing";
import { EXAMPLE_SITES_DOMAIN } from "@/lib/site-url";
import { ABUSE_EMAIL, CONTACT_EMAIL, PENDING, PRIVACY_EMAIL } from "./contact";

const privacyContact = PRIVACY_EMAIL ?? PENDING;

// Prices and conditions come from src/config/pricing.ts; the limits from src/config/limits.ts.
const idleDays = limits.idleDaysBeforeDeletion;
// "7 dias antes e de novo na véspera" (from deletionWarningDays: 7 and 1).
const warnDays = limits.deletionWarningDays
  .map((days) => (days === 1 ? "na véspera" : `${days} dias antes`))
  .join(" e de novo ");
const freeRedos = limits.freeDirectionRounds - 1;
const hostingMonths = planOf(pricing.defaultPlan).hostingMonths;

// Terms of use and privacy policy, in plain pt-BR. First drafts describing what the platform
// does today; they must be reviewed by a lawyer before BrotaSites accepts clients.

export type LegalBlock = string | { list: string[] };

export interface LegalSection {
  id: string;
  title: string;
  blocks: LegalBlock[];
}

export const LEGAL_UPDATED = "28 de dezembro de 2026";
// The lawyer's review is still pending (docs/legal-compliance.md); no page says so since E59.
// Accounts record the version they accepted (TERMS_VERSION, src/lib/auth/schemas.ts and
// private.current_terms_version() in the database); a new version asks everyone to accept again.

export const privacySections: LegalSection[] = [
  {
    id: "quem-somos",
    title: "Quem cuida dos seus dados",
    blocks: [
      "O BrotaSites é uma plataforma, ainda em desenvolvimento, para criar o site de um negócio em 5 passos.",
      `Responsável pelo tratamento dos dados (controlador): ${PENDING}. Contato para assuntos de privacidade: ${privacyContact}.`,
    ],
  },
  {
    id: "dados",
    title: "Quais dados coletamos",
    blocks: [
      {
        list: [
          "Seu nome, seu e-mail e sua senha, quando você cria a conta (a senha é guardada só de forma cifrada, ninguém consegue lê-la). O WhatsApp da conta é opcional.",
          "Os dados necessários à conta e à contratação: plano escolhido, valor, status do pagamento, data, forma de pagamento e códigos do pedido e do provedor de pagamento.",
          "A data e a versão dos Termos e da Política de Privacidade que você aceitou.",
          "As respostas que você dá no formulário: nome, tipo e cidade do negócio, textos, endereço, telefone, WhatsApp, e-mail de contato do negócio, horários e redes sociais.",
          "As fotos que você envia, inclusive dados de autorização que indicam se pessoas ou menores aparecem nelas.",
          "Dados técnicos de acesso e segurança, como endereço IP, navegador, registros de sessão, eventos de proteção e diagnóstico, conforme os recursos utilizados.",
          "Comunicações enviadas ao suporte e informações necessárias para atender, corrigir problemas ou responder a solicitações.",
        ],
      },
      "Você paga na página da Stripe, que processa o pagamento: o cartão é digitado lá, e o Pix é pago pelo aplicativo do seu banco. Nós não vemos nem guardamos o número do cartão. Guardamos o valor, o plano, a forma de pagamento (cartão ou Pix), a data e os códigos do pagamento na Stripe.",
      "Não usamos cookies de publicidade nem de análise de audiência.",
      "Contamos as visitas à plataforma e aos sites publicados sem cookies e sem guardar o endereço IP. Guardamos só totais por dia: páginas abertas, de onde a visita veio e se foi por celular ou computador. Para não contar a mesma pessoa duas vezes na plataforma, criamos um código que vale só naquele dia e é apagado depois. Ele não permite saber quem é a pessoa. Nos sites publicados, contamos só quantas visitas cada um teve.",
    ],
  },
  {
    id: "uso",
    title: "Para que usamos",
    blocks: [
      {
        list: [
          "Criar as 3 direções para o visual e montar o seu site com as suas respostas.",
          "Guardar o seu rascunho na sua conta, para você continuar de qualquer aparelho.",
          "Enviar os e-mails da sua conta: confirmação do e-mail, redefinição de senha e troca de e-mail. Não enviamos outros e-mails.",
          "Proteger as contas contra robôs e tentativas de invasão.",
          "Gerar e publicar o seu site, quando você pedir.",
          "Atender você no suporte: a nossa equipe pode ver o seu nome, o seu e-mail, as datas da conta e os seus sites, com o custo de cada um. Cada consulta a uma conta fica registrada.",
          "Medir quanto custa criar cada site, sem guardar o texto que você escreveu nessa medição.",
        ],
      },
      "Usamos esses dados para prestar o serviço que você pediu (Lei Geral de Proteção de Dados, art. 7º, V). Não vendemos seus dados.",
    ],
  },
  {
    id: "publico",
    title: "O que fica público",
    blocks: [
      "Enquanto você responde, o rascunho é só seu. O site pronto fica num endereço particular, que não aparece em buscadores, até você publicar. Quando você publica, o site fica aberto a qualquer pessoa na internet, com as informações e fotos que você escolheu colocar nele, como endereço, telefone e WhatsApp do negócio.",
    ],
  },
  {
    id: "onde",
    title: "Onde os dados ficam e com quem compartilhamos",
    blocks: [
      {
        list: [
          "Supabase: guarda as contas, os rascunhos e as fotos, em servidores em São Paulo.",
          "Anthropic (modelo de IA Claude): recebe as respostas que você escreve, o seu logo, as fotos que você envia para o site e imagens das páginas prontas, sem a sua senha nem o seu e-mail, para desenhar o site, organizar e revisar os textos e conferir o resultado.",
          "Trigger.dev: executa as tarefas que criam as direções e montam o site.",
          "Stripe: processa os pagamentos com cartão e Pix, na página de pagamento dela. Recebe o seu e-mail, o valor, o plano e os códigos do site e do pagamento; na página dela, você informa o nome e o CPF ou CNPJ, e os dados do cartão. A Stripe trata esses dados de acordo com a política de privacidade dela e pode processá-los fora do Brasil.",
          "Cloudflare: hospeda o site pronto para você conferir e, quando a publicação estiver disponível, os sites publicados. O Cloudflare Turnstile confere, nas telas de cadastro e de entrada, que quem usa é uma pessoa e não um robô.",
        ],
      },
      "Esses serviços tratam os dados apenas para fazer o BrotaSites funcionar. Alguns podem processar dados fora do Brasil, com as garantias exigidas pela lei.",
    ],
  },
  {
    id: "cookies",
    title: "Cookies e dados no seu aparelho",
    blocks: [
      {
        list: [
          "Um cookie de sessão, para manter você conectado depois de entrar. Ele vale só para o endereço da plataforma, nunca para os sites dos clientes.",
          "Nas telas de cadastro e de entrada, o Cloudflare Turnstile pode usar dados do navegador para diferenciar pessoas de robôs.",
          "Uma cópia do rascunho no próprio navegador, para que nada se perca se a internet cair enquanto você responde.",
        ],
      },
      "Você pode apagar esses dados nas configurações do seu navegador. As respostas continuam guardadas na sua conta.",
    ],
  },
  {
    id: "prazo",
    title: "Por quanto tempo guardamos",
    blocks: [
      "Guardamos os dados da sua conta, os rascunhos e as fotos enquanto a conta existir. Você pode excluir a conta a qualquer momento, na página Conta: apagamos a conta, os sites, os rascunhos e as fotos, e tiramos do ar os sites publicados.",
      `Quando você exclui um site, apagamos o site, os textos, as fotos, as direções e o histórico dele, depois de ${limits.deletionWaitDays} dias (dá para cancelar até lá).`,
      {
        list: [
          "Registros de pagamento e de devolução, com os dados de quem pagou: 5 anos, para cumprir a lei fiscal e responder a pedidos do consumidor.",
          "Registro de exclusão ou retirada do ar de um site (endereço, quem pediu, quando e o motivo): 5 anos, o prazo para reclamar de danos no Código de Defesa do Consumidor. Depois, é apagado automaticamente.",
          "Aceites dos termos (versão e data): enquanto a conta existir.",
          "Quando você exclui a conta: um código feito a partir do seu e-mail, que não permite lê-lo de volta, por até 30 dias, só para manter o limite de criação com IA se o mesmo e-mail abrir outra conta. Depois, é apagado automaticamente.",
          `Endereço de um site excluído: reservado para o mesmo dono por ${limits.subdomainHoldDays} dias, depois liberado.`,
        ],
      },
      "Esses dados ficam guardados só para essas obrigações (Lei Geral de Proteção de Dados, art. 16) e não são usados para mais nada.",
      `Um site não pago, sem nenhuma ação sua por ${idleDays} dias, é apagado com as respostas e as fotos dele. Avisamos em Meus sites ${warnDays}. Depois de apagado, fica só um registro sem dados pessoais (até onde o site chegou e o custo dele), para as nossas contas.`,
    ],
  },
  {
    id: "direitos",
    title: "Seus direitos",
    blocks: [
      "Pela Lei Geral de Proteção de Dados (art. 18), você pode pedir a qualquer momento:",
      {
        list: [
          "a confirmação de que tratamos seus dados e o acesso a eles;",
          "a correção de dados incompletos ou desatualizados;",
          "a eliminação dos dados, incluindo a exclusão da conta;",
          "a portabilidade dos dados para outro serviço;",
          "a informação sobre com quem compartilhamos os dados.",
        ],
      },
      `Na página Conta você corrige seu nome e WhatsApp, troca o e-mail, baixa uma cópia dos seus dados e exclui a conta. Para pedir acesso, correção ou exclusão de qualquer outro dado, ou para tirar dúvidas, escreva para ${privacyContact}. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).`,
    ],
  },
  {
    id: "seguranca",
    title: "Segurança",
    blocks: [
      "Toda a comunicação com o BrotaSites é criptografada (HTTPS). Cada conta só tem acesso aos próprios rascunhos e fotos, e essas regras são aplicadas no próprio banco de dados.",
    ],
  },
  {
    id: "mudancas",
    title: "Mudanças nesta política",
    blocks: [
      "Quando esta política mudar, a data no topo da página será atualizada. Mudanças importantes serão avisadas antes de entrarem em vigor.",
    ],
  },
  {
    id: "bases",
    title: "Por que podemos tratar os dados",
    blocks: [
      "O tratamento pode acontecer para executar o serviço solicitado, tomar providências antes de contratar, cumprir obrigação legal, exercer direitos ou proteger contas e incidentes, conforme o caso.",
      "A base legal depende da operação: criar e administrar a conta, gerar e publicar o site, processar o pagamento, prestar suporte e prevenir fraude são finalidades necessárias ao serviço ou à legislação. Quando uma finalidade depender de consentimento, pediremos essa autorização separadamente e você poderá revogá-la.",
    ],
  },
  {
    id: "transferencia",
    title: "Transferência para terceiros",
    blocks: [
      "Os dados podem ser compartilhados com fornecedores que ajudam a BrotaSites a funcionar, como serviços de hospedagem, pagamento e suporte. Esses fornecedores são selecionados com cuidado e recebem apenas os dados necessários para realizar suas funções.",
      "Esse compartilhamento não torna o fornecedor dono dos dados. Cada fornecedor recebe apenas o necessário à tarefa contratada e deve tratá-los conforme nossas instruções e a legislação.",
    ],
  },
  {
    id: "visitantes",
    title: "Dados dos visitantes dos sites dos clientes",
    blocks: [
      "Os sites publicados podem receber dados de visitantes por ferramentas adicionadas pelo cliente, como formulários, anúncios, pixels ou análises. Nesse caso, o cliente decide a finalidade e a integração e deve informar aos visitantes como os dados são usados.",
      "O BrotaSites pode atuar como fornecedor técnico e tratar dados conforme a configuração e as instruções do serviço. Cada site criado no BrotaSites não deve ser usado para coletar dados pessoais desnecessários ou sem base adequada.",
    ],
  },
  {
    id: "menores",
    title: "Crianças e adolescentes",
    blocks: [
      "A plataforma é destinada a quem pode contratar o serviço. Não pedimos dados pessoais de menores para fins públicos do site. Uma foto de menor só pode ser enviada com a confirmação de autorização que a plataforma solicita.",
      "Se identificarmos tratamento inadequado de dados de menores, adotaremos as medidas cabíveis conforme a legislação.",
    ],
  },
];

/**
 * The terms, with the domain text that depends on what is on now: `domainAutomated` says whether
 * BrotaSites registers the plans' `.com` itself (lib/domains/automated.ts), like the FAQ.
 */
export function termsSectionsFor(domainAutomated: boolean): LegalSection[] {
  return [
    {
      id: "sobre",
      title: "Sobre estes termos",
      blocks: [
        "Estes termos explicam as regras para usar o BrotaSites. Ao usar a plataforma, você concorda com eles.",
        `Responsável pelo serviço: ${PENDING}. Contato: ${CONTACT_EMAIL ?? PENDING}.`,
      ],
    },
    {
      id: "servico",
      title: "O serviço",
      blocks: [
        "O BrotaSites ajuda você a criar o site do seu negócio em 5 passos. Com as respostas, criamos 3 direções para o visual; você escolhe uma e confere a página inicial inteira antes de publicar.",
        "Antes de pagar, você vê as 3 direções e a página inicial completa. Quando o site tem outras páginas, o menu e a tela de publicação dizem quais são: elas são criadas depois do pagamento confirmado, no mesmo estilo, com o conteúdo que você preencheu, e o site entra no ar completo. O prazo para desistir, com a devolução do valor, vale também para elas.",
        "Se o visual escolhido não puder ser mantido no site inteiro, montamos outro, avisamos na tela de publicação e só seguimos para o pagamento se você aceitar.",
        `Criar, editar, ver as direções e a página inicial pronta é grátis. Publicar o site é um pagamento único, no plano que você escolher (${planPriceList()}), e você só paga se decidir publicar. O valor cobrado é o do plano confirmado na tela de pagamento. O pagamento, com cartão ou Pix, é feito na página da Stripe, que o processa; o pagamento só é considerado feito quando a Stripe confirma.`,
        `Cada site tem ${limits.freeDirectionRounds} rodadas de direções grátis: a primeira e mais ${freeRedos} refazeres. Depois, você pode pedir mais 1 rodada a cada ${limits.extraRoundWaitMinutes} minutos.`,
        `Cada conta tem ${limits.openSitesPerAccount} site não pago em andamento por vez. Para criar outro, publique o que está em andamento ou descarte-o.`,
        `Um site não pago, sem nenhuma ação sua por ${idleDays} dias, é apagado. Avisamos em Meus sites ${warnDays}.`,
        "O serviço está em desenvolvimento: funções podem mudar, ser incluídas ou retiradas.",
      ],
    },
    {
      id: "preco",
      title: "Preço, renovação e reembolso",
      blocks: [
        {
          list: [
            `O pagamento para publicar inclui ${hostingMonths} meses de hospedagem no endereço seunegocio.${EXAMPLE_SITES_DOMAIN} e ajustes em Meus sites por um tempo que depende do plano: ${adjustmentsList()}. Depois desse prazo, ajustes podem ser pedidos à parte, com o valor informado antes. O que cada plano inclui aparece na página inicial e na tela de pagamento.`,
            `O site passa a ser seu depois de ${pricing.guaranteeDays} dias da confirmação do pagamento, quando termina o prazo para desistir com devolução. Nos planos Completo e Premium, a partir dessa data você pode baixar uma cópia do site pronto e hospedá-la onde quiser; antes dela, a cópia não fica disponível. O plano Essencial não inclui a cópia para baixar.`,
            `Depois dos ${hostingMonths} meses, manter o site no ar é opcional e custa, por ano, conforme o plano: ${renewalList()}. A renovação é um pagamento único por ano, feito na página do site em Meus sites; não é assinatura nem cobrança automática. Ela pode ser paga a partir de ${limits.renewal.opensDaysBefore} dias antes do fim da hospedagem, e cada renovação soma ${limits.renewal.months} meses a partir desse fim, sem perder dias.`,
            `Se não houver renovação, o site entra numa carência de ${limits.renewal.graceDays} dias: continua no ar, com aviso em Meus sites, e, nos planos com cópia, você pode baixá-la. Depois, o site sai do ar; nada é apagado por isso. Depois da carência, não é mais possível renovar.`,
            domainAutomated
              ? `Nos planos Completo e Premium, um domínio ${offeredEndingsText()} está incluído e é opcional; o plano Essencial usa o endereço seunegocio.${EXAMPLE_SITES_DOMAIN}. O domínio é registrado em nome do BrotaSites depois dos ${pricing.guaranteeDays} dias de garantia, e o BrotaSites cuida da renovação, do endereço e do HTTPS enquanto a hospedagem do site estiver paga. Se quiser levá-lo para outro lugar, é só pedir. Sem renovação da hospedagem, o domínio não é renovado e é liberado ${domainsConfig.lifecycle.unpaidGraceDays} dias depois de vencer.`
              : `O site fica no endereço seunegocio.${EXAMPLE_SITES_DOMAIN}, incluído em todos os planos.`,
            `Direito de arrependimento: em até ${pricing.guaranteeDays} dias depois da confirmação do pagamento, você pode desistir da compra, sem precisar dizer o motivo, e recebe de volta o valor integral pago, pelo mesmo meio de pagamento (Código de Defesa do Consumidor, art. 49).`,
            `Como desistir: em Meus sites, na página do site, use “Desistir da compra” (o mesmo lugar onde você comprou), ou escreva para ${CONTACT_EMAIL ?? PENDING}. Confirmamos o recebimento na hora, na própria página, e pedimos a devolução ao banco ou à administradora do cartão logo em seguida. O prazo para o valor aparecer depende do banco ou do cartão.`,
            `Ao desistir, o site sai do ar e é excluído em ${pricing.guaranteeDays} dias. Como a desistência desfaz a compra dentro da garantia, o site não passa a ser seu e não há cópia para baixar.`,
            `Renovação: em até ${pricing.guaranteeDays} dias depois de pagar uma renovação, você também pode desistir dela e receber o valor integral de volta, pelo botão “Desistir da renovação”, na página do site, ou escrevendo para ${CONTACT_EMAIL ?? PENDING}. A devolução é feita pela Stripe, pelo mesmo meio de pagamento. A hospedagem volta a terminar na data paga antes dessa renovação. Se o domínio do plano já tiver sido renovado nesse período, o domínio já renovado no registrador não volta.`,
            `Depois dos ${pricing.guaranteeDays} dias da publicação, excluir o site ou parar de usá-lo não gera devolução do valor pago, porque o site já foi criado, publicado e entregue. Isso é informado antes de você confirmar a exclusão.`,
          ],
        },
      ],
    },
    {
      id: "tirar-do-ar",
      title: "Tirar o site do ar e excluir",
      blocks: [
        {
          list: [
            "Tirar do ar: em Meus sites, você pode tirar o seu site do ar e recolocá-lo quando quiser. Nada é apagado; quem visitar vê a página “Site fora do ar”.",
            `Excluir: você pede a exclusão na página do site, digitando o endereço para confirmar. O site sai do ar na hora e é excluído depois de ${limits.deletionWaitDays} dias; até lá, dá para cancelar e, se o site já for seu e o plano incluir a cópia, baixá-la.`,
            `Ao excluir, apagamos o site, os textos, as fotos, as direções e o histórico dele. Ficam guardados os registros de pagamento e um registro da exclusão (quem pediu e quando), pelos prazos da seção “Por quanto tempo guardamos” da Política de Privacidade.`,
            `O endereço do site excluído fica reservado para você por ${limits.subdomainHoldDays} dias, para que ninguém se passe pelo seu negócio. Depois disso, outra pessoa pode usá-lo.`,
            "A nossa equipe pode tirar do ar, suspender ou excluir um site que desrespeite estes termos ou a lei, ou por ordem de autoridade. Quando for possível, avisamos o motivo na página do site.",
          ],
        },
      ],
    },
    {
      id: "conta",
      title: "Sua conta",
      blocks: [
        "Você cria a conta com seu nome, seu e-mail e uma senha, e confirma o e-mail pelo link que enviamos. Depois, entra com o e-mail e a senha. Use um e-mail que seja seu e cuide do acesso a ele e da sua senha, porque quem acessa o e-mail consegue entrar na conta.",
        "Você pode baixar seus dados e excluir a conta a qualquer momento, na página Conta.",
      ],
    },
    {
      id: "conteudo",
      title: "Seu conteúdo e a criação por inteligência artificial",
      blocks: [
        "Você é responsável pelas informações, textos e fotos que coloca no site. Ao enviar, você declara que as informações são verdadeiras e que tem o direito de usar as fotos.",
        "A geração pode usar ferramentas automatizadas e inteligência artificial. A prévia é usada para conferência, não é garantia de resultado comercial nem substitui a revisão do seu nome, endereço, preços, horários, contatos e imagens antes da publicação.",
        "Nem tudo que aparece em uma sugestão automática pode ser considerado verdadeiro por si só. O BrotaSites não cria depoimentos, números, certificados, fatos ou resultados fictícios. Você não deve publicar afirmações falsas, enganosas ou sem autorização.",
      ],
    },
    {
      id: "proibido",
      title: "O que não é permitido",
      blocks: [
        {
          list: [
            "Publicar conteúdo ilegal, enganoso ou que viole direitos de outras pessoas, como fotos e marcas sem autorização.",
            "Usar o site para aplicar golpes ou enganar consumidores.",
            "Publicar conteúdo discriminatório, violento ou que incentive o ódio.",
            "Tentar acessar dados de outras contas ou atrapalhar o funcionamento da plataforma.",
          ],
        },
        "Podemos remover conteúdo ou suspender contas que descumpram estas regras.",
        `Viu um site feito no BrotaSites que descumpre estas regras? Denuncie por e-mail para ${ABUSE_EMAIL ?? PENDING}, com o endereço do site e o motivo.`,
      ],
    },
    {
      id: "disponibilidade",
      title: "Disponibilidade",
      blocks: [
        "Trabalhamos para que o BrotaSites funcione sempre, mas, por estar em desenvolvimento, ele pode ficar fora do ar ou apresentar falhas. Recomendamos guardar uma cópia dos textos importantes.",
      ],
    },
    {
      id: "encerramento",
      title: "Encerramento",
      blocks: [
        "Você pode parar de usar o BrotaSites quando quiser e pedir a exclusão da sua conta. A exclusão também retira do ar os sites publicados pela conta. A devolução do valor pago segue a seção “Preço, renovação e reembolso”.",
      ],
    },
    {
      id: "responsabilidade",
      title: "Responsabilidade",
      blocks: [
        "Respondemos pelo serviço na forma da lei. Nada nestes termos limita os direitos garantidos pelo Código de Defesa do Consumidor.",
      ],
    },
    {
      id: "lei",
      title: "Lei aplicável",
      blocks: ["Estes termos seguem as leis do Brasil."],
    },
  ];
}

/** The terms as they read with the managed domain off (the default). */
export const termsSections = termsSectionsFor(false);
