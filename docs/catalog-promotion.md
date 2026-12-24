# Catalog promotion cycle and restricted code layer (later phase)

The catalog grows with real use, without losing diversity.

## Metrics (per variant and per composition)

Composition = the set of choices in one direction (the variant of each section, font pair, ornaments, base palette), identified by a hash. Record: times suggested, times chosen among the 3, approved on the finished site, change requests, reviewer findings by severity, admin decisions and review time.

## Admin actions (E11)

- Mark a composition "recommended": higher weight in the art director's draw.
- "Retire" a composition or variant: zero weight.
- "Request a new variant": creates a task for the factory (E6).

Rules: weights have a cap, and there is a minimum exploration quota (for example, at least 20% of suggestions drawn outside the recommended ones). The minimum distance between sites of the same family and city always applies. Weights never override contrast, photo requirements or review.

## Implementation (E11)

- Metrics: `apps/platform/src/lib/admin/metrics.ts`, from `site_directions` (each with its `composition_key`), `sites`, `review_reports`, `admin_decisions` and `site_events`. Change requests count the admin's and the client's. Review time goes from each finished build to the next approval by an admin.
- Weights: the table `catalog_weights`, read by the directions job; `packages/engine/src/weights.ts` applies them in the engine and in the check of the art director's proposals. Cap: 3 times the normal weight. Exploration: Contraste never uses a recommended composition, and the other two use one 60% of the time when it fits, so at least a third of the suggestions stay outside them.
- Requests to the factory: the table `variant_requests`, from the admin's catalog page.
- Pages: `/admin/revisao` (review queue; `/admin` is "Hoje" since E52), `/admin/sites/<id>` (one site and the decision), `/admin/catalogo`.

## Learned weights (E56 PR 7)

The clients' own behavior tunes the draw, inside the admin's decisions:

