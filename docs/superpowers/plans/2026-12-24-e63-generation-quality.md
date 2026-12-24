# E63: better generated sites

**Goal:** generated sites look made for their trade, read well with little text, and keep the technical quality they have.

**Spec:** the owner's E63 prompt and the ten problems of stage 0, approved on 2026-12-24. One branch and one pull request per front; nothing is merged without the owner's OK.

**Constraints**

- The product runs without skills; the AI has no tools and answers validated JSON. No price, client data or legal text changes.
- A skill never overrides `CLAUDE.md`: nothing invented, AI free inside the catalog, no loose shapes, the E58 hero, rectangular photos, the client's colors (E59), the round rules (E62).
- Approved sites and drawn directions keep their look. A template fix that would reach older sites on a rebuild is named in its pull request.
- No new dependency, migration or variable. Tests in simulated mode. A run with a real model needs the owner's OK, with its cost.

## The ten problems and where each is solved

| # | Problem | Front |
|---|---|---|
| 1 | Service icons come from the item's position: bread, cake and coffee in a workshop | 2 |
| 2 | With many services the home page names none | 2 |
| 3 | With little text the same sentence is in every section | 2 (layout), 3 (text) |
| 4 | Six families without a playbook, seven outside the text evaluations | 1 (measure), 3 |
| 5 | Section titles 2 to 63 px away from their content's edge; closing title and button on different axes | 2 |
| 6 | The same skeleton everywhere: a handwritten tag on every section, sometimes repeating the title; "Cardápio" in a salon | 2, 5 |
| 7 | Palettes that do not suit the trade (a pink electrician) | 5 |
| 8 | WhatsApp opens with no message; the phone header's button breaks in two lines | 2 |
| 9 | Structured data without hours, type or the WhatsApp number; inner page titles without the city | 4 |
| 10 | Footer name cut, stretched "Pedir", gallery holes, contact twice in a row | 2 |

## Fronts

1. **Measure** (`step-63-1-measure`). The evaluators cover the ten families, and the real one keeps its texts. A polish measurement (`packages/reviewer/src/polish.ts`) counts each measurable problem in the taste regression; the count may only go down. It never holds a site in production.
2. **Templates** (`step-63-2-templates`). Phone first. Each fix starts from its polish check.
3. **Text** (`step-63-3-playbooks`). Playbooks for automotive, health, home-services, retail, professionals and pet-agro-institutions; `common.md` and the current ones reviewed. Before it: the real sample, with the owner's OK.
4. **Local SEO and speed** (`step-63-4-local-seo`). JSON-LD, titles and descriptions per page, a speed budget in CI.
5. **Art direction** (`step-63-5-art-direction`). Colors that suit the trade as a suggestion, never an order; E61 candidates 2, 3 and 4.
6. **Proof** (`step-63-6-proof`). Before and after: sheets, evaluations, unlabeled pairs for the owner, cost per site. What did not improve is reverted.

Fronts 3 and 4 share no file and may run side by side. Front 5 comes after 2.

## Front 1, tasks

- [x] `evalBusinesses` in `packages/ai/src/evals/businesses.ts`: the 30 businesses and the 7 niches, the first ten one per family. `evaluate`, `evaluateModels` and `evalPayload` use it.
- [x] `ModelEvalReport.samples`: the text each model wrote per business.
- [x] `measurePolish(page, family)` with one test per check on a small page.
- [x] `checkInBrowser({ polish: { family } })`, off by default; `TasteReport.polish`, compared in `compareTaste`.
- [x] Taste cases for many services and for little text.
- [x] Docs, baseline, review, pull request.

**Review focus:** a site with no gallery or no footer name; a centered section on purpose; a baseline from before the counts; the evaluator's cap with ten businesses.
