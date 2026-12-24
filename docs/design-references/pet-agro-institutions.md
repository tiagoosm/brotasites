# Design references: pet-agro-institutions

Date: 2026-12-24. Family: `pet-agro-institutions` (step E61). Real business sites only, no design galleries. Only principles are recorded, in our own words: no text, image, exact color or measure from any site is here.

| Count | Sites |
|---|---|
| Addresses tried | 83 |
| Opened and judged | 68 |
| Passed | 16 (15 in Brazil, 1 abroad) |
| Discarded | 52 |
| Blocked: `robots.txt` refuses us (6), access denied (1) | 7 |
| Did not load, or no site at the address | 8 |

A site passed only when it did well on both conversion (clear offer, main action, first phone screen) and looks (type, color, space, photos). We stopped at 16 because the address budget was used and the last searches brought no new principle. Donation buttons, impact numbers, ratings, booking widgets and online stores seen on these sites were ignored, since our sites have none.

## References

Widths seen: 1440 and 360 for every site, first screen and full page (very long pages were cut).

| Site | Place | Sub-niche | Why it passed | Principle | Serves | In the catalog already? |
|---|---|---|---|---|---|---|
| [Zendo Brasil](https://zendobrasil.org.br/) | São Paulo | Buddhist temple | Gray photo, black and one red. The main button, for beginners, starts just below the first phone screen | The week is a list: day and hour, activity, who it is for, open or sign up. Dated events come apart | cursos-turmas; elegant looks | Partly. `page-recipes.ts` puts the schedule inside a card's text |
| [Igreja C3](https://c3curitiba.org.br/) | Curitiba | Church | Day, hour and address in the opening, strong type, visible actions | The next meeting is the opening; the first visit in four short cards | hero, como-funciona | No. `HeroCompact.astro` shows facts, but there is no meeting time in the schema |
| [PIPA](https://pipatibaia.org.br/) | Atibaia | Church | Clear welcome and actions. A menu word touches the phone header | Meeting times in a strip after the hero; a "plan your visit" card with parking, children and access | hero, contato | No. `hours.ts` has one set of opening hours |
| [Paróquia N. Sra. Aparecida](https://nsaparecidapatronato.com.br/) | São Gonçalo | Catholic parish | Solid blue and gold with no photo; the first button leads to the mass times | A timetable as the main action; times grouped by day | hero | Partly. `HeroPoster.astro` gives type on one color, not the timetable |
| [GAAR](https://gaarcampinas.org/) | Campinas | Animal protection | Two plain actions of different weight on the first phone screen | Two doors, adopt or help; each animal has its card and its own action | hero, servicos | Partly. `ServicosCards.astro` has the card, `ServiceOrder.astro` links items only for food and retail |
| [Growing Communities market](https://growingcommunities.org/market) | London | Farmers' market | Flat orange; day, hour and place are the largest text. A cookie box covers the foot of the phone screen | When and where first; then who sells, grouped by what they bring | hero, equipe; bold looks | Partly. `cartoes` in `page-recipes.ts` has team cards, no stalls |
| [Armazém das Oficinas](https://armazemoficinas.com.br/organicos/) | Campinas | Urban farm | The vegetable rows as photo, two actions, quiet green and cream | Baskets by size of household, with contents, days and area; usual harvest by group | pacotes, produtos | Partly. `pacotes` in `pages.ts` has name, price and text; no contents list or season |
| [Frucafé](https://www.frucafe.com.br/catalogo) | Linhares | Seedling nursery | Dense but orderly catalog, a quote action per item. A chat button touches one photo | A bar of the twelve months on each item shows its season | produtos | No. No month field in `packages/schema/src` |
| [Viveiro Mudar](https://viveiromudar.com.br/mudas) | Agrolândia | Native tree nursery | Near-black, bone and rust, technical type, no stock nature photo. The table scrolls sideways on the phone | Plants grouped by what they are for; send species, quantity and deadline | produtos; robust looks | Partly. `page-recipes.ts` groups items by category |
| [Queijaria BelaFazenda](https://www.belafazenda.com/) | Bofete | Farm cheese | Pasture in low light and a clear pair of actions. The buttons go to a store, which we do not have | Order periods by date for the holidays; kits by number of people | hero, promocoes; elegant looks | Partly. `HeroImmersive.astro` fits, but not for this family |
| [Sabores do Sítio](https://saboresdositio.com/visite-a-fazenda/) | Near Tiradentes | Farm visit | Large serif over a warm farm scene, one action. It uses a booking widget, which we do not | The visit is told as stops; then duration, children, rain and parking | como-funciona, faq | Partly. `ComoFuncionaPath.astro` draws the route |
| [Cãotinho Feliz](https://caotinhofeliz.com/) | São Paulo | Day care and hotel | Very heavy type on yellow, wine and green; WhatsApp first. The hero is a drawing, not a photo | The pet's day told by the clock; entry rules on the page | como-funciona; bold looks | Partly. `ComoFuncionaSteps.astro` numbers the steps, with no hour |
| [Vila Destra](https://viladestra.com.br/) | São Paulo | Dog day care | Blue and lime with the real room and its dogs; the action is a visit. The round button is near the phone action | See the place first; "is it for my dog?"; partner services are marked as such | hero, servicos | Partly. `HeroSplit.astro` takes the photo; no mark for a partner's service |
| [Centro Canino Guará](https://www.centrocaninoguara.com.br/) | Porto Alegre | Dog trainer | Condensed heavy type, olive and orange, area and home visit stated early | Starts from the behavior the owner sees; the trainer goes to the house | hero, servicos; robust looks | Partly. `ServicosList.astro` can hold it; the copy starts from the service |
| [Augrado Spa Pet](https://augradospapet.com.br/) | Florianópolis | Grooming | Teal and orange with a retro serif. The phone button is just below the first screen | How a frightened pet is handled comes before the price list; the team in the real shop | diferenciais, equipe; warm looks | Yes, as parts. `DiferenciaisSplit.astro` and team cards |
| [Agro Boiadeiro](https://agroboiadeiro.com.br/) | Uberlândia | Farm supply | Real front as the opening, WhatsApp first. The look is plain | Departments for field, pets, garden and tools, with real shelves and stacks | hero, produtos; robust looks | Partly. `HeroFullbleed.astro` fits, but not for this family |

## New principles for this family

Most useful first. The "photo" line says what happens when the photo is weak or missing.

1. **More than one starting point for the family.** Pets, farms and churches all start from the same place today, which is the main reason their directions look alike.
   - In our engine, `packages/engine/src/personality.ts` starts the family at `acolhedor`. With no feeling chosen, the second direction starts there too and the third is `moderno`. `acolhedor` has only light cream recipes (`palette.ts`), and no category of the family has a profile in `categoryProfiles`.
   - Only two heroes are offered, `hero-split` and `hero-poster` (`packages/catalog/src/variants.ts`), so three directions cannot have three different openings. Existing heroes that would fit:
     - `hero-immersive` (`HeroImmersive.astro`): farm, farm visit, day care, temple, with a strong wide photo. The family must join `IMMERSIVE_FAMILIES`.
     - `hero-fullbleed` (`HeroFullbleed.astro`): farm supply with its real front, producers.
     - `hero-bento` (`HeroBento.astro`): farm supply, pet shop, grooming, fairs. It lists up to three services beside the photo or an ornament, so it also works with no photo.
     - `hero-collage` (`HeroCollage.astro`): day care, fairs, animal protection, with several modest photos.
     - `hero-arch` (`HeroArch.astro`): grooming and parishes, with one upright photo.
     - `hero-feast` is drawn for food; cheese and basket producers could test it later.
   - Needs: the family added to those lists, and profiles such as `robusto`, `moderno`, `acolhedor` for farm supply; `ousado`, `acolhedor`, `moderno` for day care; `elegante`, `acolhedor`, `moderno` for temples. Same idea as professionals.md 1. Profiles count only when the client picks no feeling. This is the cheapest change with the largest effect.
   - Photo: with none, `hero-poster` and `hero-bento` still give two different openings.
2. **The next meeting as the opening.** Day, hour, place and one action, in the largest type. It suits churches, temples, fairs and associations.
   - From: C3, Growing Communities, PIPA, Patronato. Food.md 5 opens with the hours of a shop; here it is one weekly moment that people attend together.
   - Needs: an optional "main meeting" (day, hour, place, name) and its use in `HeroPoster.astro` and `HeroCompact.astro`. The text is fixed ("Sábados, 9h"), never a countdown.
   - Photo: none needed. This is its best case.
3. **Season by month.** Each item, or group, shows the months when it is usually ready. A visitor sees what the farm sells now and what comes later.
   - From: Frucafé (per item), Armazém (per group). BelaFazenda does it with dated order periods.
   - Needs: optional months on the catalog item (`packages/schema/src/v1.3/pages.ts`) and a bar drawn in static HTML, with the months also written as text. Months come only from the client. Say "costuma ter", never "tem hoje".
   - Photo: not needed. The bar gives rhythm to a plain list.
4. **The pet's day, by the clock.** Arrival, play, food, rest, going home. Beside it, what is needed to enter: vaccines, a first trial day, hours to drop off and pick up.
   - From: Cãotinho Feliz. The trial day was also seen on a discarded site. Beauty.md 10 tells the client's day by moments; here the owner is not present, and that is the fear it answers.
   - Needs: an optional hour on each step of `ComoFuncionaPath.astro` or the `linha-do-tempo` block, and an "entry rules" list from the form. Never promise that nothing can happen.
   - Photo: none needed. Real photos of the room help more than portraits of dogs.
5. **Ways to take part, with no money in it.** Adopt, volunteer, bring goods, come to an event. Each is a door, with a second one for who cannot do the first.
   - From: GAAR. A few discarded farms and shelters did it too. Retail.md 8 has two doors for buyers; here nobody is buying.
   - Needs: a recipe with two to four doors, each with its WhatsApp message written by code. No Pix key, bank account or donate button (`docs/categories.md`).
   - Photo: animals or goods. Without one, doors in solid color.
6. **The visit as a route.** Stops in order, then the practical answers: how long, children, rain, what to wear, parking.
   - From: Sabores do Sítio. The route exists in `ComoFuncionaPath.astro`; naming real places on it is new.
   - Needs: a copy rule for farm visits and open days (each step is a place), and questions suggested by category for `Faq*`.
   - Photo: one per stop at most. With none, the dotted path is the picture.
7. **Who will be there.** A fair is its stalls. Each one is a card with what it brings and, if it agrees, its own contact, grouped by kind of goods.
   - From: Growing Communities, and one discarded fair in Brazil. Beauty.md 5 chooses a professional; here the visitor learns what to expect.
   - Needs: a group and a contact on the card, and a clear note in the form that the stall must agree.
   - Photo: the goods or the stall. Mixed quality is common, so use one crop or only text.
8. **A box for each home.** One product in two or three sizes, named by how many people it feeds, with what comes in it, the day and the area.
   - From: Armazém. It joins food.md 7 (kits) with food.md 3 (rules beside the action); the regular delivery is new. Our site only starts the talk by WhatsApp and does no recurring charge.
   - Needs: a contents list on `pacotes`, and a line for day and area.
   - Photo: one of the full box. Without one, the contents in large type.
9. **Looks without paw prints or stock sky.** Seen: near-black with bone and rust; black, gray and one red; blue and gold; flat orange; yellow with wine and green; olive with orange; blue with lime.
   - From: Viveiro Mudar, Zendo Brasil, Patronato, Growing Communities, Cãotinho Feliz, Guará, Vila Destra. Many discarded pet sites used paws, and many farm shops used a green field from a photo bank.
   - Needs: no pictogram of the trade as ornament, and palettes from profiles (principle 1). Client colors stay under the E59 rules.
   - Photo: works without any.

**Repeated from other families, seen here again**

- Weekly timetable (education.md 1: Zendo Brasil, Patronato). New here: "open to all" or "sign up" on each line, a mark for beginners, and weeks with no meeting. The same field would serve both families.
- First visit explained (health.md 1, education.md 3: C3, PIPA, Zendo Brasil). For a church or temple it covers clothes, arrival, children and parking.
- Start from the situation (automotive.md 4, health.md 5, professionals.md 7: Guará, Vila Destra).
- The front as a landmark and departments as doors (automotive.md 9, retail.md 6: Boiadeiro).
- Send your list (retail.md 2: Viveiro Mudar); kits (food.md 7) and dated notice (food.md 9: BelaFazenda).
- Commitments of care (health.md 9: Augrado); gray place photos (beauty.md 9: Zendo Brasil).
- A floating button covers or touches content on the phone, as in retail.md.

**Three directions, three kinds of opening (example)**

- **The moment:** day, hour, place and one action in large type. No photo needed.
- **The place:** the real room, front, rows or temple, wide, with an invitation to visit.
- **The goods or the work:** what is in season, the departments, the animals waiting, or the day of a pet.

**Rules for this family**

- No Pix key, bank account or donate button. No impact numbers, ratings or seals taken from these sites as a model.
- People helped by an institution are never shown in a way that identifies them. Show hands, goods, the place or the animals.
- No child's face as the main photo. No political content.
- "Orgânico" and similar words only when the client states them. No promised result in dog training.

## Discarded

This repository is public, so the businesses are counted by reason and not named. Each one is counted once, by its main reason.

- Page cut, shrunk, overlapping, blank or with missing images on the phone: 18
- Layout, type or contrast below the bar, or sound but too close to the usual look to teach anything: 12
- No clear action on the first phone screen: 11
- Covered by a cookie or chat box: 9
- Built around a donation or a booking calendar: 2

## Limits

- **Sub-niches:** pet shops, dog walkers, pet transport, neighborhood associations and spiritist centers have no reference here. Sites of the first and the last were opened and none passed; the principles for them are carried over.
- **Vets** were left out on purpose, since health.md covers them.
- **How sites were found:** by web search, with no guessed addresses. Small farms and fairs often live only on social networks and were not seen.
- **Place:** 11 of the 15 Brazilian references are in the Southeast and four in the South. None is in the North, Northeast or Center-West.
- **Date:** the sites were seen on the eve of Christmas, so holiday orders and closing notices are more common than usual.
- **Photos:** we cannot tell which photos are the business's own. Some may be bought or generated.
- **Still images only:** nothing was clicked. WhatsApp messages, menus and motion were not tested, and only one page per site was opened. In a few references a box or button covers part of the phone screen, and we judged what was visible.
- **"Passed" is a judgment, not a result:** we have no conversion data for any of these sites.
