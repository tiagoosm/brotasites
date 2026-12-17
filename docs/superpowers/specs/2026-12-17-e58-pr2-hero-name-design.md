# E58 PR 2: hero with only the name and a description

## Intent

The owner wants the hero of new sites to say who the business is and what it does, and nothing
else: the business name, exact and big, a short description made only of the client's own facts,
and the main button. No tagline written by the AI, no tags, no promise. Sites already published
never change on their own: only configs built from the form after this PR get it.

## Goals

- New value `design.heroText: "name"` (schema 1.3). Configs with `"compact"` (E57) and without a
  value keep rendering exactly as today.
- `formToSiteConfig13` writes `"name"` for every new config.
- In `"name"` mode the hero is: `h1` = `business.name` exactly as the client typed it; one line of
  description; the main button (and the existing secondary link of the feast layout). No tags.
- The description comes from facts only, built by code (`heroDescription(config)`), never by the
  AI:
  - the names of the client's services, as typed, in form order: "A, B e C";
  - at most 3 items, at most 4 words per item, at most 48 characters in all;
  - an item over 4 words is skipped; items are dropped from the end until the line fits;
  - without a usable service: the category's label in lowercase ("barbearia", "padaria").
- A validator, `heroDescriptionIssues(description, sources)`, rejects: more than 3 items, an item
  over 4 words, more than 48 characters, and any word not taken from the sources (the services'
  names and the category label; "e" and commas are the only joiners). It is blocking in the
  schema refine for `"name"` and in the reviewer's config checks.
- The long name shrinks to fit 2 lines (reuse `heroTitleCap` with a 2-line rule and
  `headingWidth`); the name is never cut or rewritten.
- All 7 hero variants (split, feast, poster, fullbleed, arch, bento, collage) use it through
  `HeroCompact`/`HeroText`, which already serve every variant.
- Reviewer, browser checks (blocking, `high`): on a `"name"` hero, the text block takes under 40%
  of the hero's height on desktop (≥1024 px; `"compact"` keeps 45%); the hero's button ends inside
  the phone's first screen (existing `HERO_FIRST_SCREEN_PX`); a new check that the hero holds only
  the `h1`, the description and the actions (no tags, no other paragraph).

## Non-goals

- Changing `"compact"` heroes or stored configs. No migration.
- Rectangular photos and the immersive hero (PR 3), the footer (PR 4).
- AI copy for the hero: in `"name"` mode the AI's hero title and subtitle are not used.

## Anti-goals

- Any word in the description that the client did not give (no "artesanal", "de qualidade",
  "o melhor"), any verb or promise.
- A cut or re-cased business name.

## Constraints

- Schema is the single source of truth (`packages/schema`); the templates, reviewer and AI read
  `isNameHero`/`heroDescription` from there.
- Product text in pt-BR; code and docs in English. Document in `docs/schema-1.3.md`.
- No real AI, Cloudflare, Stripe or email calls in tests.

## Approaches

1. **Deterministic description in the schema, written into the config at build time (chosen).**
   `formToSiteConfig13` sets `hero.content.title = business.name` and `subtitle =
   heroDescription(...)`; the AI step leaves the hero alone in `"name"` mode; the reviewer
   re-derives and blocks any drift. The stored config shows exactly what is drawn, and the gate is
   easy to verify.
2. Templates compute the description at render time from `business` and the services section.
   Simpler data, but the config's hero content would lie about what is shown, and the reviewer
   could not check the text without re-rendering.
3. Let the AI write the description under a strict validator. More natural phrasing, but every
   output would need the word check and a fallback anyway, and it costs tokens for no fact the
   code does not already have.

## Calls I made (owner's rule: no questions)

- The description's sources are the services' names and the category label only, as the
  owner's prompt says; products, menu items and the business description are not used.
- Services keep the client's casing; only the category label is lowercased.
- The category label comes from `business.categoryLabel` when set, else the taxonomy's label.
- No tags in `"name"` mode (the hours and place stay in the contact section and footer).
- A muay thai gym is the "academia" category with "Muay Thai" among its services: the
  description reads "Muay Thai, …" from the services.

## Left to the builder

- Exact CSS for the 2-line name cap; the copy of the reviewer messages (pt-BR, plain).
