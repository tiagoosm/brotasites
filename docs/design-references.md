# Design references

Index of the design references reviewed for the catalog. Two rounds so far:

- **E61 (2026-12-24):** real sites of local businesses, one file per family. This part comes first.
- **2026-11-03:** 20 entries of Refero Styles, kept below as written ("Review of 2026-11-03").

The originality rule of `art-direction.md` applies to both: only principles, in our own words. No layout, text, image, brand or exact value of a third party is in this repository.

## E61: the ten families

| Family | Judged | Passed | In Brazil | File |
|---|---|---|---|---|
| Food | 121 | 16 | 12 | [food](design-references/food.md) |
| Beauty | 66 | 18 | 12 | [beauty](design-references/beauty.md) |
| Health | 75 | 15 | 14 | [health](design-references/health.md) |
| Automotive | 70 | 16 | 14 | [automotive](design-references/automotive.md) |
| Home services | 68 | 13 | 10 | [home-services](design-references/home-services.md) |
| Retail | 79 | 14 | 13 | [retail](design-references/retail.md) |
| Education | 76 | 16 | 16 | [education](design-references/education.md) |
| Professionals | 74 | 14 | 12 | [professionals](design-references/professionals.md) |
| Events and creatives | 72 | 16 | 16 | [events-creative](design-references/events-creative.md) |
| Pet, agro and institutions | 68 | 16 | 15 | [pet-agro-institutions](design-references/pet-agro-institutions.md) |
| **Total** | **769** | **154** | **134** | |

A site passed only when it did well on both conversion and looks. That is a judgment: we have no conversion data for any of them. Each file lists its own limits (missing trades and regions, still images only).

### Sources and what their terms allow

