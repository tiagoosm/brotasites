import { formSteps12 } from "@brotasites/schema/v1.2";

// What a visit to the platform is reduced to before it is counted (panel step 4): a known page
// without the site's id, where the person came from, the campaign and the kind of device. Labels
// are short and plain, so nothing that identifies a person can be stored through them.

const PAGES = new Set([
  "/",
  "/ajuda",
  "/termos",
  "/privacidade",
  "/cadastro",
  "/entrar",
  "/esqueci-senha",
  "/redefinir-senha",
  "/conta",
  "/criar",
  "/meus-sites",
]);
const STEPS = new Set<string>(formSteps12.map((step) => step.slug));

/** The page's name in the count, or null for what is not counted (the team's area included). */
export function pageOf(path: string): string | null {
  const clean = path.length > 1 ? path.replace(/\/+$/, "") : path;
  if (PAGES.has(clean)) return clean;
  const [, area, id, rest, extra] = clean.split("/");
  if (!id || !/^[0-9a-f-]{36}$/i.test(id) || extra !== undefined) return null;
  if (area === "criar" && rest && STEPS.has(rest)) return `/criar/${rest}`;
  if (area === "meus-sites") {
    if (!rest) return "/meus-sites/site";
    if (rest === "pagamento" || rest === "publicar") return `/meus-sites/${rest}`;
  }
  return null;
}

/** A label typed in a link: short and plain. An e-mail or a phone number does not pass. */
function plainLabel(value: string | null | undefined): string | null {
  const label = (value ?? "").trim();
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{0,39}$/u.test(label)) return null;
  return label.replace(/\D/g, "").length >= 8 ? null : label;
}

export function campaignOf(value: string | null | undefined): string | null {
  return plainLabel(value)?.toLowerCase() ?? null;
}

/** Known origins by domain; Google's also by country (google.com.br). */
const KNOWN: Array<[RegExp, string]> = [
  [/(^|\.)google\.(com|[a-z]{2})(\.[a-z]{2})?$/, "Google"],
  [/(^|\.)bing\.com$/, "Bing"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(facebook\.com|fb\.me)$/, "Facebook"],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, "WhatsApp"],
  [/(^|\.)tiktok\.com$/, "TikTok"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, "LinkedIn"],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, "X"],
  [/(^|\.)chatgpt\.com$/, "ChatGPT"],
  [/(^|\.)claude\.ai$/, "Claude"],
  [/(^|\.)perplexity\.ai$/, "Perplexity"],
  [/(^|\.)gemini\.google\.com$/, "Gemini"],
];

/**
 * Where the person came from: the link's utm_source, else the site before this one. `ownHosts` is
 * the platform's domain and the client sites'.
 */
export function sourceOf(
  utmSource: string | null | undefined,
  referrer: string,
  ownHosts: [string, string] | string[],
): string {
  const named = plainLabel(utmSource);
  if (named) {
    // "instagram" and "Instagram" are one origin.
    return KNOWN.find(([, label]) => label.toLowerCase() === named.toLowerCase())?.[1] ?? named;
  }
  let host: string;
  try {
    host = new URL(referrer).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "Direto";
  }
  const [platform, sites] = ownHosts;
  const under = (domain: string | undefined) =>
    Boolean(domain) && (host === domain || host.endsWith(`.${domain}`));
  if (under(platform) || !host.includes(".")) return "Direto";
  if (under(sites)) return "Sites dos clientes";
  return [...KNOWN].reverse().find(([pattern]) => pattern.test(host))?.[1] ?? host.slice(0, 60);
}

export function deviceOf(userAgent: string): "Celular" | "Computador" {
  return /Mobi|Android|iPhone|iPad/i.test(userAgent) ? "Celular" : "Computador";
}

/** Robots, link previews and scripts. "CUBOT" is a phone's brand. */
export function isBot(userAgent: string): boolean {
  return (
    !userAgent.startsWith("Mozilla/") ||
    /(?<!cu)bot|crawl|spider|slurp|headless|lighthouse|externalhit|externalagent|preview|monitor|uptime|scan/i.test(
      userAgent,
    )
  );
}
