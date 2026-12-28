# Schema 1.3 (multipage sites, E56 PR 5a)

Version 1.3 is version 1.2 (`docs/schema-1.2.md`) plus `pages` and an optional navbar style. A 1.2 site keeps opening, building and publishing as before: nothing migrates it. Implemented in `packages/schema/src/v1.3` (import `@brotasites/schema/v1.3`, which re-exports 1.2). JSON Schema: `docs/site-config.schema.v13.json` (`pnpm --filter @brotasites/schema json-schema`). Filled-in example: `docs/site-config.example.v13.json` (Padaria do Zé).

## Root

Every 1.2 field, with:

- `schemaVersion: "1.3"`.
- `navigation`: the 1.2 fields (`sticky`, `ctaLabel`) plus `style` (optional): `"linha"` | `"centro"` | `"pilula"` | `"faixa"`. Without it, the personality picks one (elegante: centro; acolhedor: pilula; robusto and ousado: faixa; the rest: linha).
- `pages[]`: content that 1.2 has no place for. At most one entry per kind.
- `brand.colorUsage` (optional, E57): where each color the client chose is used, written by the build only for a direction marked with what it did with the chosen colors (`exactBrand` or, since E59, `brandRule` in the direction's `features`) that still follows its rule; a direction drawn before E57 gets none, even when it kept them. `colors[]` (1 to 3) of `{hex, role: "primary"|"support"|"detail", usage: "text"|"button"|"band"|"decorative"}`, and `cvdMerge` (true when the primary and the accent merge for a color-blind reader). `rule` (optional, E59): `"evolved"` or `"contrast"` for the other two directions; absent, the colors are exact. The reviewer's "Cor da marca alterada" check reads it.
- `brand.logo` (optional, E57 PR 2): `{facts, header}`, written by the build only for a direction marked `smartLogo` in its `features` whose mark is the logo. `facts`: `background` (`{kind: "solid", hex}`, `{kind: "transparent"}` or `{kind: "complex", border}`), `content` `{tone: "light"|"dark"|"mixed", color}`, `aspect`, `width`, `height`, `shape` (`wide`, `square`, `regular`) and `lowResolution`. `hasText` (optional: whether the logo has letters; `false` shows the name beside it). `header`: `background`, `text` (#111111, #FFFFFF, or #000000 on a mid-tone), `buttonBg`, `buttonFg`, `plate` (`{color}` or null) and `source` (`site`, `logo` or `picked`). The templates color the header, the phone menu and the footer tile from it; the reviewer's "Logo com contraste ruim no cabeçalho" check re-derives it.
- `brand.fontMatch` (optional, E57 PR 2): the library font closest to the logo's letters, `{fontId, confidence (0 to 1), reason, applied, hasText}`. `applied` says whether the "Do seu jeito" headings use it.
- `design.heroText` (optional, E57 PR 3): `"compact"` marks a config built since the compact hero; `formToSiteConfig13` writes it on every config. With it the schema enforces the hero limits (`packages/schema/src/v1.3/hero.ts`, `HERO_LIMITS`): a title of at most 7 words and 48 characters, a subtitle of at most 100 characters in one sentence (a period after an abbreviation such as "R." or "Dra." does not end it). The form's fallback hero text goes through `shortenHero` (whole words, no trailing connector, the first sentence ending in a period). The templates draw the compact hero only with the marker, so a stored config without it keeps its text and its look. Since E58 PR 2 it may also be `"name"` (see "Name hero" below).
- `design.footer` (optional, E57 PR 4): `"rich"` marks a config built since the rich footer; `formToSiteConfig13` writes it on every config. With it the templates draw `FooterRich.astro` (four styles, contact, hours, the call band); a stored config without it keeps the old footer.
- `design.sections` (optional, E57 PR 5): `"rich"` marks a config built since the rich sections; `formToSiteConfig13` writes it on every config. With it the templates alternate tones, label each section and add the pieces in `docs/art-direction.md`, "Rich sections"; a stored config without it keeps the earlier sections.
- `design.titles` (optional, E60): `"fit"` draws a section or card title smaller until its longest word fits its column. The build writes it only for directions drawn since (`features.fitTitles`, `forDirection` in `apps/jobs/src/name-hero.ts`); a stored config without it keeps the size it had. See `docs/art-direction.md`, "Fitted titles".
- `design.finish` (optional, E63): `"fine"` draws the details put right since (`docs/art-direction.md`, "Fine finish"). The build writes it only for directions drawn since (`features.fineFinish`); stored configs without it are drawn as they were.

The identity is 1.2's, including the optional `identity.tuning` of E56 PR 6a; in 1.3 its `sectionOrder` orders the home page's sections. All 1.2 rules still apply (`siteConfigRules`). `parseAnySiteConfig(input)` reads either version and says which.

## Page kinds

The ids are the page's address (`/cardapio/`) and stay in pt-BR.

| Kind | Content comes from | Notes |
|---|---|---|
| `inicio` | the sections | always the home page |
| `sobre` | `sections.sobre` + `pages.sobre` (extras) | extras: `history` (up to 1200), `values` (up to 6, 80 each), `numbers` (up to 4, `{value ≤12, label ≤40}`), all from the client |
| `servicos`, `galeria`, `depoimentos`, `faq` | the 1.2 sections | a service may have an `image` (E59) |
| `contato` | `sections.contato` | always an anchor on the home page, never its own page |
| `produtos`, `cardapio`, `precos`, `pacotes`, `promocoes` | `pages` (catalog) | `title` (≤60), `intro` (≤300), `items` (≤48): `name` (≤60), `description` (≤200), `price` (≤40, form only; from the draft's `cost` since E64), `category` (≤40), `image` |
| `portfolio` | `pages` | `items` (≤24, image required), at least 3 when enabled |
| `equipe` | `pages` | `members` (≤16): `name` (≤60), `role` (≤60), `bio` (≤130, so role and bio fit one card), `image` |
| `cursos-turmas` | `pages` | `items` (≤24): `name` (≤60), `schedule` (≤60), `description` (≤130), `price`, `image` (E59) |
| `antes-depois` | `pages` | `items` (≤12): `before`, `after` (both photos), `caption`. Only in the home-services, automotive and events-creative families; never in beauty or health |
| `areas-atendidas` | `business.serviceArea` | `pages` holds only its title and intro |
| `marcas` | `pages` | names only (≤30, 40 each), at least 3; a brand's logo is never drawn |

Item photos (E59 PR 4): every `image` above is optional and comes only from the form (`itemImage`), never from the AI; its `alt` is the item's name. `precos` never gets one; since E64 the form no longer makes that page (its items are in `produtos` or `servicos`) and only configs from before have it. A site without item photos builds as before.

Maximums always apply; minimums only on an enabled page. The AI never writes a price, a number or a testimonial (AI rules, `CLAUDE.md`).

Each family lists its recommended pages in `familyInfo[family].recommendedPages` (`packages/schema/src/v1.2/taxonomy.ts`), contact included in all. E59: what the form offers each category is in `packages/schema/src/v1.2/page-matrix.ts`.

## The hybrid rule

`planPages(config)` decides, for every kind the config holds, whether it is a page of its own (with a navbar item), an anchor on the home page, or hidden:

| Kind | Hidden below | Own page from |
|---|---|---|
| catalog kinds | 1 item | 7 |
| servicos | 1 | 7 |
| galeria | 1 photo | 9 |
| portfolio | 3 | 9 |
| equipe | 1 | 4 |
| cursos-turmas | 1 | 4 |
| depoimentos | 1 | 4 |
| faq | 1 | 7 |
| antes-depois | 1 pair | 4 |
| marcas | 3 | 13 |
| areas-atendidas | 2 places | 8 |

The about page is hidden when its section is switched off, extras included. It becomes its own page with a history of 400 characters or more, or with 4 or more values and numbers together; with only a short text it is an anchor. A disabled section or page is hidden. Values in `pageRules` and `aboutRules` (`plan.ts`).

Order: the home page, then the sections in the client's order, then the own pages, contact last. The navbar shows at most 6 items; every page is in the footer's site map.

## What the generator does with it

- A catalog with more than 12 categories is drawn as one list, so no item is cut by the 60-block limit; a history longer than one text block is split into paragraphs.
- One folder per page (`/sobre/index.html`), each with its own title, description, canonical and structured data (BreadcrumbList; ItemList on list pages). A kind that became a page leaves a short teaser on the home page.
- Catalog items with WhatsApp get a "Pedir este item" button that opens `wa.me` with the item's name. The generator builds the link; the AI never writes one.
- `sitemap.xml` and a `Sitemap:` line in `robots.txt`. The Worker serves the sitemap only on the published site (`docs/hosting.md`).
- The reviewer reads every page; the browser checks open up to 8 (`MAX_BROWSER_PAGES`).

## From the form (E56 PR 5b)

`formToSiteConfig13` (`packages/schema/src/v1.3/form13.ts`) builds every new site as 1.3: the 1.2 builder makes the sections, then one page entry per page the client left on (`pagesOf`), switched off while under its minimum so the strict schema never refuses the config, plus the about extras when given. `pageTips` reads the same config and `pageRules` to tell the client what would earn a page. The jobs, the AI copy step and the reviewer read both versions (`AnySiteConfig`, `safeParseAnySiteConfig`); a stored 1.2 config keeps rendering as 1.2 until the site is rebuilt. The engine still chooses no navbar style.

## Client edits (E59 PR 5)

`draft.edits` (`packages/schema/src/v1.2/form.ts`, applied by `v1.3/edits.ts`) holds what the client changed on the site's page:

- `texts`: the client's own words by config path. Only the paths `textFields(config)` lists are read, with that field's length limit; anything else is ignored. They become `ai.userEditedFields`.
- `lists`: the lists (`servicos`, `diferenciais`, `faq`) whose words are now the client's.
- `pending`: the areas saved and not in a built version yet ("3 mudanças não publicadas"). The job clears them when the version that includes them is ready; an answer saved while it was being built stays pending.
- `rewrite`: the client told more about the business, so the next build asks the AI for new texts.

## Name hero (E58 PR 2)

`design.heroText` takes `"compact"` (E57 PR 3) or `"name"`. Directions drawn since this PR (`features.nameHero`, set by `finishDirections`) build with `"name"` (`withNameHero`, `packages/schema/src/v1.3/hero.ts`, applied by `forDirection` in `apps/jobs/src/name-hero.ts`). A direction drawn before keeps `"compact"`, so an approved site never changes on a rebuild; `"compact"` and no value render as before.

- **Title:** `business.name` exactly as typed (whitespace collapsed), never cut or rewritten. A long name is drawn smaller to keep to 2 lines (`heroTitleCap(title, widthEm, 2)`).
- **Line** (`heroDescription`): the names of the client's services as typed, in form order, joined as "A, B e C": at most 3 items, at most 4 words each (a longer one is skipped), at most 48 characters (items are dropped from the end until it fits). Without a usable service, the category label in lowercase (`business.categoryLabel`, else the taxonomy's label); without one, no line. Products, menu items and the description are not used.
- **Validator** (`heroDescriptionIssues`, `nameHeroIssues`): the line must be one the answers allow (an ordered choice of up to 3 services, or the label). Otherwise `foreign-word` (a word not in the services' names or the label; "e" and commas are the only joiners), `items`, `item-words`, `chars`, or `shape`; a title that is not the business name is `title`. The schema refuses such a config; the reviewer's `hero-text` check puts the answers back.
- **Drawn** by the compact composition (`HeroCompact.astro`, all 7 layouts), with no tags, the section marked `data-hero-text="name"`. The AI never writes the hero's title or line (`copyFieldsFor`); only its button label.
- **Measured by the reviewer:** text block under 40% of the hero's height at 1024 px or more (`hero-text-area`), the button on the phone's first screen (`hero-first-screen`), and `hero-extra-text` (high) when the text block holds anything but the name, the line and the actions.

## Immersive hero (E58 PR 3)

`design.heroPhoto` (optional): `{ focus: "x% y%", scrim: 0.45 to 0.95 in steps of 0.05 }`. Written at build (`withImmersive`, `apps/jobs/src/immersive.ts`) only when the direction's hero variant is `hero-immersive`; any other direction leaves it out, and a stored config without it renders as before.

- **Focus:** the photo's subject, from sharp's `attention` crop on a 256 px copy (`photoFrame`, `packages/generator/src/image-pipeline.ts`), used as the photo's `object-position` so the subject stays in the frame at every width.
- **Scrim:** the weakest step at which the text color clears 5:1 over every color under the text, blended in sRGB with the theme background (`scrimFor`, `packages/schema/src/v1.3/hero-photo.ts`; the reviewer then holds 4.5:1 on the rendered page). The build measures the darkest and the brightest value of each channel in the bottom 70% of a 128 px copy (the text reaches about 62% of the hero on a phone, and about 40% of the photo on a computer with a low crop); every color lies between those two corners channel by channel, so after the blend its luminance lies between theirs, saturated colors included. Both corners must clear the target on the same side of the text. Without a measure it assumes black to white. When no step reaches it, there is no `heroPhoto` and the hero renders as fullbleed.
- **Checked again on every build** (`withImmersive`, `apps/jobs/src/immersive.ts`): a hero photo that is now portrait or weak, a missing one, or a logo that now needs a light background gets no `heroPhoto`, so the template renders fullbleed. A photo the measure cannot read keeps its place (`photoFrameOrNone`) and gets the black-to-white assumption.
- **Drawn** (`HeroImmersive.astro`, the compact composition's `immersive` layout): the photo fills the hero; the text sits at the bottom left over a gradient in the theme's background color, solid under the text and fading above it; on the phone the hero is at most 36rem high and the text stays at the bottom. The scrim and the focus reach the page through the site stylesheet (`heroPhotoCss`), never an inline style.

## The drawn page (E64)

`drawing` (optional, `packages/schema/src/v1.3/drawing.ts`) holds the page the AI wrote: colors and fonts as tokens, the CSS and HTML parts of the home page, what each inner page adds, and the sentences it uses (`texts`), each named for the client in `fields`. No facts are in it: those stay in the rest of the config and fill its slots (`docs/freeform.md`). It is filtered again at every render. `drawing.reserve` lists the pages made of our own blocks. Without `drawing`, the site is built from the catalog, as before.

`textFields` lists the sentences as `drawing.texts.<key>` and `drawing.pages.<page>.texts.<key>`, and `withClientEdits` writes them like any other text. `drawingDropped: true` says that the chosen sample could not be finished and the catalog made the site; the client accepts it before paying.
