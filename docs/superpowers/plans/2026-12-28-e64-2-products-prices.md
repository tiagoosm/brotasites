# E64 stage 3: products and prices

**Goal:** one "Produtos" page instead of "Preços", and structured prices in R$ on every item.
**Source:** section 6 of the owner's brief of 2026-12-28. The owner asked not to be asked again; the calls below are ours.

## Design

- **Price of an item** (`packages/schema/src/v1.2/price.ts`): `cost`, either `{ kind: "valor", cents, from?, unit? }` or `{ kind: "consulta" }`. The old free text `price` is never deleted nor guessed: it shows on the site until the client answers `cost`.
- **When it is asked:** the form writes `cost: null` on a new row and on any row the client changes. `null` means "asked, not answered" and blocks (`pricesMissing`), on the screen and in the routes that start a job. A row without the key is from before E64 and passes.
- **Where prices may not show** (`allowsPrices`): regulated health and law. The exceptions are the ones the page matrix already had (vets, pilates, personal trainers, integrative therapies, psychopedagogy). No field, nothing asked, no price in the built site.
- **"Preços" is gone from the form.** `readDraft` moves its items when a draft is read: to Produtos where the trade is offered that page, to Serviços elsewhere. The list that was on is the one that stays on; when only one of the two was on, the other is kept in `catalog.precos` and never shown, so nothing hidden goes live and nothing is lost.
- **Limits:** services from 9 to 60 (9 + 48 fit); products up to 96 (48 + 48 fit), 48 to add by hand.
- **Old address:** the Worker sends `/precos/` to `/produtos/`, then `/servicos/`, then the home page, only when the site no longer has the page.

## Alternatives

- Converting the free text to cents: rejected by the brief (no guessing).
- A database migration of the drafts: rejected, reading is enough and nothing is rewritten in production.
- A version flag on the draft instead of `cost: null`: one flag cannot say which rows were edited.
