# E57 PR 5: richer, highlighted sections (design)

Owner's brief (E57 PR 5): audit every section variant and block against the E56 contact sheet and raise the finish, without inventing facts and within CSP, weight and accessibility; a 1 to 5 finish rubric per section (phone and desktop) used by the E56 visual critic, every variant at 4 or more, the rest rewritten or retired. The owner's standing rule: no questions, the calls are recorded here.

## Why

The end-of-E56 sheets (`docs/ai-evals/baseline-2026-12-11/`) show sections that are correct but thin: small service cards with the price in plain text and no way to order, highlights that are a row of small icons, a closing call that can land on the same neutral tone as its neighbors, and the "desde 2017" numeral still overlapping the paragraph beside it (open item 1 of `critique.md`). The client should get a site whose sections each have a clear identity and a reason to look at them, made only from what the client told us.

## Goals

1. A measured **finish rubric** (1 to 5, per section, at 360 and 1280 px), read in the browser, used by the simulated critic and asked of the model critic, and enforced: every section variant scores 4 or more.
2. **Richer sections** for new sites, following the brief's list per section.
3. The open overlap defect (display numeral over text) becomes a measured defect that caps the score.

## Non-goals and anti-goals

- No invented facts: no statistics, counts, years, awards or quotes the client did not give. Ordinal numbering (01, 02...) is layout, not a claim. Numbers shown are only the client's (prices, year founded, hours).
- 1.2 sites and stored 1.3 sites never change on their own: the richer markup and CSS only apply to configs that carry the new marker.
- No new JavaScript, no inline styles (CSP `style-src 'self'`), no external requests. Motion stays the existing `data-anim` reveal (preset durations, at most 900 ms) and respects reduced motion; hover lifts are CSS only and off under reduced motion.
- No new section ids, no new content fields, no change to direction ids.

## Approaches considered

- **A. Opt-in marker (chosen).** `design.sections: "rich"` (schema 1.3, optional), set by `form13` for every new config, like `heroText: "compact"` (PR 3) and `footer: "rich"` (PR 4). Variants read it and add markup; CSS lives under `body.sections-rich`. Old sites keep their look byte for byte.
- B. Change every variant for everyone: rejected, it changes stored sites on republish.
- C. A second set of variant ids in the catalog: rejected, 24 new components and catalog churn for the same result; stored identities would still point at the old ids.

## Design

### Marker

`design13Schema.sections: z.literal("rich").optional()`, written by `form13` (`design: { ..., footer: "rich", sections: "rich" }`), JSON Schema regenerated. `Home.astro` and `SubPage.astro` put `class="sections-rich"` on `<body>` when it is set. Variants get it through `config.design.sections` (the `shared` config they already receive).

### Finish rubric (measured)

In `packages/reviewer/src/browser-checks.ts`, `measure` gains `sections: SectionFinish[]` per page and width: `{ id, score, missing: FinishCheck[], overlap: boolean }` for each top-level `main section[id]` except the hero (`#abertura`). Five checks, one point each, score = max(1, points), and an overlap caps it at 2:

