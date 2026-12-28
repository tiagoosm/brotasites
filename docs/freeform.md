# Pages the AI writes (E64)

The engine where the model writes each page's HTML and CSS instead of choosing from the catalog. **Not in the product**: today only the prototype uses it. The engine in production is the one in `docs/ai-and-reviewer.md`.

## How a page is made

1. The model gets the contract (`CONTRACT` in `packages/freeform/src/contract.ts`) and the business's data, delimited. It answers with parts: sentence, tokens (colors and fonts), texts, css, header, main, footer.
2. `filterCss` and `fillHtml` read it with real parsers (postcss and parse5) and write a new page from what is on their lists. Everything else is dropped and reported.
3. Slots are filled from the site's JSON: `data-text`, `data-each`, `data-if`, `data-unless`, `data-photo`, `data-link`, `data-label`, `data-max`. The HTML holds no words. A text, price, item, photo or color the client edits in "Meu site" is a new fill of the same drawing, with no model call (`packages/freeform/test/render.test.ts` proves one of each).
4. The page is measured in Chromium at 360, 390, 768, 1280 and 1920 px, its texts go through the fact and style checks, and a finished home is also filled with difficult data (long names, 24 items, 1 item, no price, no photo, portrait photos).
5. What was found goes to the cheaper model, at most 3 times. Then the catalog's engine takes over (product step).

## What the page always has

From the first real page (a copy of a demonstration site, 2026-12-28), each with its test:

- **Every kind of page in one shape.** `page` and `more.<id>` hold the same names (text, groups, photos, values, numbers, areas), so a drawing fits what the client adds later. The hybrid rule of `docs/schema-1.3.md` applies: a short list is `more.<id>` on the home, not a page.
- **Items in groups**, by the client's categories, and in each item to order or ask about a `whatsapp:item` link with its name written. A page without them goes back.
- **Long texts in paragraphs.** There is no slot with a long text whole: `paragraphs` cuts it at its own sentences. With an about page, the home shows only the first one.
- **The floating WhatsApp button** is the code's, following the client's choice (`whatsappFloatingButton`).
- **Long words fit.** `fitTitles` measures each title in Chromium, at ten widths, with the words it has now, and writes a smaller size only where a word is wider than its column. No model call, so it runs again after every edit.

## Motion

The owner's rule of 2026-12-28 (E66): the more movement the better, it is what makes a site shine. The page still has no script, so all of it is CSS (`packages/freeform/src/motion.ts`), and the model directs it when it draws.

- **Names, in `data-motion`**, on any element of the main part, added up: entrances (`rise` to `expand`, 18 of them), text (`mask`, `words`, `letters`, `type`, `lit`, `underline`), with the scroll (`drift`, `parallax`, `sidle`, `turn`), on and on (`marquee`, `float`, `sway`, `breathe`, `spin`, `glow`) and answers to the pointer (`lift`, `lean`, `nudge`, `press`, `sheen`, `fill`, `line`, `zoom-photo`, `color-photo`, `spotlight`). A name that does not exist is dropped in silence: it is not worth a paid fix.
- **Its own.** The filter accepts `@keyframes`, transitions, `animation-timeline` with `view()` and `scroll()`, `animation-range` and `view-timeline`. Ours sit in a layer under the drawing's, so its own win.
- **What it leaves unnamed** gets an entrance from the code (`motionFor`), a different set in each section in turn. The header, the footer, links and buttons enter still. `none` keeps an element still.
- **The first screen runs on the clock, the rest on the scroll.** The first photo is never transparent, so it is painted at once. A browser without scroll-driven animations shows the content still.
- **Nothing stays half hidden.** An entrance ends on the element as it was drawn. `fitTitles` also goes to the end of every page, at three sizes, and turns off any movement, ours or the drawing's, that would still be hiding something there. For the same reason `overflow: hidden` becomes `clip`: a box that could scroll would take the movement for itself.
- **Less motion asked for, or print:** everything is there, still, and a ribbon shows its texts once. The checks and the comparison with the sample run in this mode, so movement never costs a fix.
- Letters are only for titles, which carry their whole name for a screen reader; the copy that makes a ribbon endless is out of reach of the keyboard.

A drawing made before this one gets the entrances the next time it is built. There was none in production on 2026-12-28.

## What the drawing does not show

The client may add a page, a list or a contact the drawing never saw. `missingBlocks` names what the page does not show, and `blocksFor` writes it with our own blocks (`packages/freeform/src/blocks.ts`), in the drawing's colors and fonts, with no model call. `innerPageOf` makes a whole inner page the same way. A menu link to a section that left the page leaves too, or goes to the home page when it is on an inner page.

