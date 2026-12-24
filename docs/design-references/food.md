# Design references: food

Date: 2026-12-24. Family: `food` (step E61). Real business sites only, no design galleries. Only principles are recorded, in our own words: no text, image, exact color or measure from any site is here.

| Count | Sites |
|---|---|
| Addresses tried | 293 |
| Opened and judged (a food business's own site) | 121 |
| Passed | 16 (12 in Brazil, 4 abroad) |
| Discarded | 105 |
| Blocked: `robots.txt` refuses us (5), access denied or security check (4) | 9 |
| Not a usable business site (parked, taken over, unrelated or broken page) | 21 |
| Did not load (cause not established; many addresses were guesses) | 142 |

A site passed only when it did well on both conversion (clear offer, main action, first phone screen) and looks (type, color, space, photos).

## References

Widths seen: 1440 and 360 for every site, first screen and full page.

| Site | Place | Sub-niche | Why it passed | Principle | Serves | In the catalog already? |
|---|---|---|---|---|---|---|
| [Parraxaxá](https://www.parraxaxa.com.br) | Recife | Northeastern restaurant | Every task is one tap away, with firm regional color and no food photo | The opening is a set of colored task cards, with ordering first | hero; vibrant or handmade looks | No. `HeroBento.astro` has title, photo, services and a fact, not tasks |
| [Raful](https://raful.com.br) | São Paulo | Arabic food | One dish and two plain actions (delivery, events); on the phone the floating button covers part of the second | Separate "order now" from "order for an event"; one brand color per branch card | hero, contato | Partly. `HeroText.astro` takes a secondary link; no color per card |
| [deBetti](https://debetti.com.br) | São Paulo | Butcher | Clear shelves, and prices that say how many people they feed | Items share one ground; kits by number of people; fixed two-action bar on the phone | servicos, catalog page | Partly. `ItemFrame.astro` fixes the ratio, not the ground; no bar |
| [Vinil Burger](https://www.vinilburger.com.br) | São Paulo | Burgers | Strong single color and a menu that is easy to scan | Large favorites first, then compact rows; kits list their contents and warn about the wait | servicos, catalog page; bold looks | Partly. `ServicosMenu.astro` has compact rows, every item at the same size |
| [Confeitaria Dama](https://confeitariadama.com.br) | São Paulo | Confectionery | Offer and action on the first phone screen; good product photos. The type is plain | Order rules (cut-off, notice, how it travels) in one framed block | como-funciona | Partly. `ComoFuncionaSteps.astro` shows steps, not rules |
| [Albertina](https://albertinapaes.com.br) | Belo Horizonte | Sourdough bakery | Order button first, calm page, bread seen from above | How to order (choose the day, pick up or receive) comes right after the hero | como-funciona, section order | Partly. The section exists (`variants.ts`); no field for day or cut-off |
| [Bolinha](https://bolinha.com.br) | São Paulo | Feijoada | Order, hours, address and WhatsApp in one plain column | The packed order as the main photo; a dated notice for holiday hours | hero, contato | No notice in `packages/schema/src`; the photo is up to the client |
| [Bar Astor](https://barastor.com.br) | São Paulo | Bar | Dark, focused drink photo; actions always at hand | One larger item among smaller ones; fixed phone bar | hero, servicos; elegant looks | Partly. `HeroImmersive.astro` covers the photo, not the rest |
| [Academia da Cachaça](https://academiadacachaca.com.br) | Rio de Janeiro | Bar and restaurant | Strong color blocks. A cookie banner covers part of the phone screen | One "at home" panel with delivery hours, channels and area | contato, delivery | Partly. The contact variants have hours and an area, for the business as a whole |
| [Ocyá](https://ocya.com.br) | Rio de Janeiro | Seafood | One plate, much empty space, action above it on the phone. Cookie banner present | A single object on an empty ground; dishes in an uneven row | hero, galeria; elegant looks | Partly. `HeroSplit.astro` is close; the uneven row is not there |
| [Brownie do Luiz](https://browniedoluiz.com.br) | Rio de Janeiro | Sweets | Products pop, lines are easy to tell apart. A larger brand; a popup was present | Product breaking out of its card; tones of one color per product line | servicos | No. Item photos are 4:3 rectangles (`ItemFrame.astro`) |
| [Cantinho do Eisbein](https://cantinhodoeisbein.com.br) | Curitiba | German food | Simple first screen with one action; ordinary photos made calm | One dark ground and one repeated crop turn uneven photos into a set | galeria | Partly. `GaleriaGrid.astro` repeats the crop. Its arch crop is out for us (E58, `treatments.ts`) |
| [Gelupo](https://gelupo.com) | London | Gelato | Bold flat color with the full flavor list on the home page | Flavors as text, grouped, each one a link to order | servicos | Partly. Order links exist (`ServiceOrder.astro`); no groups on the home page |
| [Konditor](https://konditor.co.uk) | London | Cakes | Two clear actions beside a full photo; well paced. A small group of shops | The current season takes the opening, then the usual menu follows | hero | No season or date in `packages/schema/src` |
| [Quality Wines](https://qualitywinesfarringdon.com) | London | Wine bar | Everything needed for a visit in one screen | Photo, address, hours and one action are the whole page | hero | No. The heroes show a short hours tag at most (`HeroText.astro`) |
| [Rintaro](https://izakayarintaro.com) | San Francisco | Japanese | Doors to each task, then a very readable menu | Color blocks as doors; the whole menu as text, by cooking type, in columns | hero, catalog page | Partly. `page-recipes.ts` groups by category in one flow, not in columns |

## New principles for this family

Most useful first. The "photo" line says what happens when the photo is weak or missing.

1. **Task hub opening.** The page opens with a few solid color cards, one per task (order, menu, hours, directions). It gives one of the three directions a first screen of a different kind, not just another photo and title.
   - From: Parraxaxá, Rintaro. Needs: a hero variant that uses only links and facts the client gave.
   - Photo: none needed. This is its best case.
2. **Menu with favorites and groups.** Two or three large items, then the rest in compact rows under group names.
   - From: Vinil Burger, Bar Astor, Rintaro, Gelupo. Needs: a `servicos` variant and a category on home items (today only catalog pages have it). The client picks the favorites; never call an item a best seller without the client saying so.
   - Photo: favorites grow by type size and color instead; the rest stays as text.
3. **Order rules beside the action.** Notice needed, cut-off time, pickup or delivery and area served, in one short block near the button.
   - From: Confeitaria Dama, Albertina, Academia da Cachaça, Vinil Burger. Needs: new optional form fields and a recipe; an empty field shows nothing. Today a business with a fixed address cannot give a delivery area: `packages/schema/src/v1.2/form.ts` stores an empty `serviceArea` for it.
   - Photo: not used.
4. **One ground for all items.** Every item sits on the same flat color, so a list looks like one set.
   - From: deBetti, Cantinho do Eisbein. Needs: an item treatment with an even border in a palette tone around the 4:3 photo, colors untouched.
   - Photo: this helps ordinary photos most. Items without one keep the icon or initial on the same ground.
5. **Visit card opening.** For a counter or bar, the first screen is the address, the hours and one action, with one photo.
   - From: Quality Wines, Bolinha. Needs: a hero variant with the full hours. It differs from the task hub: it shows the facts, not doors to them.
   - Photo: replaced by a solid brand color and large hours.
6. **Fixed two-action bar on the phone.** Order and one more action (menu or directions) stay at the bottom of the screen.
   - From: deBetti, Bar Astor; Quality Wines does it with one. Needs: a replacement for the round button (`WhatsAppFloat.astro`), never both, since Raful shows how a floating button can cover an action.
   - Photo: not used.
7. **Kits by occasion.** Combos show how many people they serve and what is inside, apart from single items; event orders get their own action.
   - From: deBetti, Vinil Burger, Raful, Brownie do Luiz. Needs: a recipe and a "serves" field, filled only by the client.
   - Photo: the list of contents carries the card.
8. **Color as an index.** Each group or branch has its own tone, so the visitor knows where they are.
   - From: Raful, Brownie do Luiz, Parraxaxá. Needs: a rule that takes several AA-safe tones from one palette. The client's exact colors stay under the E59 rules.
   - Photo: works without any.
9. **Dated notice.** One line at the top for holiday hours or a seasonal order period.
   - From: Bolinha, deBetti, Konditor. Needs: an optional text with an end date. The site is static, so the end date needs a rule to hide it.
   - Photo: not used.
10. **Product out of its card.** The item crosses the top edge of a colored card.
    - From: Brownie do Luiz. Needs: a cut-out photo with a transparent ground, which few clients have, and a change to the E58 rule of rectangular photos. Lowest priority.
    - Photo: falls back to the normal card.

Food rule for all of them: "sem glúten", "vegano", "natural" and similar claims, and any seal, appear only when the client states them. Several sites here show ratings, awards or press quotes; none of that is a principle to take.

## Discarded

This repository is public, so the businesses are counted by reason and not named.

- No clear action, or none on the first phone screen: 23
- Page cut, shrunk or overlapping on the phone: 16
- First screen blank when seen: 5
- Covered by a popup, cookie box or age check: 17
- Closed, paused, unfinished or unavailable: 8
- Chain, franchise or mainly an online store: 18
- Layout, type or contrast below the bar: 16
- Ready-made ordering page, not a site of its own: 1
- Could not confirm it is the shop's own site: 1

## Limits

- **How sites were found:** search returned mostly delivery apps and press, so most addresses were guessed from business names. The sample leans to known names, and six of the 16 are in São Paulo. No reference from the North or Center-West passed.
- **Missing sub-niches:** no home-made lunchbox, açaí, snack or pizza site passed. The one lunchbox site judged was below the bar on looks.
- **WhatsApp:** many small Brazilian food businesses seem to order through apps or stores. On the sites that passed we saw no WhatsApp order link on each item (links were not opened), so these references do not test our main flow.
- **One visit, one day:** pages were seen on or near Christmas Eve, so seasonal banners and holiday notices are more common than usual.
- **Still images only:** nothing was clicked, so menus, order flows and motion were not judged. Some images load late and showed blank in the full-page view (Confeitaria Dama, Raful).
- **Most discarded sites** were judged on the first screen alone, as the brief asks.
- **"Passed" is a judgment, not a result:** we have no conversion data for any of these sites.