| Check | Passes when |
|---|---|
| `identity` | the section shows a short tag (`.label`, visible) and its title (`.section-title`, or an h2) |
| `hierarchy` | the title's font size is at least 1.5 times the page body size |
| `piece` | the section shows at least one visual piece: a loaded image, an inline svg (icon, ornament, divider excluded), an element marked `[data-piece]` (numeral, highlighted price, quote mark), or a card (an element with a box shadow, or a background different from the section's) |
| `space` | the section's vertical padding (top plus bottom of the section box to its content) is at least 64 px on the phone and 96 px on the desktop |
| `edge` | the section's background differs from the previous section's, or a divider sits at its top, or it carries a pattern |
| overlap (defect) | two visible text boxes inside the section intersect by more than 4 px both ways (leaf text elements and `[data-piece]` numerals), decoration (`aria-hidden`) excluded |

`missing` names the failed checks, so a report says why. The constants (`FINISH_MIN = 4`, the paddings, the 1.5 ratio) are exported.

### Critic

- `SimulatedCritic` returns `finish` (the per-section scores of each measured page and width) and adds one low `agent:finish` finding per section under 4 ("Seção servicos com acabamento 3/5 no celular: falta peça visual."). Low findings never hold a site.
- `TwoPassCritic`: the answer schema gains an optional `finish` list (`{ section, phone, desktop }`, integers 1 to 5); the prompts describe the rubric in words; prompt versions bump to `2026-12-13.1`. Sections the model scores under 4 become the same low finding.
- `AgentResult.finish` is optional, so nothing that stores results breaks.

### Enforcement

- **Variant audit (e2e, `packages/reviewer/test/e2e/sections-finish.test.ts`):** builds fixture-v13 with the marker three times, each time assigning every section its 1st, 2nd or 3rd variant from the catalog, under two personalities, measures at 360 and 1280 and asserts every section scores at least 4 with no overlap. This is the "every variant at 4" gate; a variant that cannot reach it is rewritten in this PR or retired from the catalog.
- **Taste regression:** the report gains `finish`: per variant key (the section's variant id, or `layout:<section>` for an art-director layout and block recipe), the minimum and mean score over every direction, page and width, and `finishBelow` (keys under 4). The comparison fails when a key under 4 appears that the baseline did not have. The baseline is updated with `--update` in this PR (deliberate look change), and the PR body explains the move.

### Richer sections (under `.sections-rich`)

Common to every section:
- A short tag on every section (most variants have one; the closing call variants get "Vamos lá" / their own), title on a larger step with tighter leading, and a vertical rhythm of `clamp(4rem, 10vw, 7.5rem)`.
- Cards gain depth: a shadow tinted with the text color (`color-mix`), a hover lift of 2 px and a stronger shadow, and a visible focus ring on cards that hold a link (`:focus-within`); the lift is off under `prefers-reduced-motion`.
- The closing call (`cta-final`) always takes the **brand** tone (the client's exact primary color, already AA with `onPrimary`), and the section after it reads that tone as its previous one, so the divider follows.

Per section (only from content the client gave):
- **Serviços:** each item keeps its icon (or an ordinal badge when it has none), the price in a highlighted pill (`[data-piece]`), and a "Pedir" link to WhatsApp with the item name (`orderLink`, existing) when the business has WhatsApp; 44 px target, `aria-label="Pedir {item} pelo WhatsApp"`.
- **Sobre:** the image framed with the identity's shape, and a fact strip from the form only (year founded "desde 2017", city and state, professional registration when given); the year numeral gets its own row or column, which fixes the overlap.
- **Diferenciais:** large ordinal numerals (`01`, `02`...) in the heading font beside each item (`[data-piece]`, `aria-hidden`), keeping the icons.
- **Como funciona:** large step numerals in the same way.
- **Galeria:** the grid variant leads with a wide first tile (mosaic rhythm); the mosaic and polaroid variants keep theirs.
- **Depoimentos (only real, authorized):** a large quote mark piece and the first testimonial set larger.
- **FAQ:** questions in cards with a plus/minus indicator (CSS on `details[open]`) and the numbered order.
- **Chamada final:** the brand band above, the title at display size.
- **Contato:** an hours card ("Horários", the week from the form, today highlighted by the existing script) and a "Como chegar" button when the address is fixed and `showMapLink` is on.

### What the builder decides

Exact sizes, shadows and spacing within the tokens (`--radius-*`, `--step-*`, `--space-*`), which variant markup changes are needed to pass the audit, and copy of the short tags (pt-BR, plain, no section numbers).

## Constraints

- CSP: styles only in `site.css`/component `<style>`; no `style=` attributes, no new scripts.
- Weight: the site CSS may grow by at most 6 KB gzip-equivalent; no new fonts or images.
- Accessibility: AA contrast with the existing tone pairs, 44 px targets, axe clean, the "Pedir" links have accessible names.
- Tests first (TDD); no real AI in tests; the taste regression stays green against the updated baseline (mean must not fall).

## Calls I made (owner said no questions)

1. Opt-in marker `design.sections: "rich"` instead of changing all sites.
2. The rubric is measured (five checks plus the overlap defect), so it runs in CI; the model critic gets the same rubric in words.
3. `cta-final` always on the brand tone for new sites.
4. Ordinal numerals are allowed (layout, not claims); no other numbers that are not the client's.
5. Blocks and art-director layouts are scored in the taste regression under `layout:<section>`; the hard "at 4" gate for them is the regression's "no new key under 4" rule.
