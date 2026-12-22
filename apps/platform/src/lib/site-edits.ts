import {
  type AnySiteConfig,
  type EditArea,
  type editedLists,
  type FormDraft,
  heroIssueMessages,
  heroTextIssues,
  isCompactHero,
} from "@brotasites/schema/v1.3";

// E59 PR 5: changing a finished site one area at a time (docs/product.md, "Changes without the
// steps"). A panel edits a copy of the answers; saving puts the area among the changes waiting
// for "Atualizar meu site". Nothing here talks to the server.

type Content = NonNullable<FormDraft["content"]>;
type List = (typeof editedLists)[number];

const keys = {
  servicos: "services",
  diferenciais: "highlights",
  faq: "faq",
} as const satisfies Record<List, keyof Content>;
const lists = Object.keys(keys) as List[];

/** Blank rows left behind in a list say nothing. */
const filledRows = (rows: unknown) =>
  ((rows as object[] | undefined) ?? []).filter((row) =>
    Object.values(row).some((value) => (typeof value === "string" ? value.trim() : value)),
  );
const comparable = (draft: FormDraft) =>
  JSON.stringify(draft, (_key, value) =>
    Array.isArray(value) && value.some((row) => row && typeof row === "object")
      ? filledRows(value)
      : value,
  );
const same = (a: unknown, b: unknown) =>
  JSON.stringify(filledRows(a)) === JSON.stringify(filledRows(b));

/**
 * The answers as the area's panel opens them. Itens shows the words the site has now (the AI may
 * have written them), so changing one item never loses the text of the others.
 */
export function editing(
  area: EditArea,
  draft: FormDraft,
  config: AnySiteConfig | null | undefined,
): FormDraft {
  if (area !== "itens" || !config) return draft;
  const content: Content = { ...draft.content };
  const owned = new Set(draft.edits?.lists ?? []);
  for (const section of config.sections) {
    if (section.id === "servicos" && !owned.has("servicos")) {
      const shown = section.content.items;
      content.services = filledRows(content.services).map((row) => {
        const item = row as NonNullable<Content["services"]>[number];
        const description = shown.find((now) => now.name === item.name?.trim())?.description;
        return description ? { ...item, description } : item;
      });
    } else if (section.id === "diferenciais" && !owned.has("diferenciais")) {
      const mine = filledRows(content.highlights) as NonNullable<Content["highlights"]>;
      const shown = section.content.items;
      if (mine.length === shown.length)
        content.highlights = mine.map((item, i) => {
          const { title = item.title, text = item.text } = shown[i] ?? {};
          return { ...item, title, ...(text ? { text } : {}) };
        });
    } else if (section.id === "faq" && !owned.has("faq")) {
      const mine = filledRows(content.faq) as NonNullable<Content["faq"]>;
      const shown = section.content.items;
      if (mine.length === shown.length)
        content.faq = mine.map((item, i) => ({ ...item, ...shown[i] }));
    }
  }
  return { ...draft, content };
}

/** The answers to save when the panel closes, or null when nothing changed. */
export function finishEdit(
  area: EditArea,
  before: FormDraft,
  opened: FormDraft,
  after: FormDraft,
): FormDraft | null {
  if (comparable(opened) === comparable(after)) return null;
  const changed = lists.filter(
    (id) => !same(opened.content?.[keys[id]], after.content?.[keys[id]]),
  );
  const content: Content = { ...after.content };
  for (const id of lists) {
    // Only shown with the site's words, not changed: the answers stay what they were.
    if (!changed.includes(id)) Object.assign(content, { [keys[id]]: before.content?.[keys[id]] });
  }
  const told = ({ business, content }: FormDraft) =>
    JSON.stringify([
      business?.description,
      business?.story,
      business?.foundedYear,
      // Alone, the history is what the Sobre text was written from.
      business?.description?.trim() || Object.values(business?.story ?? {}).some(Boolean)
        ? null
        : content?.about?.history,
    ]);
  const owned = [...new Set([...(after.edits?.lists ?? []), ...changed])];
  return {
    ...after,
    ...(area === "itens" ? { content } : {}),
    edits: {
      ...after.edits,
      pending: [...new Set([...(before.edits?.pending ?? []), area])],
      ...(area === "itens" && owned.length > 0 ? { lists: owned } : {}),
      ...(told(before) !== told(after) ? { rewrite: true } : {}),
    },
  };
}

/** Why the hero text the client typed does not fit, or null (it goes in as typed or not at all). */
export function heroProblem(
  config: AnySiteConfig | null,
  texts: Record<string, string>,
): string | null {
  const hero = config?.sections.find((section) => section.id === "hero");
  if (!config || hero?.id !== "hero" || !isCompactHero(config)) return null;
  const typed = (key: "title" | "subtitle") => texts[`sections.hero.content.${key}`];
  const issue = heroTextIssues({
    title: typed("title") ?? hero.content.title,
    subtitle: typed("subtitle") ?? hero.content.subtitle,
  }).find((item) => typed(item.startsWith("title") ? "title" : "subtitle") !== undefined);
  return issue ? heroIssueMessages[issue] : null;
}

export const pendingLabel = (count: number) =>
  count === 1 ? "1 mudança não publicada" : `${count} mudanças não publicadas`;
