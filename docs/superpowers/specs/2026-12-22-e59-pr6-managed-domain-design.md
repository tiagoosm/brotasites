# E59 PR 6: the plan's domain, registered by BrotaSites (design and plan)

**Goal:** on Completo and Premium the client types a name, sees whether it is free, chooses it and BrotaSites registers it. Connecting a domain of their own (E25) is gone. The PR is merged only after the owner turns the registrar on.

**Approaches.** (1) Remove E25 whole, migration included: clean, but a connected domain in use would die. (2) **Chosen:** remove every way to connect one, keep only what serves and watches a connected domain (Worker, KV, the daily routine, the database functions). (3) Hide the screens: leaves dead routes. No migration.

**Calls made**
- A connected domain that is **active** keeps working; the page shows it in one read-only line. One that never worked (or stopped) does not block the plan's domain: choosing a name removes its record first.
- With the registrar off, plans, FAQ and Terms promise only `nome.<BASE_DOMAIN>`: never something that cannot be delivered.
- The name typed is answered first ("está livre", "já tem dono"), then other free names. "brotasites" and imitations of banks, government and brands are refused, in the search and in the order.
- The 7-day wait says the date, that the site is already live (with its address), and that the name is not held until then.
- An order that fails or goes live makes an in-site notice (kinds `domain_failed`, `domain_active`, already in the database).

**Tasks (test first)**
1. `lib/domains/suggestions.ts`: `nameProblem(label)`, `typedLabel(typed)`; `lib/server/domain-order-client.ts`: `suggestionsFor` returns `{ typed, suggestions }`, reads the city from `business.city`, and fails (503) when no registrar answers. `createDomainOrder` refuses `protected_name`.
2. Removal: routes `api/sites/[id]/domain/*`, `custom-domain.tsx`, `requestDomain`, `setPrimary`, `provider.create`, `validate.ts`, `public-suffixes.ts`, the wish on Publicar, texts and tests; `ownDomainConnection` becomes `domainIncluded`.
3. Page: `managed-domain.tsx` (search first, wait, paused, connected line); notices.
4. End to end, no network: `simulated` through the guarantee to active; `sandbox` and `live` shapes with the real Cloudflare classes over fixtures.
5. Docs and owner steps.

**Review focus:** registrar down (says so, never "no names"); a typed address with `www.`, accents or another ending; an order existing while the registrar is off (progress still shows); a site off the air during the wait (never says it is live); the name taken by someone else during the 7 days.
