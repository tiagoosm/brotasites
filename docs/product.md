# Product, pricing and status

## Pricing

Every value lives in `apps/platform/src/config/pricing.ts`. Three plans (owner's decision of 2026-11-30, E50), shown in this order; Completo is highlighted ("Mais popular") and is the default:

| | Essencial | Completo | Premium |
| --- | --- | --- | --- |
| One-time payment (`price`, BRL) | 197 | 297 | 497 |
| `launchPrice` | `null` | `null` | `null` |
| `testPrice` (E58, reverted 2026-12-21) | `null` | `null` | `null` |
| Address | `seunegocio.<BASE_DOMAIN>` | `.com` registered by BrotaSites (E51) | `.com` registered by BrotaSites (E51) |
| `hostingMonths` | 12 | 12 | 12 |
| `adjustments` | 7 days | 30 days | 12 months (`perMonth: 2`, not enforced yet) |
| `support` | Central de ajuda | Central de ajuda e e-mail | Resposta prioritária |
| `renewalPerYear` (BRL) | 79 | 149 | 249 |
| `downloadIncluded` (.zip) | no | yes | yes |

Shared: `guaranteeDays` 7 (legal text PENDING REVIEW), `legalReviewed` `false` (a record only: since E59 no page shows that the review is pending; tracked in `docs/legal-compliance.md` and `docs/owner-steps.md`), `defaultPlan` `completo`. `domainRegistrationAutomated` is no longer a constant (E51 part 3): `apps/platform/src/lib/domains/automated.ts` computes it from the environment (live registrars, real hosting and a valid holder; or the simulated registrar outside the production deployment). Off, the plans with a domain offer connecting the client's own (E25); on, the cards, the checkout and the help say "Domínio próprio incluído (.com.br ou .com)" and the site's page offers names to register ("Seu domínio"), with "Já tenho um domínio" still there. `adjustmentsPerMonthEnforced` `false`: until the server counts changes per month, no page says "até 2 alterações por mês".

Choosing (E50): the plan cards on the home page link to `/criar?plano=<id>`; the plan is kept in the browser (`lib/chosen-plan.ts`, also when the proxy sends a signed-in person from /criar to Meus sites) and preselected when the client approves. On the payment page the client sees the plan, what it includes and the amount the server recorded, and can switch plan (a new pending payment). The dashboard, the help answers, the terms, the domain section and the admin read the plan of the site's paid payment; refunds and amounts shown for a paid site use `payments.amount_cents`, never today's price.

The plan is recorded on the publishing payment (`payments.plan`, with `amount_cents`). The server computes the amount from the plan (`planAmountCents`); a value sent by the browser is never charged, and `server_approve` refuses an unknown plan. Payments from before the plans count as Completo (the single price then).

Test price (E58; reverted to `null` on 2026-12-21 after the owner's real payment of 2026-12-17): while a plan has `testPrice`, `planPrice` and `planAmountCents` use it before `launchPrice` and `price`, so the server charges it and the payment screen shows it with "Preço de teste" and the normal price. `planPriceList()`, the home page, the terms, the help and the renewals keep `price`. The team panel and `pnpm check:launch` warn while it is set. It exists for the owner's real-payment test (`docs/owner-steps.md`, "Test price"); revert by setting `testPrice: null` in the three plans and the normal prices back in `pricing.test.ts`. The checkout refuses a pending publishing payment whose amount differs from the plan's price today (`checkoutErrors.priceChanged`), so a row recorded before a price change never charges the old amount.

Every value shown on a page, in the FAQ or at checkout comes from this file. Never write price comparisons with competitors.

## What is included

Creating, editing and seeing the directions and the finished site: free. Charged only to publish, in one of the three plans above (hosting, changes, support, domain and the copy to download depend on the plan). After 12 months, keeping it online is optional, at the plan's renewal price; a client who does not renew can download the copy before it goes offline, in the plans with a copy (30 days of grace, `config/limits.ts`, E54). The client's own domain: included and optional in Completo and Premium.

**The site belongs to the client after the guarantee days (E50, owner's decision of 2026-11-30).** Ownership and the copy to download start `guaranteeDays` (7) after the payment is confirmed (`payments.paid_at`), when withdrawing with a full refund is no longer possible; before that the site is online but the purchase can still be undone. The rule lives in `apps/platform/src/lib/ownership.ts`: the export route answers 409 with the day it opens ("A cópia fica disponível a partir de 12/12/2026, depois dos 7 dias de garantia."), the Essencial plan never has a copy (409 that says so, never that a payment is missing), and a withdrawal (desistência) never gives a copy. The site's page shows the copy's button off with that day during the guarantee ("O site passa a ser seu em …"), then on ("O site é seu."). A deletion asked for after the 7 days keeps the copy available until the site is deleted. The Terms say the same. In Completo and Premium the domain is either the managed `.com` BrotaSites registers in its own name (E51, E54; off until the owner turns it on) or one the client already has, which the client registers, pays and renews at their registrar; without one, the site stays at `seunegocio.<BASE_DOMAIN>`.

## Pages (E56)

Every plan builds the same site: a home page plus the pages the client's content earns (schema 1.3, `docs/schema-1.3.md`). The client turns pages on in step 3 of the form; the content decides, the same for every plan: at or above a page's threshold it is its own page with a navbar item, from its minimum up it is a part of the home page, below it it does not show. Nothing shows up empty. The site's page in Meus sites lists what would earn a page ("Adicione mais 3 fotos para ganhar a página Galeria"). Changes after approval (in the plan's change period) include turning pages on or off and editing their items.

## Quality of the look (E56)

Every site gets the visual critic's scores (hierarchy, rhythm, legibility, fit with the brief, use of images) with its review. They are for the team (`/admin/qualidade/ia` and the site's admin page); the client never sees a score, only the site. A low score does not hold a site: only measured problems do (E46), and they go through the review cascade before becoming an incident. The AI cost of a site has a target of US$ 0.70 to 0.90 and a ceiling of US$ 2, past which the engine works alone; neither changes the price.

## The look of a site (E57, E58)

What a client gets in every plan since E57 and E58 (`docs/art-direction.md`):

- **Their colors, three ways (E59).** "Do seu jeito" keeps the colors the client chose with the same hex. "Um passo além" keeps the hue and changes the tone, the neutrals and the neighbor color. "Outro caminho" inverts the page (light or dark) and keeps at least one of the colors exact, as the page or as its buttons and bands. Contrast holds in all three. Directions and sites made before E59 do not change.
- **Their logo, readable.** The header takes its color from the logo (a logo made on black gets a black header; a light logo gets a dark one), and a logo on a photo or a gradient sits on a plate of its own edge color. The logo is never redrawn or recolored; only an empty uniform margin around it is removed. When the logo has letters, "Do seu jeito" may use the closest font of the library for its headings (never said to be the logo's own font).
- **A first screen with little text** (name, one line, one action), a footer with the contact and the hours, and richer sections (the prices the client typed, numbered steps, "Desde <ano>" and the city in About, "Pedir este item" by WhatsApp for food and retail), all from the facts already in the form, with no new field to fill.

- **Since E58, the name first.** The first screen shows only the business name, big and exact, one line of the client's own services (or the category) and the button; no tags and no slogan written by the AI. A strong horizontal photo can fill the whole first screen (the immersive hero), with a shade measured on the photo so the text keeps AA contrast. Photos keep their rectangle (no tilted prints). The footer takes the logo's header colors when they keep AA, uses only the site's two fonts and lays out brand, contact, hours, pages and social links in one order.

Two blocking checks guard the brand on every site: "Cor da marca alterada" and "Logo com contraste ruim"; three more guard E58's look: "Topo com mais que nome, linha e botão", "Texto do topo sem contraste sobre a foto" and "Rodapé com fonte diferente do site". The team counts all five on "IA e gosto". Before and after: `docs/ai-evals/e57-comparison-2026-12-13.md` and `docs/ai-evals/e58-comparison-2026-12-17.md`.

## Limits (E24)

All values live in `apps/platform/src/config/limits.ts`; the database enforces them.

- **Directions:** 3 free rounds per site (the first and 2 redos). After that, 1 more round per hour. The count never resets. Choosing one of the 3 is never blocked. The site page says "Você usou 1 de 2 refazeres grátis" and, while waiting, "Próxima rodada disponível às 15h40".
- **Sites in progress:** 1 unpaid site in progress per account. A paid site frees the slot. The client can finish it, or discard it (with confirmation) from the dashboard card or the site's page, in any unpaid status in progress, drafts included and also while we work on it (the round in progress is lost). Accounts that already had more keep them. The team can grant an extra slot, with a reason.
- **Idle sites:** an unpaid site waiting on the client (draft, choosing a direction, approving, needs attention) with no action for 30 days is deleted. The dashboard warns 7 days and 1 day before, and each card says until when it is kept. Any change renews the deadline. Sites that wait on us (generating, building, in review) and paid sites are never deleted. The team can postpone a deletion.

## Team accounts (E67)

Owner's decision of 2026-12-30: the accounts in `public.admins` use their own sites without limits and without paying. Nothing changes for anyone else.

- **Who:** the site's owner, asked in the database (`private.is_team_account`; `server_is_team_account` for the routes and jobs). Never an e-mail in the code and never a value from the browser. A team member working on a client's site does not free the client. When the account leaves the team the normal limits are back; when the answer cannot be read, the normal limits apply.
- **Limits that do not hold the team:** one unpaid site in progress; 3 free rounds of directions and then one an hour; 20 requests per site and 40 per account a day (in the database and in `SpendingGuard`); the AI ceiling per account; 30 rebuilds per site a day; category requests per day; "Tentar de novo" 3 times a day; the deletion of an idle site and its warnings; the days for changes shown on the page; the 7 days before the copy opens.
- **Limits that stay for everyone:** blocked topics and categories, quality checks, the form's validation, the time limit and the attempts of a job, the general pause, CAPTCHA, email confirmation, sign-in limits, the hourly limits per account and address (`lib/server/rate-limit.ts`), everything about domains, and the 7 days before a scheduled deletion.
- **Publishing:** "Publicar (cortesia da equipe)", with no plan and no payment page. It writes a row in `site_courtesies`, never a payment, and one in the team's log. It needs a normal session: a password-reset one is refused, and so is one without the second factor when that is on.
- **What a courtesy is:** paid for everything technical (its pages are drawn, it is published, it has a copy, it does not expire), and nothing for money: no revenue, funnel ("pago" and "no ar"), Stripe reconciliation or AI balance; no refund, withdrawal, renewal or own domain. A team site with a real payment stays a paid site.
- **Costs:** what the AI spends for the team is recorded, and counts in the total and in the abnormal day alert. Courtesies show as "Cortesia da equipe" in the panel's Sites.
- **Open:** how a former member's courtesies are treated (the owner left it for later). Today they stay online with no end date, and unpaid sites idle for over 30 days are deleted at the next cleanup, without the usual warning.

## The plan's domain (E51, E59)

In Completo and Premium, BrotaSites registers a `.com` for the site; Essencial keeps `seunegocio.<BASE_DOMAIN>`. On the page of a published site, *Seu domínio*: the client types a name, sees whether it is free, with others that are, and orders it. It is registered after the 7 guarantee days; until then the page says the date and shows the BrotaSites address, where the site is already live. An order that goes live or fails makes an in-site notice. Connecting a domain the client already has (E25) was removed in E59; `.com.br` is not offered. While registration is off (`DOMAINS_REGISTRAR_MODE`), no plan promises a domain. Details in `docs/hosting.md`, "Managed domains".

## The site's page and direct edits (E59 PR 5)

`/meus-sites/<site>`, code in `apps/platform/src/components/dashboard/site/` and `site-dashboard.tsx`:

- **Top:** the chosen look's picture, the name, the status in plain words, the address with "Ver" and "Copiar" while it opens the site, and one main action per status (`lib/site-top.ts`, tested): continue the form, choose the look, "Aprovar e publicar", "Publicar as mudanças" (a new version of a paid site: no second payment), "Renovar", "Recolocar no ar" or "Tentar de novo". While we work there is none.
- **Areas:** "Editar", "Domínio", "Plano e renovação", "Histórico": tabs on wide screens, a list that opens in place on phones. Addresses with `#dominio`, `#renovacao`, `#baixar` or `#editar-<area>` open the right one. Discarding, taking offline, withdrawing and deleting are folded at the end; the fold is open when a deletion is scheduled, a withdrawal was asked for or the team took the site offline.
- **Editing without the 5 steps:** a card per thing to change (Textos, Fotos, Contato, Horários, Itens, Cores e logo, Páginas), each with its state now. A card opens a panel with only those fields, the same cards the form's steps use, over a copy of the answers: "Salvar" adds the area to the changes waiting, "Cancelar" drops the copy, and no photo file is deleted before one of the two. "N mudanças não publicadas" counts areas, and one button, "Atualizar meu site", builds the new version. "Publicar" waits for it: with changes pending, `/publicar` leads back here. The published site stays as it is until the client publishes the changes.
- Open in `awaiting_approval`, `live` and `needs_attention` (with a look chosen); other statuses say why not. Once a look is chosen, `/criar/<site>/<passo>` leads to this page. The identity stays locked.
- The last day of the changes included in the plan, counted from the payment, shows above the cards. The server does not refuse changes after it yet (owner's decision pending: `docs/owner-steps.md`).

## Before and after the payment (E64)

- **Before:** the three samples (the real first screen of the site, each with a sentence about its style) and, for the chosen one, the whole home page at the private address. The menu lists the other pages, and each says it is made on publishing.
- **After the payment is confirmed:** the other pages are drawn, in the same style and with the client's content, and the site goes up whole. If one cannot be drawn, our own blocks make it in the same style and the team is told ("Hoje").
- With little content the home page is the whole site, so everything is seen before.
- If the chosen look could not be kept, the publishing page says so and asks for a yes before the payment.
- **AI ceiling per account** (owner's choice of 2026-12-28): US$ 10 every 30 days (`AI_MAX_COST_PER_ACCOUNT_USD`, a moving window), counting every AI call of the account, deleted sites included. Each site paid in the last 30 days adds the same again, and a paid site is never held. At the ceiling a new round is refused before it is counted, with the reason and the day it opens, never a value in dollars; choosing a look still works, and that site goes on by itself when the ceiling opens. A job already running is never cut short. The same email in a new account does not start over (a coded email kept for 30 days).

## Site status

| Status | What the client sees | Who acts |
| --- | --- | --- |
| `draft` | Unfinished form | Client |
| `generating_directions` | "Criando as 3 direções" | System |
| `awaiting_direction_choice` | 3 cards to choose from | Client |
| `building` | "Montando seu site" | System |
| `awaiting_approval` | Finished site: change what they want, or approve and pay (a paid site: publish the new version) | Client |
| `publishing` | "Colocando no ar" | System |
| `live` | Link to the site | |
| `needs_attention` | A clear message about what is missing; after the review cascade's incident (E56), "Finalizando o seu site" with no action for the client | Client or admin |
| `suspended` | Notice and reason; cannot undo it | Admin (disciplinary: reports, terms) |
| `grace` (E54) | "Hospedagem vencida": renewal button, the end of the grace and the copy to download (plans with a copy) | Client (renewal) or system |
| `offline` (E42) | "Fora do ar (por você) · Recolocar no ar", or the team's reason when it chose to show it; with a scheduled deletion, "Exclusão em N dias · Cancelar exclusão" | Client (their own take-offline and deletion), admin, or the system (E54: after the grace without renewal) |

**Taking offline and deleting (E42).** Two different things:

- **Tirar do ar** (reversible): the site stops answering (KV `offline`, the Worker's "Site fora do ar", 410, also on the client's own domain); nothing is deleted. The client does it alone and undoes it alone; the team may do it with a reason (the client cannot undo the team's). From `live` or `grace` only; `grace` comes back as `grace`.
- **Excluir** (final): scheduled for `deletionWaitDays` (7) with the site offline meanwhile, cancellable until then (the client cancels only their own). Then the content, directions, reports, events, files, the R2 copy, the preview and the client's domain go; the charges (with who paid, as account deletion keeps them), the terms acceptances (they belong to the account) and the audit record (`site_takedowns`: site id, address, who, when, reason, note) stay. The address rests 30 days (`subdomain_holds`): nobody else may take it; its owner may. The team may also delete now (typing the address; never with a job or a charge on the way).
- `suspended` stays the team's disciplinary measure; `offline` is the neutral one. An unpaid site is still discarded on its page (E24), not deleted this way.
- **Renewal (E54):** a one-time yearly payment from the site's page, the plan's `renewalPerYear` (Essencial R$ 79, Completo R$ 149, Premium R$ 249), through the same hosted Stripe Checkout as the publishing (card or Pix), never a subscription nor a saved card. It opens `renewal.opensDaysBefore` (60) days before the end of the paid hosting and stays open through the grace; each renewal covers `renewal.months` (12) from the current end (`payments.covers_from/covers_until`), so renewing early loses no days, and only one can be paid ahead. Notices on the dashboard only, at 60, 30 and 7 days and in grace (no email). A daily routine moves `live → grace` at the end and `grace → offline` (taken by the system, `offline_by = 'system'`) after `renewal.graceDays` (30); nothing is deleted, and a renewal paid in grace (or a pending one confirmed later) brings the site back. The window closes when the grace ends (`lib/renewal.ts`, `too_late`): a site offline for want of renewal cannot be renewed by the client. A site taken offline by the client or the team, suspended, withdrawn or with a deletion scheduled is never moved. The managed domain is renewed at the registrar only while the hosting is paid past its expiry (`renewDaysBefore: 45`). Withdrawal from a renewal (E55): the 7 days apply (pending legal review). The site's page shows "Desistir da renovação" until 7 days after paying it (with a confirmation that states the amount and where the site stands once refunded: online until the previous end, or, for a renewal paid in grace, back in grace or offline; E55), also when the site is offline by the owner or the team or suspended. While a withdrawal waits for the refund, the withdrawn renewal no longer pays for a managed domain renewal at the registrar; it records a refund request of kind `renewal` and notifies the client and the team. The team refunds it with the same "Reembolsar na Stripe" button (or the webhook marks a refund made in Stripe's dashboard), which brings the end back; a domain already renewed is not undone. Email stays as a second way. Values: `config/limits.ts` (`renewal`), `config/pricing.ts`.
- **Withdrawal (E43, direito de arrependimento):** within `guaranteeDays` (7) of the payment, "Desistir da compra" on the site's page records a refund of the full amount (`refund_requests`), takes the site offline and schedules its deletion; the team refunds at the payment provider and records it. After that, deleting refunds nothing, and the client is told before confirming. Rules and sources: `docs/legal-compliance.md`.
- Reporting a site (E42 part 5): not built (owner's decision of 2026-11-14); the team removes sites that break the rules.
- No team approval for the client's own requests: the team is told (a notice to every admin) and sees the scheduled deletions on its panel (*Sites* > *No ar*, `/admin/sites/no-ar`, with the filters *No ar*, *Fora do ar* and *Exclusão agendada* and a counter; on a site's page, *Retirada do ar* with the history from `site_takedowns`). Deleting a paid site gives no slot or credit back (the slot rule counts unpaid sites in progress only).

Rules: no loading screen; the dashboard polls the status (or uses Supabase realtime). No fake progress bar. Time estimates only when measured. On failure: one automatic retry, then `needs_attention` with an alert to the admin. Worst case, payment confirmed and publishing failed: automatic retry, immediate alert and a documented refund path.

## Payments (out of scope this round)

Stripe (decision of 2026-12-04, replaces Asaas): hosted Checkout with card and Pix, in pt-BR. Publishing starts only after Stripe's signed webhook confirms the payment (the event is fetched again from Stripe's API and processed once); the browser never decides the amount, the plan or the outcome; no card data ever reaches the platform. Refunds go through Stripe from the admin ("Reembolsar na Stripe"; Pix only within 90 days of the payment), and a daily reconciliation compares the payments with Stripe. A stub provider remains for tests outside production. Going live is the owner's step (`docs/owner-steps.md`, "Payments with Stripe").
