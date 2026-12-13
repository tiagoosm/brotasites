# E57 PR 3: a visual hero with little text (design)

The owner's brief (E57, PR 3): the hero is image and composition, with little text. Limits that are
measured and enforced: a title of at most 7 words and 48 characters, a subtitle of at most 100
characters in one sentence, one main button (plus an optional secondary link), no paragraphs or
lists, and at most 3 short supporting tags. They apply in the copy playbooks and prompts, in the
style check, in the automatic repair, in schema 1.3 (1.2 sites already published do not change) and
in a measured reviewer check: words, and text under 45% of the hero's height on desktop, with the
hero fitting the phone's first screen. The image or art takes most of the area in all seven
variants. A hero without a photo still looks finished: large type, pattern, ornament or piece, a band
of the exact brand color, never an empty gradient.

Owner's standing rule: no questions. The calls below are mine and are marked as such.

## What exists today

- `heroContentSchema` (1.2, shared by 1.3): title up to 80, subtitle up to 200 characters.
- The client never types the hero text: the AI copy writes it (`packages/ai/src/copy.ts`,
  `copySchema` with 80/200), or the engine's fallback text does (`packages/ai/src/draft.ts`,
  clipped at 80/200).
- `checkStyle` (`packages/ai/src/style.ts`) already requires a concrete fact in the hero.
- Seven variants in `packages/templates/src/v12/variants/Hero*.astro`. Measured on the 1.3 fixture
  (before): text block from 32% to 88% of the hero height on desktop (feast 88%, bento 54 to 64%,
  arch, poster, collage over 50%); bento and feast put the text and stacked cards over 90% on the
  phone. Without a photo, split, poster, fullbleed, arch, bento and feast show a blurred seeded
  gradient (`.gradient-bg`): the "empty gradient" the owner rejects.
- Production: one 1.3 site exists, awaiting approval, and its hero breaks the new limits. No 1.3
  site is approved or published.

## Approaches considered

1. **Tighten `heroContentSchema` for 1.3 outright.** Simplest, but the stored 1.3 config above
   would stop parsing, and any 1.3 config written before this PR would fail its build. Rejected.
2. **Enforce only in the AI and the reviewer, leave the schema alone.** Breaks nothing, but the
   brief asks for the schema, and a config written by hand or by a future path could skip the rule.
3. **A marker on new 1.3 configs (chosen).** Schema 1.3 gets an optional `design.heroText:
   "compact"`. The form's 1.3 builder writes it on every new config; with it, the 1.3 schema
   enforces the limits, the AI writes to them, the reviewer checks them and the templates draw the
   new compact hero. Stored configs without it (all 1.2 sites, the 1.3 config already waiting)
   keep parsing and rendering as before. The jobs rebuild a 1.3 config from the form draft on every
   run (`apps/jobs/src/pipeline.ts`, `formToSiteConfig13`), so the waiting site, which is not
   approved, gets the compact hero when its build runs again; nothing approved or published
   changes. Cost if wrong: a path that rebuilds `design` without `formToSiteConfig13` would drop
   the marker; the pipeline tests cover it.

## The rules (one module)

`packages/schema/src/v1.3/hero.ts`, exported from `@brotasites/schema/v1.3`:

- `HERO_LIMITS = { titleWords: 7, titleChars: 48, subtitleChars: 100, tags: 3 }`.
- `heroTextIssues({ title, subtitle })` → a list of `"title-words" | "title-chars" |
  "subtitle-chars" | "subtitle-sentences"`. Words are runs of non-space characters. One sentence
  means no sentence end (`.`, `!`, `?`, `…`) followed by more text; a final period is fine.
- `shortenHero({ title, subtitle })` → text within the limits, deterministic: the title keeps whole
  words up to 7 and 48 characters and drops trailing small words (de, da, do, das, dos, e, com,
  para, a, o, as, os, em, no, na, por, ao); the subtitle keeps its first sentence and, past 100
  characters, whole words up to 99, without a trailing comma or connector, ending with a period.
  Returns the input unchanged when it already passes.

## Where the rules apply

