// The emails about a managed domain (E51 part 3), as templates only: NOT sent. CLAUDE.md says
// that, in this round, the only emails sent are the account's own (confirmation, password reset,
// email change); the client follows the domain on "Meus sites". Wiring them needs the owner's
// decision (and an email provider for the platform's own messages). Plain text and a minimal
// HTML, in pt-BR, with no tracking and no image.

export interface DomainEmail {
  subject: string;
  text: string;
  html: string;
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function build(
  subject: string,
  paragraphs: string[],
  link: { label: string; url: string },
): DomainEmail {
  const text = [...paragraphs, `${link.label}: ${link.url}`, "Equipe BrotaSites"].join("\n\n");
  const html = [
    ...paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`),
    `<p><a href="${escapeHtml(link.url)}">${escapeHtml(link.label)}</a></p>`,
    "<p>Equipe BrotaSites</p>",
  ].join("\n");
  return { subject, text, html };
}

/** The domain opens the site. */
export function domainActiveEmail(input: { domain: string; dashboardUrl: string }): DomainEmail {
  return build(
    `${input.domain} já está no ar`,
    [
      "Olá,",
      `O domínio ${input.domain} já abre o seu site, com HTTPS. O endereço com www também funciona e leva a ele.`,
      "O endereço do BrotaSites continua funcionando e passa a levar ao seu domínio.",
    ],
    { label: "Ver o site em Meus sites", url: input.dashboardUrl },
  );
}

/** The registration did not go through: nothing changes for the site, another name is needed. */
export function domainFailedEmail(input: { domain: string; dashboardUrl: string }): DomainEmail {
  return build(
    `Não foi possível registrar ${input.domain}`,
    [
      "Olá,",
      `Não conseguimos registrar o domínio ${input.domain}. Nada muda para você: o site continua no ar no endereço do BrotaSites.`,
      "Escolha outro nome em Meus sites, na seção Seu domínio.",
    ],
    { label: "Escolher outro nome", url: input.dashboardUrl },
  );
}

/** A .com.br still waits for the Brazilian registry. */
export function domainSlowEmail(input: { domain: string; dashboardUrl: string }): DomainEmail {
  return build(
    `${input.domain}: o registro ainda está em andamento`,
    [
      "Olá,",
      `O registro de ${input.domain} ainda está em conferência no registro brasileiro. Não é preciso fazer nada: avisamos em Meus sites quando o domínio estiver no ar.`,
    ],
    { label: "Ver o andamento", url: input.dashboardUrl },
  );
}
