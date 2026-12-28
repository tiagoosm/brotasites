# The engine where the AI draws the page, in the product: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, inline (owner's rule: go on without asking).

**Goal:** new sites are drawn by the AI (samples, home, inner pages), and the client keeps editing everything.

**Architecture:** the drawing is data inside the site's own JSON (`config.drawing`; a sample in `site_directions.features.drawing`), so there is no migration. The current engine still builds each site underneath: its head (title, canonical, Open Graph, structured data), sitemap and favicon stay, and the drawn body and stylesheet take the place of its own. What a drawing does not show, now or after an edit, is added by blocks of ours in the same colors and fonts, with no model call.

**Tech stack:** TypeScript, parse5, postcss, Astro (underneath), Playwright, Trigger.dev.

**Spec:** the owner's E64 prompt, sections 3, 4, 8 and 9 (summarized below), and `docs/freeform.md`.

## Global constraints

- Tests never call a real model, Cloudflare, Stripe or email.
- No migration in production without the owner's explicit OK; this plan needs none.
- Live sites and approved directions without a drawing keep the current engine.
- `SITE_ENGINE=catalog` in the jobs' environment goes back to the current engine for new rounds, with no code release. Sites already drawn keep being built and edited.
- Samples and home: `claude-opus-5-6`, medium. Inner pages, fixes, text refresh: `claude-sonnet-5-6`, medium. Each from its own variable (`AI_MODEL_DRAW`, `AI_MODEL_HELP`, `AI_EFFORT_DRAW`, `AI_EFFORT_HELP`).
- At most 3 fix rounds per page. Then our own blocks replace only the section that fails.
- Daily budget `AI_DAILY_BUDGET_USD` (US$ 20): used up, an unpaid site waits for the next day and says so; a paid one does not wait. No ceiling per site.
- `legalReviewed` stays `false`; `TERMS_VERSION` changes with the terms.

## Review focus

- The client adds a page or a kind of item the drawing never saw: it appears, in the same style.
- The client renames the business: no text keeps the old name.
- The client removes every item of a list the menu links to: no dead link.
- The model is down while a paid site waits: it is published with our pages, not left waiting.
- A color the client picks makes a text unreadable: the page stays readable and the client is told.

## PR 1: the drawing as data (schema, freeform)

- [ ] `packages/schema/src/v1.3/drawing.ts`: `drawingSchema` (version, sentence, tokens, texts, fields, css, header, main, footer, pages), optional `drawing` in `siteConfig13Schema`; `textFields` and `withClientEdits` read `drawing.texts.<key>`. Test: a text of the drawing is edited, marked in `userEditedFields`, and the texts the drawing does not show are not offered.
- [ ] `packages/freeform/src/fields.ts`: `textFieldsOf(page): DrawingField[]` names each text in pt-BR by where it is. Test: title, sentence, button; group by section.
- [ ] `fillHtml`: a link to a section that is not on the page leaves (home) or goes to the home page (inner page); `disabled` links for the preview. `linksOf(config, base)`; `renderPage` takes `base`, `preview` and `head`.
- [ ] `packages/freeform/src/blocks.ts`: `blocksFor(missing: string[], id?): string`, `innerPageOf(home, notice?): DrawnPage`, `BLOCKS_CSS`. Test: the example site's content through blocks alone leaves nothing missing.

## PR 2: the jobs (samples, home, preview, inner pages, edits)

- [ ] `apps/jobs/src/freeform/studio.ts`: `DrawingStudio` with `samples`, `home`, `inner`, `fix`, `refreshTexts`; every request goes through the guard (`AiDirector.recordCall`) and the cost log.
- [ ] `apps/jobs/src/freeform/site.ts`: `buildDrawnSite(deps, workspace, config, { outDir, base, preview })`, over `buildStaticSite`.
- [ ] `pipeline.ts`: directions, build and publish take the drawn path when the round, or the site, has a drawing. End-to-end tests: samples to live; one test per kind of edit (texts, photos, contact, hours, items, colors, pages), before and after publishing; the review focus above; the budget wait.

## PR 3: the platform

- [ ] The sentence on each direction's card; "Meu site" edits the drawing's texts; the notice before paying of what is ready and what is made after; acceptance when the reserve is not the sample; times and costs per stage in the admin.
- [ ] Home, help, publishing, terms, privacy, `docs/product.md`, `docs/legal-compliance.md`.

## PR 4: no ceiling per site

- [ ] `AI_MAX_COST_PER_SITE_USD` and `maxCostPerSiteUsd` out of code, docs, `.env.example`, launch checks and the cost panel.

## PR 5: on

- [ ] `SITE_ENGINE` defaults to the drawn engine with the live AI; `CLAUDE.md` and docs follow.
