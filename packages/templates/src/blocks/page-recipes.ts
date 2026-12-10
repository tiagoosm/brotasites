import type { Block } from "@brotasites/schema/blocks";
import type { CatalogItem, Page, SiteConfig13 } from "@brotasites/schema/v1.3";
import type { Recipe, RecipeContext } from "./recipes";

// Recipes of the page kinds schema 1.3 adds (E56 PR 5a, docs/blocks.md): each own page drawn
// with the blocks of PR 4. Facts (prices, names, numbers) are copied from the config; no URL is
// ever written here: the renderer builds the "Pedir este item" link from the business contact.

const columnsFor = (count: number) => (count === 4 ? 2 : Math.max(1, Math.min(3, count)));

function chunks<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Long client text as paragraphs of at most `max` characters, cut between words. */
function paragraphs(text: string, max = 800): string[] {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    const cut = rest.lastIndexOf(" ", max);
    const at = cut > max / 2 ? cut : max;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  if (rest) out.push(rest);
  return out;
}

function intro(text: string | undefined): Block[] {
  return text ? [{ type: "texto", text, emphasis: "lead" }] : [];
}

/** Above this many categories, one list: every heading costs a block (at most 60 per page). */
const MAX_CATEGORIES = 12;

/** Catalog items grouped by category, in the order the client listed them. */
function groups(items: readonly CatalogItem[]): [string | undefined, CatalogItem[]][] {
  const map = new Map<string | undefined, CatalogItem[]>();
  for (const item of items) {
    const list = map.get(item.category) ?? [];
    list.push(item);
    map.set(item.category, list);
  }
  return map.size > MAX_CATEGORIES ? [[undefined, [...items]]] : [...map.entries()];
}

/**
 * A catalog: one heading per category, cards when the group has a photo, a price table when it
 * has none. Every item gets an order button.
 */
function catalogBlocks(items: readonly CatalogItem[], ctx: RecipeContext): Block[] {
  const all = groups(items);
  const named = all.length > 1 || all[0]?.[0] !== undefined;
  return all.flatMap(([category, list]): Block[] => {
    const heading: Block[] = named ? [{ type: "titulo", text: category ?? "Outros", size: 3 }] : [];
    const photo = (item: CatalogItem) =>
      item.image && ctx.hasAsset(item.image.assetId) ? item.image : undefined;
    if (list.some(photo)) {
      return [
        ...heading,
        ...chunks(list, 12).map(
          (part): Block => ({
            type: "cartoes",
            columns: columnsFor(part.length),
            look: "card",
            items: part.map((item) => {
              const image = photo(item);
              return {
                title: item.name,
                text: item.description,
                price: item.price,
                image: image && { assetId: image.assetId, alt: image.alt },
                order: true,
              };
            }),
          }),
        ),
      ];
    }
    return [
      ...heading,
      ...chunks(list, 24).map(
        (part): Block => ({
          type: "tabela-precos",
          items: part.map((item) => ({
            name: item.name,
            price: item.price,
            description: item.description,
            order: true,
          })),
        }),
      ),
    ];
  });
}

function aboutBlocks(
  page: Extract<Page, { id: "sobre" }>,
  config: SiteConfig13,
  ctx: RecipeContext,
): Block[] {
  const section = config.sections.find((item) => item.id === "sobre");
  const about = section?.id === "sobre" && section.enabled ? section.content : undefined;
  const photo = about?.image && ctx.hasAsset(about.image.assetId) ? about.image : undefined;
  const { history, values, numbers } = page.content;
  return [
    ...intro(about?.text || undefined),
    ...(photo
      ? [{ type: "imagem", assetId: photo.assetId, alt: photo.alt, ratio: "landscape" } as Block]
      : []),
    ...paragraphs(history ?? "").map(
      (text): Block => ({ type: "texto", text, emphasis: "normal" }),
    ),
    ...(numbers.length
      ? [
          {
            type: "cartoes",
            columns: columnsFor(numbers.length),
            look: "plain",
            items: numbers.map((item) => ({ title: item.value, text: item.label })),
          } as Block,
        ]
      : []),
    ...(values.length
      ? [
          { type: "titulo", text: "No que acreditamos", size: 3 } as Block,
          { type: "lista", items: values, marker: "check" } as Block,
        ]
      : []),
  ];
}

