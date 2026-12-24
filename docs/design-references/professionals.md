# Design references: professionals

Date: 2026-12-24. Family: `professionals` (step E61). Real business sites only, no design galleries. Only principles are recorded, in our own words: no text, image, exact color or measure from any site is here.

| Count | Sites |
|---|---|
| Addresses tried | 85 |
| Opened and judged | 74 |
| Passed | 14 (12 in Brazil, 2 abroad) |
| Discarded | 60 |
| Blocked: `robots.txt` refuses us | 3 |
| Did not load (no connection, server error or a disconnected domain) | 8 |

A site passed only when it did well on both conversion (clear offer, main action, first phone screen) and looks (type, color, space, photos). Passing is about the principle in the table. Some of these sites also show things our rules forbid (see "What not to take").

## References

Widths seen: 1440 and 360 for every site, first screen and full page (long pages were cut at about 5,000 to 6,000 px).

| Site | Place | Sub-niche | Why it passed | Principle | Serves | In the catalog already? |
|---|---|---|---|---|---|---|
| [ND Documentos](https://nivaldodespachante.com.br) | Tietê | Vehicle paperwork (despachante) | Trade, city, days and one action on the first phone screen; heavy type and a violet block, no photo | A solid panel beside the title lists the four most wanted services as links; the full list follows as ruled rows | hero, servicos; bold and modern looks; no photos | No. `HeroPoster.astro` and `HeroSplit.astro` show no list of services |
| [Gislane Lima](https://gislanelima.arq.br) | Belo Horizonte | Architecture and interiors | Thin type, much space, a clear way to the projects | Few projects, each at its own size, with name and type in a visible line below; three plain facts under the main photo | galeria, portfolio; elegant looks | Partly. `page-recipes.ts` draws the portfolio with visible titles, but in equal cards; `GaleriaGrid.astro` uses the description only as alt text |
| [Cactos Arquitetos](https://cactos.arq.br/arquitetos-em-joao-pessoa/) | João Pessoa | Architecture | Action in a bright color on the first phone screen; brown, green and lime instead of gray | The color comes from the place's land and plants; districts served are tiles with the kind of work done in each | palette, areas-atendidas; bold and warm looks | Partly. The areas page is a plain list (`page-recipes.ts`), with no second line per area |
| [Assiste Cuidadores](https://www.assistecuidadores.com) | Vitória and other cities | Caregivers | Flat pastel blocks with a dark outline; nothing looks like a clinic. On the phone the button is below the first screen | Shift lengths and place of care are the opening's largest facts; two buttons split families from people looking for work | hero, servicos; warm and bold looks | No. The compact hero has up to three tags (`packages/templates/src/v12/lib/hero-compact.ts`), none about the service |
| [AGIUS](https://agiuscontabilidade.com.br) | Fortaleza | Accounting | WhatsApp and services on the first phone screen; one near-black green | Right after the hero, a strip says who is served; then one main service is large and the rest small | after the hero, servicos; modern looks | No. No field for whom the business serves in `packages/schema/src/v1.2/form.ts`; `ServicosList.astro` gives every service the same weight |
| [Lysia Ayana Rosado](https://rosadonunesadvocacia.com.br) | Salvador | Law | Calm portrait, registration above the title. A cookie box covers part of the phone screen | Services start from what is happening to the client, in the client's voice, each with the legal service below; a last door is for who does not know | servicos; elegant looks | No. `ServicosList.astro` and the cards start from the service's name |
| [Miriane Souza](https://mirianesouzaadvocacia.com.br) | Salvador and Camaçari | Law | Portrait, registration and cities first. A cookie box covers part of the phone screen | A section for before the problem (prevention) and one for the ways to be served: video, in person, follow-up | servicos, como-funciona | No. Nothing in `form.ts` asks how the service is delivered |
| [Marina Sanches](https://marinasanches.com.br) | Rio de Janeiro | Law | Says who she serves in the title; action on the first phone screen; rose and wine | A relaxed portrait in an everyday place, and first-person text | hero, sobre; warm looks | Partly. `HeroSplit.astro` takes the photo; nothing asks for this kind of portrait |
| [Kellen Billot](https://www.kellenbillot.fr/?lang=pt-br) | Paris (page in Portuguese) | Sworn translation | Name and trade as the title, action on the phone, one photo of the tool of the trade | One card per moment in life (wedding, citizenship, driving license) with the documents each one takes | pacotes, precos | Partly. `tabela-precos` (`packages/schema/src/blocks.ts`) has name, price and description, no list inside an item |
| [Vanessa Viagens](https://vanessaviagenseturismo.com.br) | City not shown | Travel agency | Clear promise and action. On the phone the opening is only text | The opening picture is a page of the itinerary the client will receive; past trips are shown as text cards (place, stops, days) | hero, portfolio; no photos | No. Portfolio items need an image (`packages/schema/src/v1.3/pages.ts`) |
| [W2S Despachante](https://w2sdespachante.com.br/despachante-em-assis) (page for one city) | Assis | Vehicle paperwork (despachante) | Dense, but everything needed is there; fixed WhatsApp button on the phone | The professional's facts sit in one card (role, registration, channel); each service has its own WhatsApp button, named after it | hero, servicos | Partly. `orderLink` (`packages/templates/src/v12/lib/links.ts`) exists, only for food and retail (`rich.ts`) |
| [Natal Seguros](https://natalseguros.com.br/sinistros/) (claims page) | Belo Horizonte | Insurance broker | Charcoal and lime with wide heavy type; two actions on the phone | A page for the bad day: emergency numbers first, then what to do in each case | new page or section; modern looks | No. `FaqAccordion.astro` opens and closes, but has no numbered steps inside an answer |
| [Araucária Seguros](https://araucariaseguros.com.br/sinistro) (claims page) | São Paulo | Insurance broker | Very large phone number and WhatsApp; condensed heavy type | Steps in order, then the documents to have at hand, then what happens outside business hours, said honestly | new page or section; bold looks | Partly. `ComoFuncionaSteps.astro` has the steps; no document list, no out-of-hours line |
| [Brass Taxes](https://brasstaxes.com) | New York | Tax accountant for freelancers | Flat aqua and red, humor and one clear action | A serious trade told with humor: one photo of a person in costume, who also acts out the three steps | hero, como-funciona; bold looks | Partly. `ComoFuncionaCards.astro` has no picture per step |

## New principles for this family

Most useful first. The "photo" line says what happens when the photo is weak or missing.

1. **Three starting points that are not the same office.** Today every trade in this family starts from the same place. With no feeling chosen, the first two directions are both `elegante` and the third is `ousado` (`packages/engine/src/personality.ts`), and only three heroes are offered (`hero-split`, `hero-poster`, `hero-arch` in `packages/catalog/src/variants.ts`).
   - From: ND Documentos, Assiste, Cactos, Natal Seguros and Brass Taxes, none of which looks like another. Needs: category profiles (a lawyer, a photographer and a caregiver should not start alike), and `hero-bento`, `hero-fullbleed` and `hero-immersive` opened to the trades they fit. No new drawing.
   - Photo: full-photo heroes only with a good one; otherwise the poster or principle 2.
2. **Index opening.** Title on one side, a solid color panel on the other with four to six services as links. The panel takes the place of the photo.
   - From: ND Documentos. Needs: a hero variant that reads the services already filled in. Close to food's principle 1 ("task hub"), but it lists services in one panel.
   - Photo: not used. This is the answer for offices with no picture worth showing.
3. **Show what the client receives.** The main picture is a page of the real work: a day of an itinerary, a page of a report, a floor plan, a checklist.
   - From: Vanessa Viagens. Needs: a hero that draws a small sheet from text the client gives, always labeled as an example. The AI does not write the sample: no made-up client, value or date.
   - Photo: not used; without the client's sample, the variant is not offered.
4. **Documents by occasion.** One card per moment (buying a car, getting married, opening a company) with the papers to have at hand.
   - From: Kellen Billot, Araucária. Needs: an optional document list per service, and a WhatsApp message with the service's name. Extends health's 1 ("what to bring") and automotive's 6 ("what to send for a quote"). New: the list belongs to each service.
   - Photo: not used.
5. **Portfolio for few projects.** Three to five works at different sizes, with space around them and a visible line below: name, kind, place.
   - From: Gislane Lima, and Vanessa Viagens for the text version. Needs: a portfolio layout for up to five items, and visible captions in the gallery.
   - Photo: with weak photos, smaller and even; with none, text cards (place, kind of work, size of the job), which needs the image to become optional.
6. **What to do now.** A block for the bad day: first steps in order, whom to call, and what happens outside business hours.
   - From: Natal Seguros, Araucária. Fits insurance, some lawyers and caregivers. Needs: a steps section with a larger phone number, and text the client confirms. Emergency numbers come from code, never from the AI. Goes beyond automotive's 2 ("urgent opening"): it explains before it sells.
   - Photo: not used.
7. **Situation first, service second.** Each card is a sentence the client would say; the service's name comes below, and the last card is for who does not know.
   - From: Lysia Ayana Rosado, W2S. Repeats automotive's 3 and 4 and health's 5. New here: it replaces the list of services for law and paperwork. For lawyers, the card describes the situation and never the outcome.
   - Photo: not used.
8. **Who it is for, in one line.** A strip or half a sentence with the people served: small companies, freelancers, women, families.
   - From: AGIUS, Marina Sanches, Brass Taxes. Needs: one optional form question (up to five groups).
   - Photo: not used.
9. **Colors that do not say "office".** Violet with red, brown with lime, pastels with a dark outline, rose with wine, charcoal with lime, aqua with red.
   - From: ND Documentos, Cactos, Assiste, Marina Sanches, Natal Seguros, Brass Taxes. Needs: more than one color mood per trade, when the client has no colors of their own. Same idea as beauty's 7 and health's 4, with other colors.
   - Photo: flat color carries the page.
10. **An everyday portrait.** The person in a café, at the drawing table or in a finished room, not in a suit before a shelf of books.
    - From: Marina Sanches, Brass Taxes. Needs: a photo tip in the form for this family.
    - Photo: with none, the name as the title (health's 3); never a generated person.
11. **How the service is given and charged, in words.** Video, in person or both; by project, by page, by month or by shift. No figures needed.
    - From: Miriane Souza, Assiste, Gislane Lima. Only Assiste and Gislane Lima touch on charging, so this half is weak evidence. Needs: two optional form questions. Lengths repeat beauty's 3, and in person or online repeats health's 7. For lawyers, leave charging out until the legal check.
    - Photo: not used.
12. **A calendar people come back to.** A small table of due dates the client's customers need.
    - From: ND Documentos. Needs: dates from the client, the year, the official source and an end date, so an old table never stays up. Low priority: it needs care every year.
    - Photo: not used.

### Three directions that would differ in kind

An example from the principles above, not a decision:

- **The person:** everyday portrait or name as the title, plain facts, serif, light ground (8, 10, 11).
- **The desk:** no photo, index panel, heavy sans type, one deep color (2, 4, 7).
- **The work:** a sample page or one large project, much space, a color from the place (3, 5, 9).

### Repeats, for the count of how often they appear

Fixed bar on the phone (food 6): W2S, Araucária. Action per service (automotive 7): W2S. One large service (automotive 10): AGIUS. A tone per block (food 8): Assiste. Registration as plain text (health 3): Lysia Ayana Rosado, Miriane Souza, W2S, Gislane Lima.

## What not to take

- Press and client logos, awards, seals, reviews, years or project counts used as achievements, and promises of fast replies appear in several sites here, passed ones included. None is a principle to take.
- Some people and places in Assiste, and maybe Cactos, look generated. Our rule stays: no generated photo of the business or its people. The arch frame in Assiste and Lysia Ayana Rosado is also out (E58).
- A made-up client on a sample sheet, a mock status panel, price estimators and message builders are out.
- Law, consulting, coaching and caregivers are sensitive: no promised result, no urgency, no comparison with others. A lawyer's page informs; it does not press.
- The exact advertising limits of each council (OAB included) were not checked in the official rules here: **to verify**. The code already hides prices and packages for lawyers (`packages/schema/src/v1.2/page-matrix.ts`).

## Discarded

This repository is public, so the businesses are counted by reason and not named. Each site is counted once, by its main reason, mostly from the first screens.

- No clear offer or action on the first phone screen: 19
- Covered by a cookie box, popup or chat, with too little left to judge: 14
- Cut, blank, shrunk or overlapped on the phone: 9
- Opens on a property search, not on the professional: 3
- Layout, type or stock photos below the bar, or decent with nothing the chosen ones do not show: 15

## Limits

- **Sub-niches that passed (8):** vehicle paperwork, architecture and interiors, caregivers, accounting, law, translation, travel, insurance.
- **Sub-niches with no site that passed:** photographers and videomakers, real estate agents, engineers, personal organizers, consultants and coaches. Photographers mostly open on a photo with no offer or action; real estate agents open on a search tool. The principles still need a check in these trades.
- **Sample:** found by search, because the first results were directories and marketplaces. The sample leans to those who already have a good site. 85 addresses were tried, a little above the planned 80.
- **Overlays:** nothing was clicked, so the two law sites with a cookie box were judged by what was visible around it.
- **Claims not checked:** registrations, dates, documents and steps shown by the sites were not verified. They are not text to reuse.
- **Still images only:** menus, motion and links were not judged.
- **"Passed" is a judgment, not a result:** we have no conversion data for any of these sites.
