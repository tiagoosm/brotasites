// The emails about a managed domain (E51 part 3), as templates only: NOT sent. Owner's rule
// (2026-12-01): an email only when the client has to act. So there is one, for a registration
// that failed (the client picks another name); "no ar" and "ainda em andamento" stay on the
// page only. In this round only the account's own emails are sent (CLAUDE.md), so this one waits
// for an email provider for the platform's own messages. Plain text and a minimal HTML, in pt-BR,
// with no tracking and no image.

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