| Source | What we found on 2026-12-24 | Used? |
|---|---|---|
| [Refero Styles](https://styles.refero.design/robots.txt) | `robots.txt` refuses Anthropic's robots the whole site. The [terms](https://doc.refero.design/legal/terms-of-use) (section 10) allow learning from it for ordinary design work, and forbid automation or systematic extraction to copy its content, and use of it for datasets or AI training | No |
| [Siteinspire](https://www.siteinspire.com/robots.txt) | `robots.txt` allows an assistant acting for a person; the site itself stopped our browser with a security check. Terms not read | No |
| [Land-book](https://land-book.com/robots.txt) | `robots.txt` allows AI assistants; the site answered 403. Terms not read | No |
| Awwwards | Did not load (502). Terms not read | No |
| Real business sites | Opened as an ordinary visitor, few pages each. A site whose `robots.txt` refused us, or that blocked the browser, was skipped. Their terms of use were not read one by one | Yes |

This answers the "to verify" on the Refero license in the review below: a person may browse it and bring ideas; our tools may not.

## What we measured in our own engine

The engine alone, without the AI art director, on all 427 categories with two business names each (854 rounds per row), no logo and no brand color, first round:

| Client's answers | Directions 1 and 2 start from the same personality | A hero layout repeats among the 3 directions |
|---|---|---|
| No feeling, no photo | 92% of the rounds in education, 100% in the others | 44% (food) to 100% (automotive, home services, pet) |
| No feeling, good photos | the same | 36% (food) to 100% (pet) |
| One feeling, good photos | 94% in education, 100% in the others | 34% (events) to 100% (pet) |
| Two feelings, good photos | 0% | 40% (food) to 100% (pet) |

Why: feelings are optional in the form, only four categories have their own profile (`categoryProfiles` in `packages/engine/src/personality.ts`), and most families are offered two to four hero layouts (`packages/catalog/src/variants.ts`). The art director can choose other personalities, but it picks from the same hero lists. We did not measure its results here.

## What the ten families agree on

1. **The subject of the opening separates two sites more than color and type do.** The request, the place, the person, the facts or the work: each gives a page of a different kind.
2. **Good pages without photos exist in every family.** They open on facts, prices, times, services or type.
3. **The first message matters.** The best sites say what to send, or open a message already started.
4. **Each trade has a worn look:** black and gold, light blue, blue and yellow, cream with an elegant serif. The good sites leave it.
5. **A floating button often covers the main action on the phone.**

**Conflict with a product decision.** Many principles in the family files put tasks, prices or hours inside the hero. Since E58 the hero holds only the name, one line and the button (`docs/schema-1.3.md`, "Name hero"), and the reviewer refuses anything else (`hero-extra-text`). The candidates below respect that: this content goes in the **first section under the hero**.

## Candidates for the catalog (E61)

Proposals, not decisions. **Built so far: 1 and 6** (E62) **and 2, 3 and 4** (E63; see "Status" below). Priority weighs how much each makes the 3 directions differ, how many families gain and the effort. Effort: S (a few files, no new form field), M (new variant or optional field), L (schema, form, templates and reviewer).

| # | Candidate | Families that gain | Effort | Conflict or care | What makes it different from today |
|---|---|---|---|---|---|
| 1 | **Three different starting points.** A personality profile for each group of categories, existing hero layouts opened to the families they fit, and no repeated layout in a round while another fits | All; most of all pet, automotive, home services | S | Changes new directions only. Each opened layout needs its four photo states checked | Today two of the three directions start alike, and two to four layouts serve three directions |
| 2 | **A different subject under the hero.** Each direction leads with another subject (request, place, person, facts or work), never repeated in a round | All | M | The hero stays as in E58. Needs a new axis in the engine and in the redo rules | Today the order and size of sections change, not what the page is about |
| 3 | **Doors.** Four to six services, needs or departments as large solid blocks, each with its own link | Food, home services, retail, professionals, events | M | E57 keeps item buttons to food and retail: in other families the word must be a question, not an order. Regulated trades need care | `servicos-*` variants are cards, menus and lists of equal, quiet items. Needs no photo |
| 4 | **Board with favorites.** Two or three items or prices the client picks, in very large type, then compact rows by group | Food, beauty, retail, automotive, events | M | "Best seller" only if the client says so. Law hides prices | Every item has the same weight today. Needs no photo |
| 5 | **Facts in large type.** Address, today's hours, area served, registration or capacity as the main picture of a section | Health, home services, events, pet, food | M | Starts with facts we already have; capacity, plans or a weekly meeting are new optional fields. Never empty, never invented | These facts are small text or live in the contact section. Needs no photo |
| 6 | **Color moods beyond the trade's cliché.** One non-cream recipe for `acolhedor`, one cool range for `robusto`, and at most one cream-with-serif direction per round | All, when the client has no colors | S to M | Client colors keep the E59 rules; all AA checked | `acolhedor` has only light cream recipes, `robusto` only warm hues without a client color |
| 7 | **Contact that starts the talk.** A WhatsApp message written by code for each category ("what to send"), and on the phone a fixed bar with two actions in place of the round button | All | M | Does not make directions differ: it is here for how often it appeared. The message only has blanks to fill, no claim | The main link opens an empty chat, and the round button can cover an action |
| 8 | **Photos as one set.** The same flat ground around item photos, and plain gray for place and team photos | Food, beauty, retail, home services, events | S to M | Work, food and products keep their real color. Photos stay rectangular (E58) | `duotone` tints a photo; nothing evens out a group of ordinary phone photos |
| 9 | **Two new shape styles.** Square cards with pill buttons, and a "painted sign" with thick outline and hard shadow | Home services, automotive, events, education, food | S | The sign style only for `ousado` and `robusto` | `shapes.ts` has five radius sets: none joins square cards with pill buttons, and none has an outline style |
| 10 | **First visit by moments.** Steps with a moment or an hour (before, on arrival, after) and a short list of what to bring | Health, education, beauty, events, pet | M | Optional field; the AI adds no promise and no health advice | `como-funciona` numbers its steps and says nothing about time |
| 11 | **Gallery that explains.** Photo edge to edge in its cell, visible caption, and a layout for three to five works | Professionals, events, beauty, home services, retail | M | Captions come from the client. A patient, a child or a customer is never described | Descriptions are only alternative text today; portfolio cards are all equal |
| 12 | **Weekly timetable.** Classes, services or meetings by day and hour, as a grid on a computer and day cards on the phone | Education, pet and institutions, some health and beauty | L | New form field and block | The schedule is one short text today. Needs no photo |

### How the candidates were judged

- **Difference.** 1, 2, 3, 4, 5 and 12 change what the page is, so they weigh most. 6, 8 and 9 change how it looks. 7, 10 and 11 make every direction better but not more different.
- **Default AI look.** None adds a gradient, glow, spinning badge, numbered label for decoration or cream page with a terracotta accent. Candidate 6 limits the last one. Candidate 9's sign style must stay rare, or it becomes a cliché of its own.
- **One bold idea per direction.** Doors, board, facts and timetable should not share a page: one leads, the rest stays quiet.
- **Before entering the catalog,** each passes the four photo states and the variant tests of `art-direction.md`, and the owner's taste calibration.

### The nine candidates of 2026-11-03

| Old candidate | In the catalog today? | Now |
|---|---|---|
| 1. Tone-shift rhythm without lines | Partly: `calm` and `aba` (`rhythm.ts`) | In 6 |
| 2. Single-radius shape set | Partly: `soft` (`shapes.ts`) has small, close radii, with buttons to match | In 9 |
| 3. Square cards, pill buttons | No | In 9 |
| 4. Edge-to-edge photo card | Partly: `ItemFrame.astro` (one crop for items) | In 11 |
| 5. One color per page | Partly: one accent per palette, no rule for its use | In 6 |
| 6. Pill highlight on a title word | No: color, italics or underline (`HeroPoster.astro`) | Dropped: the hero's title is now the business name |
| 7. Two type voices | Partly: the font pairs (`fonts.ts`) already limit it | Dropped: a rule we mostly follow |
| 8. Slower motion for `elegante` | Partly: `tuning.ts` lowers its motion | Dropped: little visible gain |
| 9. Rotating text badge | No | Dropped: decoration, and close to the look we avoid |

### Owner's choice

Recorded on 2026-12-24: **all twelve candidates**, with one condition. In the owner's words: "Todos, porém não quero que seja exato, quero que tenha várias opções para a IA escolher, mantendo o catálogo rico de variedades".

So a candidate is not one fixed design. Each enters as a **family of options** in the closed catalog, and the art director picks among them, within the engine's rules (AA, distances, identity lock). A candidate is done only when it brings at least three options that look different, or, for 1, 7 and 12, enough choice for each trade.

The options below are our proposal for that, to be calibrated with the owner when each is built:

| # | Options for the art director to choose from |
|---|---|
| 1 | Several personality trios for each group of categories, not one; every hero layout that fits the family |
| 2 | Five subjects (request, place, person, facts, work), each led by more than one section variant |
| 3 | Two to six doors; equal grid, one large door, or stacked bands; one color, a tone for each door, or outline only; with icon, numeral or type alone |
| 4 | One, two or three favorites; price first or name first; beside, above or among the compact rows; one or two columns |
| 5 | Card, ruled table, strip or one giant fact; two to five facts; light, dark or brand ground |
| 6 | Three or more color moods for each personality, light and dark; none tied to a trade |
| 7 | Messages by category and by action; phone contact as a bar with two actions, a bar with one, or the round button |
| 8 | Brand, surface or neutral ground; real color or gray for places; even border or full crop |
| 9 | Square and pill, painted sign, thin outline, and mixes with the five shape sets of today |
| 10 | Timeline, three columns, checklist or cards; by hour, by moment or by step |
| 11 | Mosaic, uneven row, one large and small ones, or list with photo; caption below, beside or on a solid strip |
| 12 | Week grid, day cards or list by period; one main meeting in large type |

**Variety has rules too.** Options live in `packages/catalog`, are never invented at run time, and each passes the four photo states and the variant tests. Building them is a next step, with its own plan and pull requests.

Suggested order: 1 and 6 (small, every family gains); 2, 3 and 4; 5, 8 and 9; 7, 10 and 11; 12 last, since it changes the form.

### Status

| # | State | Where |
|---|---|---|
| 1 | Done in E62 PR 1: 3 to 5 personality trios for each group of categories, more openings for each family, none repeated in a round | `packages/engine/src/starting-points.ts`, `docs/art-direction.md` |
| 6 | Done in E62 PR 2: 4 to 6 color climates for each personality, light and dark, and rules between the 3 palettes | `packages/catalog/src/climates.ts`, `packages/engine/src/round-colors.ts` |
| 2 | Done in E63: each direction of a round leads with another of the site's subjects; the two rules live in the engine and in the prompt. Address and hours as a subject wait for 5 | `packages/engine/src/directions.ts` (`drawStyle`) |
| 3 | Done in E63: `portas`, `porta-grande` and `portas-faixas`, solid or outlined, 2 to 6 services | `packages/templates/src/blocks/recipes.ts`, `docs/blocks.md` |
| 4 | Done in E63: `quadro-lado`, `quadro-topo` and `quadro-dupla`. The first services lead, in the client's order; a field to pick favorites is left for when the form changes | the same files |
| 5, 7 to 12 | Not built | |

Numbers before and after: `docs/ai-evals/e62-comparison-2026-12-24.md`. In E62 the owner also asked for no loose geometric shapes: a future candidate must not bring them back.

### Also found, outside the catalog

- Fixed on 2026-12-27: `ServicosMenu.astro` showed the label "Cardápio" on beauty sites too.
- A business with a fixed address cannot give an area served: `packages/schema/src/v1.2/form.ts` stores it empty.

# Review of 2026-11-03: Refero Styles

Reviewed on 2026-11-03 at https://styles.refero.design/. It is a beta library of website style guides, each with colors, type, spacing and components. The page claims 2,000+ entries; 20 were visible at review time.

### How this document is used

- **Originality:** the same rule as `art-direction.md` ("Originality rule") applies. These are third-party works:
  - only principles are recorded here, in our own words;
  - never copy a layout, text, illustration, brand, logo or exact value;
  - no third-party style guide file is stored in this repository.
- **License:** the library's license and terms of use were not visible on the pages reviewed. Treat every entry as protected until the owner checks the terms ("to verify"). This applies before any wider use of the library, for example through its MCP connector.
- **Fit:** almost all entries are software and finance product sites. Our clients are bakeries, salons, caterers, photographers and similar local businesses, with real photos, WhatsApp as the main action and a mobile audience. Principles are taken only where they transfer; the many that depend on product screenshots, dashboards or 3D hardware are left out.

### Kept (8 of the 20 reviewed)

Each line gives the principle and the personality it feeds.

| Reference | Principle taken | Feeds |
| --- | --- | --- |
| Notion | A warm off-white canvas with pure white cards on top; hierarchy through one near-black at several opacities; very heavy, tightly tracked display type that relaxes at body sizes; a serif only for editorial moments; hairline low-contrast borders instead of shadows; a pill highlight around one key word in a title; small hand-drawn style marks for friendliness | acolhedor |
| Perplexity AI | A paper-warm base with no pure black or white; a single deep accent used for state (active, selected, a faint glow around the main control); only two type weights; flat surfaces separated by color and spacing rather than elevation | acolhedor |
| ElevenLabs | A warm "eggshell" base with a deeper warm band for sections and cards; light-weight display titles with tight tracking; black pill primary button, light pill secondary; the accent colors live only inside illustrations, never in controls; soft gradient shapes as the one big visual | acolhedor, elegante |
| Intercom | Section changes made by shifting the background tone instead of drawing divider lines; one single small corner radius everywhere; a light-weight sans at large sizes for a quiet voice; small widely tracked uppercase labels; a light serif for some paragraphs; at most two type voices per screen | elegante |
| Steep | A regular-weight serif for large titles with half-step weights in the sans for hierarchy (no jump to bold); one warm peach callout allowed per page as the only color; hairlines do the separating; generous gaps between sections | elegante |
| monopo saigon | Quiet type (light weight, very tight leading at large sizes); square cards and images with fully rounded buttons only; full-width unframed project photos; one large soft color field behind the hero; slow, deliberate motion with a gentle ease-out; a slowly rotating circular text badge as the one ornament | elegante, moderno |
| teenage engineering | A catalogue rhythm: a strict grid, regular spacing, photos running edge to edge in their cell so the photo is the card; square corners; flat light and dark bands for depth; faint, small type that lets the objects lead | moderno |
| Wise | A deep green with one bright, rarely used accent; a very heavy display face for headlines against a clean sans for everything else; fully rounded buttons and tags; dark inverted cards on a light page; green- or warm-tinted neutrals instead of pure gray | robusto, ousado |

### Discarded (12 of the 20)

| Reference | Why |
| --- | --- |
| Apple iPhone Duo, Apple iPhone 18 Pro | Hardware showcase built on product renders and a dark gallery; no equivalent for a local business |
| Brex, Ramp, Origin Financial | Finance product sites: cold, data-driven, trust through compliance cues (which `art-direction.md` excludes as decoration) |
| Reflect Notes, ORYZO AI, Dala | Dark, "cosmos" and AI-product aesthetics; they point toward the look we are trying not to have |
| Figma, Vercel, Ui | Tool sites that depend on product screenshots or code motifs |
| OpenAI | A research-notebook look that depends on long editorial text |

### Principles worth turning into catalog ideas (candidates, not decisions)

These are proposals for the next catalog round. None is built. Each must pass:

- the taste calibration with the owner (E6);
- the variant tests: AA contrast, 360/768/1280 px, 44 px targets, reduced motion, no JavaScript of its own.

The candidates:

1. **Tone-shift rhythm without lines.** Section changes are marked only by a background tone step (cream, deeper cream, white card), plus hairlines, with no shadows. The catalog already has tone sequences; this would add a "paper" sequence for the acolhedor and elegante personalities.
2. **Single-radius shape set.** One small radius for everything (cards, inputs, images), with fully rounded buttons and tags. Today's shape sets could gain this as a named option.
3. **Square-and-pill shape set.** Square cards and photos, pill buttons only (the monopo and teenage engineering pattern).
4. **Edge-to-edge photo card.** The photo fills its grid cell with no padding or frame, and the caption sits below. It works for food, beauty and creatives with good photos. It needs a fallback for weak or missing photos (the four states of the variant tests).
5. **One-color-per-page rule.** A warm neutral page with a single accent (or a single "callout" block), used rarely; the accent appears in controls only for state.
6. **Pill highlight on one title word.** Already close to the "one highlighted word" principle in `art-direction.md`; this would add the pill-behind-the-word form.
7. **Type voices.** At most two voices per screen: a light or regular display face, half-step weights in the sans, and small tracked uppercase labels.
8. **Slower ease-out for elegante.**
   - About 0.7 to 0.9 s, within the 900 ms limit of `default-motion.md` (owner's decision of 2026-11-03: never above it).
   - `default-motion.md` has a single choreography and a single preset this round, so this would become a per-personality duration scale inside that limit, not a new choreography.
9. **Rotating text badge.**
   - One slow circular text badge as an ornament.
   - It uses a fact the client gave (for example the neighborhood or "Desde {ano}"), never an invented one.
   - It would need a new `data-anim` behavior, since variants cannot declare their own motion (`default-motion.md`).

### What not to take

- **No photos:** most of these references have almost no photos. Our sites live on the client's photos and need good states for weak or missing ones.
- **AI aesthetics:** dark "AI" gradients, constellations, glows and 3D are excluded by `art-direction.md` (no 3D, no WebGL on client sites).
- **Light type at small sizes:** very light weights fail AA and readability on phones. Any light display face is limited to large sizes and checked for contrast.
- **Tiny text and faint separators:** thin 13 px body text, tiny captions and low-contrast hairlines as the only separator conflict with the 44 px touch targets and AA rules.
- **Screenshot-dependent patterns:** anything that depends on a product screenshot, a code block or a dashboard.
- **Long animations:** anything slower than the 900 ms limit of `default-motion.md`.

### Next steps (owner)

- Check the library's terms before using more than principles (and before connecting its MCP).
- Send more references of local-business sites (bakeries, salons, photographers, caterers). They will map better than software sites to the families we ship first.