- **Schema 1.3:** `design` is `designSchema.extend({ heroText: z.literal("compact").optional() })`.
  With the marker, the superRefine reports each `heroTextIssues` item on
  `sections.<hero>.content.title|subtitle` (messages in pt-BR). `formToSiteConfig13` (form13.ts)
  sets it and passes its hero text (the business name and the description's first sentence)
  through `shortenHero`, so a long name still builds; the AI copy rewrites it afterwards.
- **AI copy:** `copySchema(config)` uses `line(48)` with a 7-word refine and `text(100)` for a
  compact config. The playbook (`common.md`) and the copy system prompt state the limits; bump
  `COPY_PROMPT_VERSION` and the playbook version. `checkStyle` gets a `long-hero` issue kind
  (passed the limits for compact configs) so an answer over the limits is retried like any other
  style problem. The engine's fallback text (`draft.ts`) runs through `shortenHero` for compact
  configs.
- **Reviewer, config check (blocking):** `hero-text`, severity high, `where: "hero"`, message
  "Texto do hero passa do limite (...)", fix `{ type: "hero-text" }`, which `applyFixes` performs
  with `shortenHero` (fields in `ai.userEditedFields` are never rewritten; then the finding stays
  for the cascade). Only for compact configs.
- **Reviewer, browser check (blocking, my call):** for compact configs, at 1280 px the hero's text
  block (h1, the subtitle, tags and actions: the union of their boxes) must stay under 45% of the
  hero's height (`hero-text-area`), and at 360 px the main button's bottom must sit within the
  first 740 px of the page (`hero-first-screen`; 740 px is a common phone screen height, my call).
  Both high: they cannot be repaired in place, so the E56 cascade tries another composition. The
  templates are built to pass them, and a test builds every variant with maximal text to prove it.
  The measurements also go into `PageMetrics` for the critic.

## The compact hero (templates)

Only for compact configs: each variant adds `hero-compact` to its section and the CSS for the new
layout lives under it, so configs without the marker render exactly as before (my call, the same
way E57 PR 2 kept 1.2 HTML unchanged).

- **Image first.** Desktop: the visual takes at least 55% of the width (split, arch, collage) or
  the whole band (fullbleed, poster, feast); the hero is at most one screen tall
  (`min(88svh, 52rem)`) and the text block is compact (max 30rem wide). Phone: the title, subtitle
  and button come in the first screen; images either follow or are capped (fullbleed at 38svh).
- **Text block:** a tag line (up to 3 facts), the title, the subtitle, the actions. No paragraph,
  no list: bento's check list of services and feast's extra lines go away in compact mode.
- **Tags (my call):** derived in the template from facts only, never written by the AI, at most 3:
  the neighborhood or city, "Desde <ano>" when the client gave the year, and the opening-hours
  summary (the live "Aberto agora" when it applies). No new schema field.
- **Actions:** the main button, plus a secondary text link only where a variant already has a
  second destination (feast's "Ver o que tem"); the hours line moves into the tags.
- **Without a photo:** `HeroArt.astro`, a panel in the exact primary color with `--fg` set to
  `onPrimary`, the identity's pattern, the ornament piece large, and the business's initial set huge
  in the heading font as a typographic shape (aria-hidden). Every variant uses it where it drew
  `.gradient-bg` before. No blurred gradient in a compact hero.

## Non-goals

- No new AI task, no new schema field beyond the marker, no change to 1.2 sites or to the 1.3 site
  already waiting.
- Other sections, the footer and the closing call are later PRs (4 and 5).

## Verification

- TDD for `heroTextIssues`, `shortenHero`, the schema marker, the copy schema, `checkStyle`, the
  draft fallback, the reviewer config check and its fix, and the browser checks.
- A generator test builds the 1.3 fixture in compact mode with every variant, photo and no photo,
  with maximal text (7 words, 48 chars; 100 chars), and runs the browser checks: no `hero-text-area`
  or `hero-first-screen` finding.
- Screenshots of the 14 cases before and after at 1280 and 390 px, console clean.
- Taste regression: a deliberate look change, so the baseline is updated with `--update`, and the
  PR explains it.
