# E56 PR 5b: pages in the form, the pipeline on 1.3, copy per page, dashboard tips

## Intent

PR 5a taught the generator, the reviewer and the Worker to build and serve a 1.3 site with
pages. Nothing produces one yet: the form still writes a 1.2 config. This PR closes the loop:
the client turns pages on in the form, gives the minimum each page needs, the jobs build a 1.3
config, the AI writes each page's title and intro under the copy rules, and "Meus sites" tells
the client what would earn a page ("adicione 3 fotos para ganhar a página Galeria").

The owner gave the brief and the standing rule to proceed without asking; every call below is
mine and marked as such.

## Goals

- Step 3 becomes "Páginas" ("Quais páginas o seu site vai ter?"). The family's recommended
  pages (`familyInfo[family].recommendedPages`) come on, each with a one-line explanation.
- Step 4 shows, for every page that is on, the fields that page needs and its minimum.
- `formToSiteConfig13` builds a 1.3 config; the jobs use it for directions, build, publish and
  release, and every stage that reads or rewrites a config accepts 1.2 and 1.3.
- The copy step writes a title and an intro per own page; facts (names, prices, schedules,
  brands, numbers, history) stay as the client typed them.
- The reviewer reads page text in its gates (claims, blocked topics) and counts the client's
  page answers as source text.
- The site's page in "Meus sites" lists up to 3 tips from the hybrid rule.
- Editing after approval talks of pages; CLAUDE.md, `docs/form-flow.md`, `docs/product.md`
  and `docs/ai-and-reviewer.md` follow.

## Non-goals

- No new photo limit: 12 photos per site, as today. A gallery page needs 9 (hero and about
  photos come out of the 12), a portfolio page 9; both fit.
- No team photos, no per-item catalog photos (the schema allows them; the form adds them in a
  later step if clients ask).
- No migration of stored 1.2 configs: they keep rendering as 1.2 until the site is rebuilt.
- No database change.

## Anti-goals

- The AI never writes a price, a number, a brand, a course schedule or a history.
- A page never appears empty: the hybrid rule (PR 5a) still decides page, anchor or hidden.
- Testimonials stay optional and real-only.
- Sending the form is never blocked by a page under its minimum (form-flow "Missing data"):
  the page just stays off and the dashboard says what is missing.

## Approaches (my call)

1. **Carry 1.3 end to end (chosen).** New builds are always 1.3 (with an empty `pages` the
   site is the landing page it was). The jobs, the AI and the reviewer take
   `AnySiteConfig = SiteConfig | SiteConfig13` and parse with `safeParseAnySiteConfig`, so a
   stored 1.2 config still works and a 1.3 one keeps its pages through review, storage and
   publish.
2. Keep the 1.2 pipeline and attach `pages` at the build edge. Rejected: the stored
   `report.config` would be 1.2, publish and release would lose the pages, and the reviewer
   would never see page text.
3. Two pipelines by version. Rejected: twice the code for the same steps.

## Design

### Schema (`packages/schema`)

- `v1.3/site-config.ts`: `AnySiteConfig` and `safeParseAnySiteConfig(input)` returning
  `{ success: true, data } | { success: false, error }` (the version decides the schema).
- `v1.2/form.ts` (the form stays in 1.2's module, since 1.3 re-exports it):
  - `FormDraft.pages?: FormPageId[]`, where `FormPageId` is an own page kind other than
    `sobre` (its extras ride the about section). `pagesOf(draft)` returns the client's choice
    or, for a new draft, the family's recommended own pages; `antes-depois` only in
    `beforeAfterFamilies`.
  - `contentAnswersSchema` gains `catalog` (per catalog kind, up to 48 items: name 60,
    description 200, price 30, category 40), `team` (16: name, role, bio 130), `courses` (24:
    name, description 130, schedule 60, price), `brands` (30 names of 40), `about` (history
    1200, up to 6 values, up to 4 numbers `{value 12, label 40}`). Photo `use` gains
    `portfolio`, `antes` and `depois`.
  - `formToSiteConfig13(draft, options)`: the 1.2 builder plus `schemaVersion: "1.3"` and
    `pages`: one entry per kind in `pagesOf(draft)` (enabled only when the page has its
    minimum, so the strict schema never fails), plus the about extras when given. Photos
    tagged `portfolio` become portfolio items (alt as title); `antes` and `depois` pair in
    order. Tagged photos leave the gallery. `areas-atendidas` is on when the client has no
    fixed address and listed areas.
  - `pageTips(draft, options)`: from the 1.3 config and `pageRules`, up to 3 pt-BR tips, the
    closest to a gain first: "Adicione mais 3 fotos para ganhar a página Galeria." (anchor
    below `pageAt`) and "Adicione 2 trabalhos para mostrar Portfólio." (on, below `min`).
- Step 3 keeps its slug `secoes` (URLs and stored progress); title "Páginas".

### Jobs (`apps/jobs`)

`runDirections` and `runBuild` call `formToSiteConfig13`; `runBuild` parses with
`safeParseAnySiteConfig`. `cascade`, `store`, `supabase-store` and `workspace` take
`AnySiteConfig`.

### AI (`packages/ai`)

- `copySchema`: `pages` holds `{ title: 60, intro: 300 }` for each own page whose plan mode is
  not hidden. `copyInputFrom` sends each such page's title, intro and item names and texts as
  data (prices out). `copyFields` writes `pages.<id>.content.title|intro`; `applyCopy` writes
  into the page entry and skips paths in `ai.userEditedFields`; `copyFromConfig` reads them.
- `sourceTexts` includes the pages, so the fact check accepts the client's own words.
- The simulated provider returns the pages unchanged; the director and the evaluator parse
  with `safeParseAnySiteConfig`.
- `playbooks/common.md` gains "Páginas": what a page title and intro do, per kind, with the
  same copy rules; the playbook version moves.

### Reviewer (`packages/reviewer`)

All config types become `AnySiteConfig`; `checkConfig` and the repair loop parse with
`safeParseAnySiteConfig`; `textsOf` adds every page text (titles, intros, items, team bios,
history, values).

### Platform (`apps/platform`)

- Pages step: "Páginas do seu site" lists the home page (always), the section pages
  (Sobre, Serviços, Galeria, Depoimentos, Dúvidas, Contato always), the family's other
  recommended pages, then "Mais páginas" (closed `details`) with the rest; "Na página inicial"
  keeps Diferenciais and Chamada final. Each row: name, one line, a switch.
- Content step: one card per own page that is on, with its minimum in the note; a card for
  the about extras when Sobre is on; photo "Onde usar" offers Portfólio and Antes/Depois only
  when those pages are on.
- Site page in "Meus sites": "Para ganhar páginas" with up to 3 tips while answers can change.
- Editing after approval: the link reads "Páginas"; the hint says pages.

## Left to the builder

Exact copy of the one-line explanations; card order inside step 4 follows the pages step.
