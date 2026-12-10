# E56 PR 5a: hybrid multipage, schema 1.3, generator and hosting

Owner's brief: `e56.md`, "PR 5 — Multipágina híbrida (schema 1.3)", part 5a. The owner's standing
rule is to proceed without asking; every call below marked **(my call)** is mine.

## Intent

A client with a lot of content (a menu of 40 items, a team of 8, a portfolio) gets real pages
with a navbar instead of an endless landing page. A client with little content keeps a single
page, with no thin, empty-looking pages. The rule is the same for every plan and is decided by
the content alone, never by the AI.

## Goals

- Schema 1.3: the 1.2 config plus a `pages` list (content of the page kinds 1.2 has no place
  for) and an optional `navigation.style`.
- Dual read: 1.2 configs keep validating and render byte-for-byte as today (single page). No
  forced migration; nothing writes 1.3 yet except the docs example and tests (the form moves in
  5b).
- The hybrid rule, deterministic: each page kind has a measure, a minimum and a page threshold.
  At or above the threshold it is its own page with a navbar item; between the minimum and the
  threshold it is an anchor section on the home page; below the minimum it is not shown.
- New page kinds drawn only with the blocks of PR 4.
- Catalog items with an "Pedir este item" button: the generator builds the wa.me link and the
  message with the item's name.
- Navbar generated from the active pages, accessible hamburger on phones, CTA kept, 4 styles in
  the catalog, footer with a site map.
- One HTML file per page, with its own title, description, canonical and structured data.
- `sitemap.xml` reachable only on the published site; the preview stays `noindex`.
- The reviewer checks every page (static checks and internal links on all of them).
- Hosting: confirm the Worker, the export .zip, custom domains, cache/KV, CSP, weight and build
  time with subpages.

## Non-goals (5b or later)

- Form, dashboard tips, AI copy per page, playbooks (5b).
- The engine choosing `navigation.style` (5b/PR 6: the template falls back to the personality).
- Reclassifying stored 1.2 sites into pages.

## Anti-goals

- A page with one item on it. A navbar link to a page that does not exist.
- Any fact (price, number, team member, brand) that did not come from the config.
- Changing what an existing 1.2 site looks like.

## Approaches

1. **1.3 = 1.2 + `pages` (chosen).** Sections stay the home page's content and the source of
   the pages that already exist as sections (sobre, servicos, galeria, depoimentos, faq,
   contato). `pages` holds only the new kinds. The rule plans every kind; section-derived kinds
   that clear the threshold move to their own page and leave the home page. 1.2 is a 1.3 with no
   pages and the planner off, so it renders exactly as today. Smallest change, no duplicated
   content, the AI and the form keep their 1.2 shape.
2. **Pages own all content, sections removed.** Cleaner tree, but every producer (form, AI,
   engine, reviewer, platform) changes at once and 1.2 needs a real migration. Rejected: the
   brief forbids forced migration and 5a must not move the form.
3. **Pages as block compositions written by the AI.** Belongs to PR 6 (creative level 5); here
   the AI would be inventing structure without the content rules. Rejected for 5a.

## Design

### Schema (`packages/schema/src/v1.3/`)

- `pageIds`: `inicio`, `sobre`, `produtos`, `servicos`, `cardapio`, `portfolio`, `galeria`,
  `equipe`, `depoimentos`, `faq`, `contato`, and the family ones `precos`, `cursos-turmas`,
  `antes-depois`, `areas-atendidas`, `pacotes`, `marcas`, `promocoes`. Ids are the URL slug.
- Section-derived kinds (no entry in `pages`, content from `sections`): `sobre`, `servicos`,
  `galeria`, `depoimentos`, `faq`, `contato`. `inicio` is the home page itself.
- `pages`: array of `{ id, enabled, content }`, discriminated by id, each id at most once,
  maximums always, minimums only when enabled (same pattern as sections):
  - catalog kinds `produtos`, `cardapio`, `precos`, `pacotes`, `promocoes`:
    `{ title, intro?, items: CatalogItem[] ≤ 48 }`, `CatalogItem = { name ≤ 60, description?
    ≤ 200, price? ≤ 30, category? ≤ 40, image? }`. Price only from the form.
  - `portfolio`: `{ title, intro?, items: { title ≤ 60, text? ≤ 200, image }[] ≤ 24 }`.
  - `equipe`: `{ title, intro?, members: { name ≤ 60, role? ≤ 60, bio? ≤ 200, image? }[] ≤ 16 }`.
  - `cursos-turmas`: `{ title, intro?, items: { name, description?, schedule? ≤ 80, price? }[]
    ≤ 24 }`.
  - `antes-depois`: `{ title, intro?, items: { before: image, after: image, caption? ≤ 120 }[]
    ≤ 12 }`. Allowed only in families `home-services`, `automotive`, `events-creative`
    **(my call: real photos of a job, never in beauty or health, where PR 3 forbids the claim)**.
  - `areas-atendidas`: `{ title, intro? }`; the list is `business.serviceArea`.
  - `marcas`: `{ title, intro?, items: { name ≤ 40 }[] ≤ 30 }`. Names only, never logos (the AI
    rules forbid redrawing a logo, and a third-party logo would be the same).
  - `sobre` extras live in `pages` too: `{ history? ≤ 1200, values: string ≤ 80 [] ≤ 6,
    numbers: { value ≤ 12, label ≤ 40 }[] ≤ 4 }`; the team is the `equipe` page. Numbers only
    from the client.
