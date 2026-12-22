import { PUBLIC_SUFFIX_RULES } from "./public-suffixes";

// The registrable part of a host, by the Public Suffix List (ICANN section): how hosts.ts checks
// that the platform and the client sites are on different domains (docs/security.md).

let rules: { exact: Set<string>; wildcard: Set<string>; exception: Set<string> } | null = null;

function suffixRules() {
  if (!rules) {
    rules = { exact: new Set(), wildcard: new Set(), exception: new Set() };
    for (const rule of PUBLIC_SUFFIX_RULES.split(" ")) {
      if (rule.startsWith("!")) rules.exception.add(rule.slice(1));
      else if (rule.startsWith("*.")) rules.wildcard.add(rule.slice(2));
      else rules.exact.add(rule);
    }
  }
  return rules;
}

/** The public suffix of a host (com.br, com, co.uk), by the Public Suffix List's algorithm. */
export function publicSuffix(host: string): string | null {
  const { exact, wildcard, exception } = suffixRules();
  const labels = host.split(".");
  for (let i = 0; i < labels.length; i++) {
    const candidate = labels.slice(i).join(".");
    if (exception.has(candidate)) return labels.slice(i + 1).join(".");
    if (exact.has(candidate)) return candidate;
    const parent = labels.slice(i + 1).join(".");
    if (parent && wildcard.has(parent)) return candidate;
  }
  return null;
}

/** The domain a person registers: the public suffix and one label before it. */
export function registrableDomain(host: string): string | null {
  const suffix = publicSuffix(host);
  if (!suffix || suffix === host) return null;
  const rest = host.slice(0, -(suffix.length + 1)).split(".");
  return `${rest[rest.length - 1]}.${suffix}`;
}
