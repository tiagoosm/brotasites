# Design references: retail

Date: 2026-12-24. Family: `retail` (step E61). Real business sites only, no design galleries. Only principles are recorded, in our own words: no text, image, exact color or measure from any site is here.

| Count | Sites |
|---|---|
| Addresses tried | 86 |
| Opened and judged | 79 |
| Passed | 14 (13 in Brazil, 1 abroad) |
| Discarded | 65 |
| Blocked: `robots.txt` refuses us (2), access denied (1) | 3 |
| Did not load | 4 |

A site passed only when it did well on both conversion (clear offer, main action, first phone screen) and looks (type, color, space, photos). We stopped at 14 because the last searches brought no new principle. The brief is the neighborhood shop: carts, checkouts, search boxes, ratings and brand logos seen on these sites were ignored, since our sites have none.

## References

Widths seen: 1440 and 360 for every site, first screen and full page (very long pages were cut).

| Site | Place | Sub-niche | Why it passed | Principle | Serves | In the catalog already? |
|---|---|---|---|---|---|---|
| [Papelaria Boa Vista](https://www.papelariaboavista.com.br/) | Uberaba | Stationery | Lively and orderly; open or closed, directions and one action on the first phone screen | The opening is dressed for the season while the shop front stays; the shelves are shown and named by aisle | hero, galeria; warm looks | Partly. `HeroCollage.astro` has prints but not for retail (`variants.ts`); no season field |
| [Papelaria Vergueiro](https://papelariavergueiro.com.br/) | São Bernardo do Campo | Stationery | Bold and memorable with no photo; clear action at once | The opening is built from the trade's own material, paper notes in type and flat color; departments are solid color doors | hero, servicos; bold looks | Partly. `HeroPoster.astro` is type on one color; `HeroCollage.astro` falls back to abstract ornaments |
| [Correia Papelaria](https://correiapapelaria.com.br/) | Indaiatuba | Stationery | One precise promise, then steps. On the phone the floating button covers the main one | The opening is a task: send the list and the shop puts it together; the list is the picture | hero, como-funciona | No. `ComoFuncionaSteps.astro` can hold the steps, never the opening |
| [Bazar Alfinete](https://bazaralfinete.com.br/) | Barueri | Haberdashery | Retro serif and one red on a light ground; real interior and front. A cookie box covers the phone action | A few new arrivals beside the title, groups named by material, the weekly classes as a small timetable | hero, servicos; warm looks | Partly. `HeroBento.astro` lists up to three names, with no item photo or price |
| [Charlie & Lolla](https://www.charlielollabrecho.com.br/) | São Paulo | Children's second-hand | Two actions of equal weight, always at hand on the phone. A side tab covers a little text | Two doors, buy and sell, one color each, kept through the page; each shop has its own card and actions | hero, cta, contato | No. One main button (`HeroText.astro`) and one tone sequence (`rhythm.ts`) |
| [Amor in Box](https://www.amorinboxjp.com/) | João Pessoa | Gift baskets | Soft color, prints of baskets around the title, order rule stated early. A cookie box covers part of the phone screen | Starts from who the gift is for; the next date is an object of its own, a letter | hero, promocoes; warm looks | No. No choice by person and no date field in `packages/schema/src` |
| [Stravaganzza](https://stravaganzza.com.br/) | São Carlos | Women's clothes | Navy and cream, the owner at the clothes rail. The phone header is a little crowded | The owner in her shop is the hero, with address and hours under it; clothes shown as four families, not as items | hero, sobre, servicos; elegant looks | Partly. `HeroSplit.astro` takes the photo; no visit row under a hero |
| [Carolina Faggion](https://www.carolinafaggion.com.br/) | São Paulo | Women's clothes | Dark interior, large light type, one block of blue. A chat widget touches the phone action and a newsletter box opens lower down | The place is the product: the interior is the hero, and the visitor chooses what to do next | hero, cta-final; elegant looks | Partly. `HeroImmersive.astro` takes the photo when it is good; no set of next steps |
| [Bliss](https://blissmodas.com.br/) | Barra Mansa | Women's clothes, many brands | Two plain actions, be attended or visit; deep green on cream, interior photo | Assisted choice: say the occasion and size, get a selection by WhatsApp | hero, como-funciona, cta; elegant looks | No. `orderLink` in `links.ts` carries only the name of one item |
| [Empório Vin](https://emporiovin.com.br/) | Rio de Janeiro | Wine shop | Large serif over the shop's table, address on top. A cookie box covers the phone action | Help choosing comes before the list; one bottle gets its own story and a request to set it aside | hero, servicos; elegant looks | No. `ServicosCards.astro` and `ServicosList.astro` give every item the same weight |
| [Duarte Materiais](https://www.duartemateriais.com.br/) | Florianópolis | Building supplies | The shop front and one plain request, readable at once. Its list goes through a form, which we do not use | Send the materials list; departments as text groups with sample goods, each with its own quote request | hero, servicos; robust looks | Partly. `ServiceOrder.astro` puts an order link on an item, not on a group |
| [Depósito Margutti](https://margutti.com.br/) | Maringá | Building supplies | Blue and yellow, today's hours and address right after the opening | The same hand holds each size of gravel, so the photos compare and match; the use is written under each | hero, servicos; robust looks | Partly. `ItemFrame.astro` gives one crop, not one scale or ground |
| [Sete Versos](https://seteversos.com.br/) | Pernambuco | Perfumery | A strong regional voice in type and color. No WhatsApp action, and we could not confirm a shop to visit | The line is split into named chapters, each item in its own scene; the region's print tradition gives the look | servicos, sobre; warm or bold looks | Partly. Groups exist on catalog pages (`page-recipes.ts`), as plain headings |
| [Eddie Coyle](https://www.eddiecoyle.co.uk/) | Glasgow area | Optician | Teal on cream, a warm portrait in front of the shop sign, one action | Choose the shop: each has its photo, address and action. The shelves of frames replace a product grid | hero, contato; warm looks | No. `business.address` is one address, and `Contato*` variants show one place |

## New principles for this family

Most useful first. The "photo" line says what happens when the photo is weak or missing.

1. **Three openings of a different kind.** Change what the opening is about, not only its colors: the request (a list, a question), the place (inside, owner, shelves), or the goods (one chosen piece, a few arrivals).
   - From: Correia and Duarte (request), Faggion and Stravaganzza (place), Alfinete and Boa Vista (goods). Extends automotive.md 1, which varies the look.
   - In our engine, `packages/engine/src/personality.ts` starts this family at `moderno`. When the client picks no feeling, the second direction starts there too, and no retail category has a profile in `categoryProfiles`.
   - Needs: a subject for the opening, never repeated in a round, and profiles by category (for example `acolhedor`, `ousado`, `elegante` for gifts; `robusto`, `moderno`, `acolhedor` for building supplies). The profiles are the cheap half.
   - Photo: with none, use the request, the trade's material (principle 4) and a visit card (food.md 5).
2. **Send your list.** The whole opening is one task: the school list or the list for the building work goes by WhatsApp, and the shop answers with everything set apart.
   - From: Correia, Duarte, Boa Vista. It moves beauty.md 4 and automotive.md 6 from a line beside the button to the opening itself.
   - Needs: a hero variant with a drawn list as its picture, holding only goods the client named, and a ready message written by code. No form. Only when the shop confirms that it does this.
   - Photo: none needed. This is its best case.
3. **The shop as the subject.** Inside, the owner at the rail, the shelves by aisle. For a neighborhood shop this is more its own than any product photo.
   - From: Faggion, Stravaganzza, Boa Vista, Eddie Coyle, Alfinete. The front as a landmark is automotive.md 9; the inside is new.
   - Needs: hints in the photo step ("o balcão", "as prateleiras", "você na loja"), and a gallery recipe where each photo carries the name of a department.
   - Photo: ordinary light is fine when the shelves are full. A dark or empty shop goes small, and the opening uses another subject.
4. **Made from the trade's own material.** With no photo, the picture is drawn from what the shop sells: paper notes, a letter, a price tag, a booklet, holding real words from the form.
   - From: Vergueiro, Amor in Box, Correia, Sete Versos. Needs: a small set of trade objects in plain shapes for some categories, used by `HeroPoster.astro` or a new variant. `ornaments.ts` has only abstract sets today.
   - One object per page, straight when it holds a photo (`ROUND_OR_TILTED` in `treatments.ts`). Without a fit for the trade, fall back to type.
   - Photo: this replaces it.
5. **Help me choose.** A door for who does not know what to buy: say who it is for, the occasion, the size or the budget, and the shop suggests.
   - From: Amor in Box, Bliss, Empório Vin. Kin of automotive.md 3, for a gift instead of a fault.
   - Needs: three to five choices per category, each a WhatsApp link with its own message (static, no script), confirmed by the client. For a wine shop, reinforced review applies.
   - Photo: not used.
6. **Departments, not items.** Four to six families of goods as large doors, each with a few examples and its own question. It suits a shop with thousands of goods and few photos.
   - From: Vergueiro, Duarte, Stravaganzza, Alfinete. Color per group repeats food.md 8; the group as the unit that is asked about is new.
   - Needs: a home recipe that draws the `category` of the catalog items (`pages.ts`), with the link on the group.
   - Photo: one per department or none. Mixed cases use flat color for all.
7. **One piece with its story.** A single chosen item takes a whole band: large photo, why it is there, and a request to set it aside.
   - From: Empório Vin. Good for one-off goods (second-hand, jewelry, furniture). Food.md 2 enlarges favorites inside a list; this one stands alone.
   - Needs: a "highlight" choice on an item and a band recipe. No stock count or urgency.
   - Photo: must be good. If not, skip the band.
8. **Two doors for two publics.** Buy or sell, buy or repair: two actions of equal weight, one color each, kept in the sections that follow and in the phone bar.
   - From: Charlie & Lolla. Extends food.md 1 and 6. Needs: a second audience in the form, a hero with two equal buttons, and tones that follow the door. Useful for second-hand, phones, jewelers.
   - Photo: not needed; color does the work.
9. **The season as a replaceable part.** School return, Mother's Day, Christmas: one part changes with the date, and the rest of the page stays.
   - From: Boa Vista, Amor in Box, and Sete Versos with chapters instead of dates. Food.md 9 is one line; this is a section.
   - Needs: an optional part with title, items and an end date, hidden when it ends. The page is static, so the end needs a new build or a small script. Without upkeep it ages badly: offer it only to who can still make changes.
   - Photo: type and one color are enough.
10. **Same hand, same distance.** Items of several sizes are photographed in the same hand or beside the same object, with the use written below.
    - From: Margutti. One ground for all is food.md 4; comparing sizes is new. Needs: a photo hint for the client, and one crop in `ItemFrame.astro`, which exists.
    - Photo: when they do not match, use a text list by department.
11. **Choose the shop.** With two or more shops, each has its photo, address, hours and actions side by side.
    - From: Eddie Coyle, Charlie & Lolla. Needs: more than one address in the schema, so it is a large change. Keep it as an idea.
    - Photo: the front of each shop; without one, address and hours in large type.
12. **Looks that are not the white store grid.** Seen: red, yellow and black on paper tone; navy with cream; deep green with cream; blue with yellow; near black with one block of blue; earth tones with heavy type.
    - From: Vergueiro, Stravaganzza, Bliss, Margutti, Faggion, Sete Versos. Several share a cream ground with an elegant serif, so that pair is close to a new default: use it in one direction at most.
    - Needs: mainly palette use and type pairing, which exist in `palette.ts` and `fonts.ts`; client colors stay under the E59 rules.
    - Photo: works without any.

Repeated from the other families, seen here again: the visit card right after the opening (food.md 5: Margutti, Stravaganzza, Boa Vista), order rules beside the action (food.md 3: Amor in Box), a question per item (automotive.md 7, already in `ServiceOrder.astro` for retail). A floating WhatsApp button covered or touched a main button on several phones: when the hero button is in view, ours should not be.

## Discarded

This repository is public, so the businesses are counted by reason and not named. Each one is counted once, by its main reason.

- Layout, type or contrast below the bar, or sound but too close to the usual look to teach anything: 20
- No clear action on the first phone screen: 15
- Covered by a cookie, newsletter, notice, age or chat box: 12
- Page cut, shrunk, overlapping or blank: 12
- Mainly an online store: 4
- We could not confirm that it is a real shop's own site: 2

## Limits

- **Sub-niches:** florists, shoes, jewelry, phones, furniture, bookshops and party goods were opened, but none passed. The principles for them are carried over from other trades.
- **How sites were found:** by web search, with no guessed addresses. The search favors shops whose pages are written for search engines. Many small shops sell only through social networks and were not seen.
- **Place:** nine of the 13 Brazilian references are in the Southeast, two in the South and two in the Northeast. None is in the North or the Center-West.
- **Date:** the sites were seen on the eve of Christmas, so seasonal openings and holiday notices are more common than usual.
- **Photos:** we cannot tell which photos are the shop's own. Some may be bought or generated.
- **Still images only:** nothing was clicked. WhatsApp messages, menus and motion were not tested. In several references a cookie or chat box covers part of the phone screen, and we judged what was visible.
- **Most discarded sites** were judged on the first screen alone, as the brief asks. Only one page per site was opened.
- **"Passed" is a judgment, not a result:** we have no conversion data for any of these sites.