- `navigation.style`: optional catalog id (`linha`, `centro`, `pilula`, `faixa`).
- Rules in the root superRefine: 1.2 rules plus `antes-depois` only in allowed families,
  psychology never `depoimentos` page, and `schemaVersion: "1.3"`.
- Dual read: `parseAnySiteConfig(raw)` returns `{ version: "1.2" | "1.3", config }`;
  `toV13(config12)` lifts a 1.2 config (`pages: []`, `multipage: false` in the plan input) for
  code that wants one shape.
- Recommended pages per family (`familyInfo[family].recommendedPages`) **(my call: per family,
  like `defaultSections`; a category row can override later)**.

### The hybrid rule (`packages/schema/src/v1.3/plan.ts`)

`planPages(config) → { id, mode: "page" | "anchor" | "hidden", label, href }[]`, pure and
tested. Measure, minimum and page threshold per kind **(my call, documented in
`docs/schema-1.3.md` and in `config`-style constants)**:

| Kind | Measure | Minimum | Page at |
|---|---|---|---|
| catalog kinds | items | 1 | 7 |
| servicos | items | 1 | 7 |
| portfolio, galeria | images | 1 (galeria) / 3 (portfolio) | 9 |
| equipe | members | 1 | 4 |
| cursos-turmas | items | 1 | 4 |
| depoimentos | items | 1 | 4 |
| faq | items | 1 | 7 |
| antes-depois | pairs | 1 | 4 |
| marcas | names | 3 | 13 |
| areas-atendidas | serviceArea | 2 | 8 |
| sobre | text + history + values + numbers, in "points" | text or history | history ≥ 400 chars, or values + numbers ≥ 4 |
| contato | always | — | never a page (always the closing anchor) |

A disabled kind is `hidden`. 1.2 configs never reach the planner: their pages are all anchors,
which is today's page.

### Generator and templates

- `src/pages/[page]/index.astro` with `getStaticPaths()` returning the planned `page` kinds of a
  1.3 config (none for 1.1/1.2), so the build writes `sobre/index.html` and so on; the Worker
  already maps `/sobre` and `/sobre/` to it.
- `v13/Page.astro`: the home page draws the hero, the anchor kinds in the client's order
  (sections first, as today, then new kinds as anchors drawn with blocks), the final CTA and
  contact. Section-derived kinds that became pages leave the home page and get a short teaser
  ("Ver o cardápio completo") **(my call: a teaser keeps the home page whole)**.
- `v13/SubPage.astro`: header, page title band, the page's blocks, final CTA, footer.
- Recipes for every new kind in `blocks/recipes.ts` (catalog → `cartoes` with price and an
  order button, or `tabela-precos` for `precos`/`cardapio` without photos; equipe → `cartoes`
  with images; portfolio → `galeria`; antes-depois → `grade` of two `imagem`; marcas → `lista`;
  areas-atendidas → `lista`; cursos → `cartoes`; sobre extras → `texto` + `lista` + `cartoes`).
- New block field: `cartoes.items[].order` (boolean). The renderer turns it into the wa.me link
  with `Olá! Quero pedir: <item>` built in `links.ts` (`orderLink`), only when the business has
  WhatsApp; never a URL in the composition.
- Header: links to the planned pages (`/<id>/`) and anchors (`/#<id>` from subpages, `#<id>`
  on the home page), the CTA, 4 styles by class. Phones: `<details>` hamburger (keyboard and
  screen reader native) plus a small script that closes it on Escape and on link click.
  `aria-current="page"` on the active item.
- Footer: a "Mapa do site" list of the pages.
- Per page: `<title>` "Page · Business", description from the page intro or the business
  description, canonical `https://host/<id>/`, Open Graph, JSON-LD: `LocalBusiness` on the home
  page; `BreadcrumbList` on subpages; `ItemList` of `Offer` (name, price only if given) on
  catalog pages.
- `sitemap.xml`: emitted by the build for 1.3 sites (all page URLs on the site's canonical
  host). The Worker answers it only on the published host: the preview and the export paths
  return 404 for it, and `robots.txt` names it only when published **(my call: one build serves
  preview and publish, so the gate lives in the Worker)**.

### Reviewer

- `checkBuild` reads every `.html` file in the build, not only `index.html`; broken internal
  links and anchors are checked per page (an anchor `/#x` is checked against the home page's
  ids).
- The browser checks visit every page up to a cap (8), at the same widths.

### Hosting checks (tests, no real calls)

- Worker unit tests: `/sobre`, `/sobre/`, `/sitemap.xml` on published vs preview vs export.
- Export .zip contains every page.
- A build-time and weight budget test on the 1.3 fixture (all pages within the existing per-page
  weight budget).

## Constraints

- No inline style or script (CSP); links only from `links.ts`; AA contrast; 44 px targets;
  reduced motion; 320 px without sideways scroll.
- Product copy in pt-BR; code in English.

## Left to the builder

- Exact CSS of the 4 navbar styles (within the current tokens).
- Teaser wording on the home page.