- **Signals**, per variant (hero and section variants) and per composition, from every direction shown in a closed round (`site_directions`) and its site (`sites`); a round is closed once the client asked for other directions or chose in it, so a round still being decided, or abandoned undecided, counts for nothing: `suggested` (shown), `chosen` (the site's `approved_direction`), `redone` (shown in a round before the site's last, so the client asked for other directions) and `approved` (chosen, and the client approved the finished site, `approved_at`).
- **Weight** (`learnedWeight` in `packages/engine/src/weights.ts`): 1 until a variant was shown 5 times; then `3 × (chosen + approved + 2) / (suggested + redone/2 + 6)`, kept between 0.5 and 2. A variant chosen one time in three stays near 1. The floor means nothing disappears by itself (retiring is the admin's), and the cap of 2 stays under the admin's "recommended" (3).
- **Precedence**: retired (admin) is 0, recommended (admin) is 3, otherwise the learned weight, otherwise 1. The exploration quota and the minimum distance between sites still apply. Composition weights are stored for the team panel but do not change the draw (compositions are drawn only through the admin's recommended list).
- **Where**: the table `catalog_learned_weights` (migration `20261220000000_catalog_learned_weights.sql`, RLS on, server only), recomputed every day at 06:27 UTC by the Trigger.dev schedule `catalog-learning` (`apps/jobs/src/catalog-learning.ts`); the directions job reads it with `catalog_weights`. Each run replaces the table: a ref no longer seen (its sites deleted, a variant renamed) leaves it.

## New variants

Only through the factory: four mandatory states, automated tests, the reviewer agent and the owner's approval. Each variant has a version and a fingerprint.

## Generated pieces (E56 PR 6b)

**Off since E62 (2026-12-24):** new directions draw no ornament, so the art director asks for no piece. The bank and its admin page stay for the pieces already drawn.

Ornaments are the one part of the catalog the AI may add to by itself, and only as data. The owner's approval is replaced by automatic gates, and the team keeps the last word through "Aposentar".

- **When.** The art director may ask for a motif per direction, from a closed list (`motifs` in `packages/schema/src/v1.2/svg-path.ts`): estrela, flor, onda, arco, grade, circulo, gota (the catalog's own ornaments cover these), espiral, folha, losango, raio, trama. The order is: the direction's ornament set already has the motif, so nothing is drawn; the bank has an active piece with that motif and personality, so it is reused at no cost; otherwise the `assets` task draws one. At most one new piece per round (`MAX_NEW_PIECES_PER_ROUND`). Two invalid drawings, a retired fingerprint, the bank unreachable or a limit reached: the direction keeps its set's ornaments. A piece never costs the client the directions.
- **What the model returns.** Structured parts, never SVG text: up to 12 paths in a 100 × 100 box, each `fill` or `stroke` (width 0.5 to 6, an optional short dash), absolute commands only (M L H V C S Q T A Z), numbers inside the box, every character a number, a command or a separator, 400 commands in all, 1,200 characters per path and 6,000 for all paths together (so a piece always fits the sanitizer's 8 KB). No client data goes into the prompt: only the motif and a personality (`assetsSystem`, prompt `assets-2026-12-10.1`, task and model `assets`, metered like every call).
- **Gates.** The path grammar (`pathIssues`, `pieceSchema`), then the SVG sanitizer (`sanitizeSvg` in `packages/catalog/src/svg.ts`): only `<svg>` and self-closing `<path>`, a fixed list of attributes with checked values, no `script`, `url(`, `href`, `foreignObject`, entity or comment, 8 KB at most. Every ornament the site writes, catalog or generated, goes through the sanitizer; one that fails is not drawn. The prompt forbids people, faces, hands, animals, food or products, buildings, places, letters and logos: a piece is abstract decoration. The engine checks the piece again (`composeDirections`), the reviewer's cascade drops it in its other and safety compositions, and the bank checks it again when it reads it.
- **Bank.** The table `generated_assets` (migration `20261219000000_generated_assets.sql`, RLS on, server only): fingerprint (16 hex of the sha256 of the parts), motif, personality, the piece, model, prompt version, the site that drew it, status `active` or `retired`. A piece enters only after the round that used it was accepted by the engine. The jobs read and write it with the secret key (`apps/jobs/src/piece-bank.ts`).
- **Retiring.** `/admin/catalogo`, section "Peças geradas": every piece with its drawing, motif, personality, model and date, and "Aposentar" or "Reativar" (`/api/admin/catalog/pieces`, logged as "Catálogo: peça gerada"). A retired piece is never handed out again, and if the model draws the same fingerprint again it is refused. Sites already made keep their piece: a site's identity is locked at approval.
- **Known limits.** The fingerprint is taken from the paths written in one spelling (`normalizePath`), so a respelled copy of a retired drawing is refused, but a slightly moved one is a new piece: retiring stops a drawing, not a motif. A cached art director answer looks the bank up again, so it can get a newer piece than the first time, or (if the first one was retired) draw a new one, still within the one per round. The engine checks a composition before any piece is looked up or drawn, so a refused answer never pays for a piece.
- **On the site.** The piece is copied into `identity.ornamentPiece` and drawn in place of the set's first ornament, inline and in the theme's color (`Ornament.astro`).

## Restricted code layer (later phase, OFF)

Future goal: the AI proposing a new section variant in HTML and CSS with no JavaScript. Unlocked only if the blind test (`blind-test.md`) shows a real gain over pure composition. Switch `AI_CODE_VARIANTS=false` by default.

Requirements, when implemented:

- Restricted dialect: no JavaScript, no external `url()`, no `@import`, selectors scoped to the components, no own `@keyframes` or `transition`, only `data-anim` attributes.
- Sanitizer and CSP (E7), four states, contrast, overflow, axe, reviewer agent and human review.
- Generated code is stored as versioned data, separate from the content, and frozen after approval. It is never regenerated automatically. A defect is fixed case by case or by promotion to the catalog.
- Good, reviewed variants are promoted to the catalog and become our own tested code.

This round: implement only the sanitizer and the dialect validator (E7), the switch turned off and an empty interface. DO NOT implement generation.