/** The title a page kind shows (the about page takes its section's title). */
export function pageTitle(page: Page, config: SiteConfig13): string {
  if (page.id === "sobre") {
    const section = config.sections.find((item) => item.id === "sobre");
    return section?.id === "sobre" ? section.content.title : "Sobre nós";
  }
  return page.content.title;
}

/** The block tree of an own page kind, or null when it is off or has nothing to show. */
export function pageRecipe(page: Page, config: SiteConfig13, ctx: RecipeContext): Recipe | null {
  if (!page.enabled) return null;
  const has = (image: { assetId: string } | undefined) =>
    Boolean(image && ctx.hasAsset(image.assetId));
  let blocks: Block[] = [];
  let wide = false;
  switch (page.id) {
    case "sobre":
      blocks = aboutBlocks(page, config, ctx);
      break;
    case "produtos":
    case "cardapio":
    case "precos":
    case "pacotes":
    case "promocoes":
      blocks = page.content.items.length
        ? [...intro(page.content.intro), ...catalogBlocks(page.content.items, ctx)]
        : [];
      break;
    case "portfolio": {
      const items = page.content.items.filter((item) => has(item.image));
      wide = true;
      blocks = items.length
        ? [
            ...intro(page.content.intro),
            ...chunks(items, 12).map(
              (part): Block => ({
                type: "cartoes",
                columns: columnsFor(part.length),
                look: "plain",
                items: part.map((item) => ({
                  title: item.title,
                  text: item.text,
                  image: { assetId: item.image.assetId, alt: item.image.alt },
                })),
              }),
            ),
          ]
        : [];
      break;
    }
    case "equipe": {
      const members = page.content.members;
      blocks = members.length
        ? [
            ...intro(page.content.intro),
            ...chunks(members, 12).map(
              (part): Block => ({
                type: "cartoes",
                columns: columnsFor(part.length),
                look: "card",
                items: part.map((member) => ({
                  title: member.name,
                  text: [member.role, member.bio].filter(Boolean).join(". ") || undefined,
                  image:
                    member.image && has(member.image)
                      ? { assetId: member.image.assetId, alt: member.image.alt }
                      : undefined,
                })),
              }),
            ),
          ]
        : [];
      break;
    }
    case "cursos-turmas": {
      const items = page.content.items;
      blocks = items.length
        ? [
            ...intro(page.content.intro),
            ...chunks(items, 12).map(
              (part): Block => ({
                type: "cartoes",
                columns: columnsFor(part.length),
                look: "card",
                items: part.map((item) => ({
                  title: item.name,
                  text: [item.schedule, item.description].filter(Boolean).join(" · ") || undefined,
                  price: item.price,
                })),
              }),
            ),
          ]
        : [];
      break;
    }
    case "antes-depois": {
      const pairs = page.content.items.filter((pair) => has(pair.before) && has(pair.after));
      blocks = pairs.length
        ? [
            ...intro(page.content.intro),
            ...pairs.flatMap((pair): Block[] => [
              {
                type: "grade",
                columns: 2,
                gap: "m",
                align: "start",
                children: [
                  {
                    type: "imagem",
                    assetId: pair.before.assetId,
                    alt: `Antes: ${pair.before.alt}`.slice(0, 160),
                    ratio: "landscape",
                  },
                  {
                    type: "imagem",
                    assetId: pair.after.assetId,
                    alt: `Depois: ${pair.after.alt}`.slice(0, 160),
                    ratio: "landscape",
                  },
                ],
              },
              ...(pair.caption
                ? [{ type: "texto", text: pair.caption, emphasis: "normal" } as Block]
                : []),
            ]),
          ]
        : [];
      break;
    }
    case "areas-atendidas": {
      const areas = config.business.serviceArea;
      blocks = areas.length
        ? [
            ...intro(page.content.intro),
            { type: "lista", items: areas.slice(0, 12), marker: "dot" },
          ]
        : [];
      break;
    }
    case "marcas": {
      const names = page.content.items.map((item) => item.name);
      blocks = names.length
        ? [
            ...intro(page.content.intro),
            ...chunks(names, 12).map(
              (part): Block => ({ type: "lista", items: part, marker: "dot" }),
            ),
          ]
        : [];
      break;
    }
  }
  if (blocks.length === 0) return null;
  return {
    frame: { title: pageTitle(page, config), wide },
    composition: { id: page.id, blocks: blocks.slice(0, 60) },
  };
}
