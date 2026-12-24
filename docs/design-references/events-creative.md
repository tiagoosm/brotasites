# Design references: events and creative

Date: 2026-12-24. Family: `events-creative` (step E61). Real business sites only, no design galleries. Only principles are recorded, in our own words: no text, image, exact color or measure from any site is here.

| Count | Sites |
|---|---|
| Addresses tried | 79 |
| Opened and judged | 72 |
| Passed | 16 (all in Brazil) |
| Discarded | 56 |
| Blocked: `robots.txt` refuses us | 1 |
| Not a usable site (page not found, suspended, error page) | 3 |
| Did not load | 3 |

A site passed only when it did well on both conversion (clear offer, main action, first phone screen) and looks (type, color, space, photos). We stopped at the limit of addresses.

## References

Widths seen: 1440 and 360 for every site, first screen and full page. Long pages were cut, so the end of some was not seen.

| Site | Place | Sub-niche | Why it passed | Principle | Serves | In the catalog already? |
|---|---|---|---|---|---|---|
| [Espaço Pirulito](https://espacopirulito.com.br/) | São Paulo | Children's party house | Thick outlines, flat color, round heavy type; quote first on the phone. A cookie box covers the second action | The empty playground is the hero; the party told hour by hour; each theme and each package opens its own message | hero, como-funciona, pacotes; bold looks | Partly. `ComoFuncionaPath.astro` holds steps; no message per package (`rich.ts`) |
| [Place Kids](https://placeeventoskids.com.br/) | São José dos Pinhais | Children's party house | Pink, navy and yellow with calm type; asking for a date is the main action. A cookie box covers the lower phone screen | Ask for the date, and say what the first message needs: date, age, guests | hero, como-funciona; modern looks | No. The main link opens an empty chat (`links.ts`) |
| [Bee Happy](https://www.buffetbeehappy.com.br/) | São Paulo | Children's party house | Purple and yellow, price and action in the opening. A round button touches the main one on the phone | One closed price in the opening, then every included item in a plain list; how to arrive by metro | hero, pacotes; bold looks | No for the hero. The list fits `lista` (`blocks.ts`), up to 12 items |
| [Green Art House](https://greenarthouse.com.br/) | Sorocaba | Outdoor children's parties | Sage and gray, far from the candy look; one action. A plain layout and a weak hero photo | Two ways to have the party, ready or do it yourself; each says guests, hours, what is in and what is not | pacotes; warm looks | Partly. `pacotes` in `page-recipes.ts` is a generic card with one text |
| [Spazio Itanhangá](https://www.spazioitanhanga.com.br/a-casa) | Rio de Janeiro | Event venue | The laid room says it all; slate, clay and one serif. On the phone the only first action is the round button, and some small text is too pale | The empty laid room as hero; smallest and largest number of guests; each hall with its own capacity | hero, servicos, galeria; elegant looks | Partly. `HeroImmersive.astro` takes the photo; no capacity field in `packages/schema/src` |
| [Cunha Festas](https://cunhafestas.com.br/) | Greater Florianópolis | Furniture rental | Green on white with no hero photo; the offer is read in seconds | Catalog by group, a list the client puts together, and who delivers, sets up and collects | hero, catalogo, como-funciona; elegant or modern looks | Partly. Groups exist in `pages.ts`; no list or rental message |
| [Lokaki](https://www.lokakilocacoes.com.br/) | Brasília | Table and linen rental | Dark with one yellow, two clear actions | The set table taken apart: one text door per layer, from cloth to glass, then pick up or receive | servicos; robust looks | Partly. `ServicosList.astro` is the text list; no layers or groups on the home page |
| [Two Bar](https://www.twobar.com.br/) | Goiânia | Bartender | Wine-dark ground, tilted drink photos, quote and drinks list side by side | The list of drinks by base spirit; event types as a list of large names; photos of the bar set up, with captions | hero, servicos, galeria; elegant or bold looks | Partly. `HeroCollage.astro` is close; `servicos-menu` is not offered here (`variants.ts`) |
| [Toot](https://toot.bar/) | Brasília | Bartender | One close object, quiet capitals, much dark space. A cookie box covers part of the phone screen | A single object carries the opening; the drinks as a wall of equal photos with name and origin | hero, galeria; elegant looks | Partly. `GaleriaGrid.astro` has equal photos, no visible names |
| [Viva Drinks](https://vivadrinkseventos.com.br/) | Panambi, RS | Bartender | Dark green, lime and cream, strong title and one action. A cookie box covers the lower phone screen | Three formats of service (closed bar, sales at the event, brand action); then one door per type of event | servicos, galeria; modern looks | Partly. `ServicosCards.astro` holds the formats; no type of event on a photo |
| [Freehand](https://www.freehandserigrafia.com.br/) | Maceió | T-shirts and bags, screen printing | Gray and acid lime, wide heavy type, a drawn hand as signature. A cookie box sits under the action | A blank product with a sign saying the art goes there; the order in five steps, with a proof before printing | servicos, como-funciona; bold looks | Partly. `ComoFuncionaSteps.astro` holds the steps; no product drawing |
| [Boncriar](https://graficaboncriar.com.br/) | Belo Horizonte | Print shop | One magenta on cream, the machine room as photo, two clear actions | Work shown by kind of product, each with the link to that service; the workshop as proof | servicos, portfolio; modern looks | Partly. Portfolio items have no kind and no link (`pages.ts`) |
| [Cristal](https://cristaldocesfinos.com.br/) | Curitiba | Party sweets | Rich photos of single pieces; the visitor finds the right path at once. Black and gold is the usual look; the menu icon is cut on the phone | Three doors by occasion in the opening; tasting box before the order; one sweet per photo on one ground | hero, servicos; elegant looks | Partly. `HeroBento.astro` lists up to three names, with no link |
| [Vila Gaia](https://www.vilagaia.tur.br/) | Alto Paraíso de Goiás | Chalets | Real deck at sunset, olive and sand; the title sits on its own card on the phone. Date box and ratings are not for us | Each chalet with size, people and one sentence that sets it apart; the arrival explained step by step | hero, servicos, como-funciona; warm looks | Partly. `ServicosCards.astro` holds the text; no facts per unit |
| [Casa de Barro](https://casadebarro.com.br/) | São Paulo | Pottery workshop | White, black and orange with heavy type; people at work, one action. A round button touches it on the phone | A visit is the first step; week by shift; each workshop shows the piece you make and the price for an adult, or an adult with a child | hero, cursos-turmas; robust looks | Partly. `coursesContentSchema` (`pages.ts`) has photo, schedule text and one price |
| [Primeiros Momentos](https://juansirras.com/primeiros-momentos/) | Manaus | Birth photographer | Black, bone and serif; the place comes before the baby. The text is long, and the action is at the edge of the phone screen | The photographer at work is shown before any family; how each hospital receives the photographer | hero, sobre, areas-atendidas; elegant looks | Partly. `areas-atendidas` is a dotted list with no note per place (`page-recipes.ts`) |

## New principles for this family

Most useful first. The "photo" line says what happens when the photo is weak or missing.

1. **Ask for the date.** The main action is about a date, not only a quote. The button opens WhatsApp with a message that already has the blanks: date, type of event, guests, district. A line beside the button says the same.
   - From: Place Kids, Pirulito, Primeiros Momentos; Vila Gaia for stays. Extends beauty 4, automotive 6 and education 3, which stop at the line. The ready messages of Pirulito and Vila Gaia ask about dates; the message with blanks is our own step from there.
   - Today "Consultar datas" is the button only of places to stay (guesthouses, camping, farm hotels) and country houses for rent (`category-data.ts`), and the main link opens an empty chat (`links.ts`).
   - Needs: a ready message per category written by code, and the date button for buffets, venues, DJs, photographers and bartenders. The site never says that a date is free. This is the cheapest useful change.
   - Photo: not used.
2. **Three starting points for the same party.** Change what the opening is about: the place ready (empty hall), the choice (doors or packages), or the piece (one object, one drink, one sweet).
   - From: Itanhangá and Vila Gaia (place); Cristal and Bee Happy (choice); Toot and Cunha Festas (piece, or type alone). Same idea as retail 1 and professionals 1, with this family's subjects.
   - In `packages/engine/src/personality.ts` the family starts at `ousado`, no category here has a profile, and with no feeling chosen the first two directions are both `ousado`.
   - Needs: profiles in `categoryProfiles`, for example venues `elegante`, `moderno`, `acolhedor`; children's parties `ousado`, `acolhedor`, `moderno`; chalets `acolhedor`, `elegante`, `robusto`. Then a rule that the subject never repeats in a round.
   - Photo: with none, the choice and the type still work, so two of the three openings survive.
3. **Venue facts, large.** Fewest and most guests, area, hours of use, kitchen, parking, access: set in large type near the opening, and capacity again for each hall.
   - From: Itanhangá, Pirulito; Vila Gaia per chalet. Extends the facts strip of education 7 and health 2. New: the number of people decides everything else.
   - Needs: optional fields for capacity (smallest, largest, seated or standing) and area, for the place and for each space; more fact types in `hero-compact.ts`. Only what the client typed; never the number of events or guests served.
   - Photo: not used. Large numbers can take its place in `HeroPoster.astro`.
4. **What is in, and what is not.** Each package has the number of guests, the hours, a list of what is included and a short list of what is left out.
   - From: Green Art House, Bee Happy, Pirulito. Extends food 7 (kits) and home-services 8 (what the job includes). New: the list of what is not included, and the count of guests as the first line.
   - Needs: package fields for guests, hours, included and not included, and a recipe for them. Today a package is one text of up to 200 characters and one price (`catalogItemSchema` in `pages.ts`).
   - Photo: not used.
5. **Doors by occasion.** Wedding, birthday, graduation, company: the visitor picks the event first, and the photos and services are the ones of that event.
   - From: Cristal, Two Bar, Viva Drinks. Kin of professionals 4 and retail 5. New: the same groups also order the gallery and the portfolio.
   - Needs: an optional "type of event" on portfolio and gallery items (today neither has one), a grouped recipe, and links in the opening. No filter with script: groups are headings or pages.
   - Photo: one per occasion. When some are missing, all doors become text.
6. **Rental list.** Goods in groups, the visitor notes what is needed and sends the list; the page says early who delivers, sets up and collects.
   - From: Cunha Festas, Lokaki. The list is retail 2, and carrying is home-services 11. New: for rental the way back matters as much as delivery, and layers of a table or a party are the groups.
   - Needs: a ready message that asks for items, amounts, date and place; optional size and hire period per item. No cart: both sites use one, and we do not.
   - Photo: equal photos on one ground, or a text door per group, as Lokaki does.
7. **The party, hour by hour.** A line from arrival to goodbye tells the parent what happens and when the food comes.
   - From: Pirulito; Vila Gaia for the arrival at a chalet. Same shape as beauty 10; new here is that it shows the event, not the visit.
   - Needs: a `como-funciona` for buffets, DJs and bartenders whose steps carry a time given by the client. `linha-do-tempo` (`blocks.ts`) already draws it.
   - Photo: not used.
8. **The set ready, with nobody in it.** The laid room, the playground, the bar before the guests, the deck.
   - From: Itanhangá, Pirulito, Two Bar, Vila Gaia. Repeats health 10 and education 4. It stays in the list because it solves the photos of children and guests, which are most of what this family has.
   - Needs: a hint in the photo step ("o salão montado, antes da festa").
   - Photo: a dark hall goes small, and the opening uses principle 3 or 5.
9. **Your art goes here.** A plain shirt, bag or mug, drawn flat, marks the place of the client's art, beside the steps: send the art, amount, color, proof, delivery.
   - From: Freehand. It is retail 4 (the trade's own object) turned into an invitation.
   - Needs: a few flat product shapes for printing and customized goods, and the steps from the client's own process.
   - Photo: this replaces it.
10. **The list of drinks as the menu.** Drinks grouped by base, name and one line each, before any talk about the company.
    - From: Two Bar, Toot. Extends food 2 to a trade that has no menu in our catalog. Needs: `servicos-menu` or a grouped list open to bartenders and party sweets.
    - Bartenders go through reinforced review (`docs/categories.md`): no call to drink more, and options without alcohol are shown when they exist.
    - Photo: the drink alone on a dark ground, or text only.
11. **Looks that are not script over a wedding photo, nor balloons.** Seen: green on white with type alone; gray with acid lime; dark green with lime and cream; wine with peach; sage with gray; slate with clay; navy, pink and yellow in flat areas.
    - From: Cunha Festas, Freehand, Viva Drinks, Two Bar, Green Art House, Itanhangá, Place Kids. Same idea as beauty 7. Black and gold came up again and again among venues, bartenders and sweets: use it in one direction at most.
    - Pirulito's thick outline and hard shadow repeat home-services 10, and we have no such style yet in `shapes.ts`.
    - Photo: works without any.
12. **One sentence per unit.** Chalets, halls or toys that look alike each get size, people and one line on what sets them apart.
    - From: Vila Gaia, Itanhangá. Needs: the facts of principle 3 on each item.
    - Photo: one each. Without them, a table with the same facts.

### Three directions that would differ in kind

An example from the principles above, not a decision. For a party house:

- **The place:** the empty hall in full, large facts, quiet type (3, 8).
- **The choice:** no photo in the opening, doors by occasion or packages by guests, flat color (4, 5).
- **The day:** heavy type, the party hour by hour, outlined shapes (7, 11).

### Repeats, for the count of how often they appear

Fixed bar on the phone (food 6): Vila Gaia. A question per item (automotive 7): Pirulito, Green Art House. One ground for all items (food 4): Cristal. Dated notice (food 9): Bee Happy, with next year's calendar open. What you will make (education 6) and the timetable (education 1): Casa de Barro. The material or object up close (home-services 5): Toot.

## What not to take

- **Children:** every principle above works without a child's face. Several references show children, and we take nothing from those photos. The rule in `docs/categories.md` and the gate in `packages/reviewer/src/gates.ts` stay as they are.
- Numbers of events, births, guests or clients, years as an achievement, ratings, client logos and reviews appear in many of these sites, passed ones included. None is a principle.
- Party themes with characters owned by others are common in this trade. We should not write such names nor draw such figures. What the client may show in a photo of a real party is **to verify** with the lawyer.
- Date boxes, booking engines, carts, quote builders and forms are out: the action is a WhatsApp message.
- Pressure about dates ("last ones", discounts that end) is out, unless it is a true fact given by the client with an end date.

## Discarded

This repository is public, so the businesses are counted by reason and not named. Each one is counted once, by its main reason.

- Layout, type or contrast below the bar, or sound but too close to the usual look to teach anything: 23
- Covered by a cookie, offer, chat or quote box: 13
- No clear action on the first phone screen: 9
- Page cut, shrunk, overlapping or partly blank: 9
- Depends on a booking calendar: 2

## Limits

- **Sub-niches:** DJ and sound, decoration, local tourism, bookbinding and event photographers were opened, but none passed (the birth photographer did). The principles for them are carried over from the others. Bands and singers were not looked for.
- **Place:** six of the 16 references are in the Southeast, four in the South, four in the Center-West, one in the Northeast and one in the North.
- **How sites were found:** by web search, with no guessed addresses. It favors shops whose pages are written for search engines. Much of this trade works only through social networks and was not seen.
- **Weak passes:** Green Art House and Lokaki passed for the offer more than for the looks. Itanhangá and Vila Gaia have no written action inside the first phone screen.
- **Photos:** we cannot tell which are the business's own. Some may be bought or generated.
- **Still images only:** nothing was clicked. Menus and motion were not tested. The ready WhatsApp texts were read from the links of eight sites, and no message was sent. In several references a cookie box covers part of the phone screen, and we judged what was visible.
- **Most discarded sites** were judged on the first screen alone, as the brief asks. Only one page per site was opened.
- **"Passed" is a judgment, not a result:** we have no conversion data for any of these sites.