## What the filter guarantees

Whatever the model answers: no script, form, frame, handler, inline style, address of its own, `url()`, import, font, layer, `!important` or fixed position; colors only through variables; no word outside the site's data, generated content included. The page's policy (`PAGE_CSP`) allows only its own files. The fixed base sits outside the drawing's layer, so it always wins.

The first screen of the home is compared with the chosen sample, pixel by pixel; more than 0.5% different counts as a problem.

## In the product

With `AI_MODE=live`, every new round of directions is made with this engine (`SITE_ENGINE=drawn`, the default). `SITE_ENGINE=catalog` in the jobs' environment goes back to the engine before it, without a release. The choice is made per round: a site already drawn stays drawn, and a site of the catalog stays there. Code: `apps/jobs/src/freeform/` (`flow.ts` the pipeline's side, `drawn.ts` the drawings, `site.ts` the files, `studio.ts` the models and the bill).

| Job | What is drawn | When it does not work |
|---|---|---|
| directions | three samples in one request (`DRAW`) | a sample left out gives its place to the catalog's direction; none holds, or the model is down after every attempt: the round is the catalog's |
| build | the rest of the home page (`DRAW`) | up to three fixes (`HELP`); a section that still fails gives its place to our blocks; the first screen itself fails: the catalog builds the site (`drawingDropped`) and the client is told before paying |
| build again (a client's change) | nothing: the same page with the new data, measured again | a fix is asked only for what the change broke; colors that leave the page hard to read are not used, and the client is told |
| publish (paid) | the inner pages, two at a time (`HELP`) | the job runs again; after the last attempt our own blocks make the page (`drawing.reserve`) and the team sees it |

- The catalog's build still runs once underneath: the head (title, canonical, Open Graph, structured data), the sitemap and the favicon come from it.
- Before the payment the preview has the band, contact buttons that do not open and inner pages that say when they come.
- What the client typed on the page (`ai.userEditedFields`) is never rewritten, emptied or counted as our mistake. A promise or topic that is not allowed in it goes back to the client, as in any other answer.
- The account's AI ceiling (`AI_MAX_COST_PER_ACCOUNT_USD`, `docs/product.md`) counts these calls. When it is reached, a site that was not paid waits and the client reads until when; a paid site never waits.
- An answer already paid for is kept in the AI cache: a job that runs again asks only for what is missing. Time and cost per stage go to `review_reports.report.stages`.

## The prototype

Task `freeform-prototype` in Trigger.dev, by hand only, one at a time, no retry. Three fictional businesses: a café and a flower shop with photos, a garage with none. Each one in three arms: no skills (`sem-skills`), skills through the API (`skills-api`), the same text in the instructions (`skills-texto`). For each: the three samples, the home of the chosen one and an inner page. It writes nothing to the database; the drawings are the task's answer.

Payload, all optional: `businesses` (`cafe`, `flores`, `oficina`), `arms`, `model` and `effort` for the samples and the home, `samplesOnly`, `current` (today's engine on the same businesses, for the pairs), `capUsd` (at most 20).

**An existing site.** `siteId` draws a copy of a site already built, with its answers, logo and photos, to put side by side with what today's engine made: the three samples, the home of the chosen direction (`choice`, by default the one chosen) and one inner page (`page`, by default the first), in the arm `skills-texto`. The site is only read. Use it only on a site of the owner's own account, or with the client's yes. The task's answer then holds the site's texts and images: never commit it.

**The cap.** Before each request its worst case is set aside, so requests at the same time cannot pass it together. When the next one could, the run stops and keeps what is done.

**Measured** once (2026-12-28, a site with 15 photos, `skills-texto`): US$ 1.16 in 8 minutes. Samples 0.52, home 0.28, its fixes 0.24, one inner page 0.12.

**Estimate** made before it, from the prices in `packages/ai/src/prices.ts` and assumed answer sizes, per business and arm:

| Part | Model | US$ |
| --- | --- | --- |
| Three samples | Opus 5.6 medium | 0.60 to 0.70 |
| Home page | Opus 5.6 medium | 0.35 to 0.45 |
| One inner page | Sonnet 5.6 medium | 0.10 to 0.15 |
| Fixes | Sonnet 5.6 medium | 0.20 to 0.50 |
| **Total** | | **1.25 to 1.80** |

Nine of these are US$ 11 to 16, and today's engine on the three businesses adds about US$ 2 to 3. The comparison with Opus 5.6 high and Sonnet 5.6 high is another run.

To see a finished run: save the task's answer and run `pnpm --filter @brotasites/jobs freeform-render <run.json> <folder>`. It renders every page and takes the pictures, with no model call.
