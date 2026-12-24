# Design references: home-services

Date: 2026-12-24. Family: `home-services` (step E61). Real business sites only, no design galleries. Only principles are recorded, in our own words: no text, image, exact color or measure from any site is here.

| Count | Sites |
|---|---|
| Addresses tried | 79 |
| Opened and judged | 68 |
| Passed | 13 (10 in Brazil, 3 abroad) |
| Discarded | 55 |
| Blocked: `robots.txt` refuses us (4), security check (2) | 6 |
| Did not load, or page not found | 5 |

A site passed only when it did well on both conversion (clear offer, main action, first phone screen) and looks (type, color, space, photos). The aim was 15. We stopped at 13 because the next candidates failed one of the two.

## References

Widths seen: 1440 and 360 for every site, first screen and full page (very long pages were cut).

| Site | Place | Sub-niche | Why it passed | Principle | Serves | In the catalog already? |
|---|---|---|---|---|---|---|
| [Fred the Fixer](https://fredthefixer.com/) | Sioux Falls, US | Locksmith | Coral, black and off-white, wide heavy type, no photo needed | Doors by need fill the opening; the person locked out now has a separate call line, and each kind of service has its own hours | hero, contato; bold looks | No. `HeroBento.astro` lists services as plain text and is not offered to this family; hours are one set (`hours.ts`) |
| [Fast Clean](https://fastcleancampinas.com/) | Campinas | Upholstery cleaning | Near-black with one light color and large light type; the action is always clear | The quote starts with a photo and the district; "do you come to my address?" is its own block with its own action | como-funciona, contato; modern looks | Partly. `ComoFuncionaSteps.astro` holds steps; the area is one line of text (`ContatoSplit.astro`) |
| [Tapeçaria Paraná](https://www.tapecariaparanacampinas.com.br/) | Campinas | Upholstery | Sober browns and a close view of the material instead of a room | Material as the opening; a board of real samples where each one can be asked about; a list of what goes inside the piece | hero, servicos; elegant looks | Partly. `HeroFullbleed.astro` can take a close photo; no sample board |
| [Vitrais Celso](https://www.vitraiscelso.com.br/) | São Paulo | Glass and frames | Dark green, off-white and a high-contrast serif. A cookie box covers part of the phone screen | Finished jobs of all sizes sit on one dark ground; the text shows that one team cuts and installs | galeria, sobre; elegant looks | Partly. `galeria-mosaic` and the `offset-frame` treatment (`treatments.ts`) exist; no visible caption |
| [Casa do Artesão](https://www.tapecariacasadoartesao.com.br/) | São Paulo | Furniture restoration | Deep wine and orange, warm and unusual here; repair is the clear offer | The same piece in two states; pick-up and delivery are told early | before and after, diferenciais; warm looks | Partly. `antes-depois` exists (`page-recipes.ts`); no pick-up fact |
| [Gricetti Pinturas](https://gricettipinturas.netlify.app/) | Florianópolis | Painter | Clear offer and a fixed quote bar; the title looks marked with painter's tape. Busy, and the bar covers a little of the phone title | Districts are buttons; the page says what the written quote contains | hero, contato, faq | No for both |
| [Coelho Lar](https://coelho-lar.com.br/eletricista-curitiba/) | Curitiba | Electrician and repairs | Green, off-white and muted gold, with no photo of a worker | A drawn panel takes the place of the photo; the close asks for a photo or a few words on the problem | hero, cta-final; warm looks | Partly. `HeroPoster.astro` works without a photo; the WhatsApp text is empty (`links.ts`) |
| [Marcenaria Brás](https://www.marcenariabras.com.br/) | São Paulo | Joinery | Light gray and one yellow, with real hands, tools and workshop | Uneven photos go gray and become one set | galeria, sobre; modern looks | No. `treatments.ts` has `duotone` and `grain`, no plain gray |
| [Cia H2O Piscinas](https://ciah2opiscinas.com.br/) | Florianópolis | Pools | Near-black and cyan, strong type, little text on the opening | The two sides of the business are two large cards, each with its list and action | servicos | Partly. `ServicosCards.astro` gives every service the same size, with no action |
| [Estofatti](https://estofatti.com.br/) | São Paulo | Upholstery | Lime and black, clear blocks. A round button covers part of the second action | Repair the old one or order a new one: two paths; the quote asks for a photo and rough measures | hero, servicos; bold looks | No for the paths; partly for the quote |
| [The Urban Gardeners](https://theurbangardeners.co.uk/) | London | Gardening | Dark green, paper tones and a terracotta button | Each garden is a small case with its situation; the last service card is for who is not sure; one-off or regular care is stated | galeria, servicos; warm looks | Partly. Work items have title and text (`v1.3/pages.ts`), with nothing for place or situation |
| [RPL Segurança Eletrônica](https://www.rplsegurancaeletronica.com.br/) | Joinville | Alarms and cameras | Near-black with dark red; the whole offer reads in one phone screen | A contact card replaces the hero photo; says the person you talk to does the job | hero, sobre; robust looks | No. No hero draws a card of facts for this family |
| [Pentland](https://www.pentlanddecor.co.uk/) | Edinburgh | Painter and decorator | Slate and orange, calm type, two clear actions on the phone | Preparation and clean handover are shown as part of the job; districts sit in a ruled grid | como-funciona, contato; modern looks | Partly. `ComoFuncionaCards.astro` fits the first; the area page is a dotted list (`page-recipes.ts`) |

## New principles for this family

Most useful first. The "photo" line says what happens when the photo is weak or missing.

1. **Now or by appointment.** Two doors in the opening: a phone call for who needs help now, and a WhatsApp quote for the rest. Each has its own hours.
   - From: Fred the Fixer. Needs: an optional "attends urgent calls" answer with its own hours, and a hero with two actions. The urgent door shows only if the client says so. No countdown, no arrival time and no "24 horas" that the client did not state. Goes one step past the urgent opening in `automotive.md`, which has two equal buttons for the same need.
   - Photo: not needed.
2. **Area served as a real block.** District names as chips or a ruled grid, near the opening and not only in the footer, ending in "ask if you come to my address".
   - From: Gricetti, Fast Clean, Pentland, Fred the Fixer. Needs: a home section fed by `serviceArea` and a WhatsApp link with a ready question. Today the form drops the area when the business has a fixed address (`v1.2/form.ts`), but a workshop often serves districts too. No map.
   - Photo: not used.
3. **Contact card opening.** For a business with no address: name or logo, trade, area, days and one action on a card that stands where the photo would be.
   - From: RPL; Coelho Lar and Fast Clean also open without a job photo. Needs: a hero variant that draws facts already in the config. Close to the visit card in `food.md` (5) and the appointment card in `health.md` (2), with the area in place of the address.
   - Photo: this is its best case without one.
4. **Doors by need.** The opening asks what is needed and offers up to six short services, each opening WhatsApp with that service named.
   - From: Fred the Fixer. Needs: `hero-bento` opened to this family with links, or a new hero. It is the task hub of `food.md` (1) with services in place of tasks.
   - Photo: not used.
5. **The material is the picture.** A close view of leather, wood, glass or paint fills the opening, and a small board names the samples to ask about.
   - From: Tapeçaria Paraná. Needs: a photo tip in the form ("um detalhe de perto") and a sample-board arrangement of named photos.
   - Photo: an ordinary close phone photo often works better than a photo of a whole room. Never a generated or bought texture shown as the client's own.
6. **Finished job as a small case.** One photo with two or three short facts: what the problem was, what was done, the district.
   - From: The Urban Gardeners. Needs: optional fields on portfolio items and visible captions in the galleries (`GaleriaGrid.astro` uses the description only as alternative text). Facts come from the client; no street and no customer name.
   - Photo: one is enough. The facts carry it when the photo is plain.
7. **Two paths.** Repair or new, one-off or regular, shop or project: two large cards side by side, each with its list and action.
   - From: Estofatti, Cia H2O, The Urban Gardeners. Needs: a `servicos` variant with two groups chosen by the client.
   - Photo: color separates the two when there is none.
8. **What the job includes.** A plain list of parts, preparation and cleaning, or of what the written quote will say.
   - From: Tapeçaria Paraná, Gricetti, Pentland. Needs: an optional "includes" list per service. The AI must not add items, a term or a warranty.
   - Photo: not used.
9. **Colors that do not say "handyman".** Coral with black, wine with orange, dark green with terracotta, green with muted gold, lime with black, near-black with dark red.
   - From: Fred the Fixer, Casa do Artesão, The Urban Gardeners, Coelho Lar, Estofatti, RPL. Needs: starting colors for this family when the client chose none. Today it starts at `moderno` (`packages/engine/src/personality.ts`), whose neutrals are cool and whose hue ranges include blue (`palette.ts`). The client's own colors stay under the E59 rules.
   - Photo: works without any.
10. **Workshop sign style.** Thick outlines, a hard shadow with no blur and wide heavy type, so cards look like painted signs.
    - From: Fred the Fixer. Needs: a card style that `shapes.ts` does not have. Good for `ousado` or `robusto`.
    - Photo: not needed.
11. **Pick-up and delivery as a fact.** Say early who carries the piece.
    - From: Casa do Artesão, Estofatti. Needs: an optional answer for workshops, shown beside the action.
    - Photo: not used.

**Repeats, with more evidence:**

- What to send for a quote (`beauty.md` 4, `automotive.md` 6): Fast Clean, Estofatti, Coelho Lar. For this family the list is photo, close-up, rough measures and district.
- A door for who is not sure (`automotive.md` 3): The Urban Gardeners.
- An action on each service (`beauty.md` 6): Estofatti, Tapeçaria Paraná.
- Gray photos (`beauty.md` 9): Marcenaria Brás. Keep real color where color is the work, as in painting and leather.
- One ground for all items (`food.md` 4): Vitrais Celso.
- Fixed bar on the phone (`food.md` 6): Gricetti. The bar must not cover the title.

**Three directions, three kinds of opening.** An example, not a decision:

- **The need:** doors or urgent and scheduled actions, strong type, no photo (1, 4, 10).
- **The work:** a close material photo or one finished job, quieter type (5, 6).
- **The business:** contact card with area and days, plain and direct (2, 3).

Rules for all of them: locksmith, towing, drain and moving are reinforced review. Several sites here, passed ones included, show ratings, years, job counts, warranties or "best in town" claims. None of that is a principle to take. Before and after shows only real pairs of the same job.

## Discarded

This repository is public, so the businesses are counted by reason and not named. Each one is counted once, by its main reason.

- Covered by a cookie box, pop-up or notice on the phone: 12
- Page cut or overlapping on the phone, or the main action covered by a floating button: 13
- No clear labelled action on the first phone screen: 14
- Layout, type or contrast below the bar, or sound but the usual blue and yellow or black and gold look: 16

## Limits

- **How sites were found:** by web search, with no guessed addresses. The search favors pages written for search engines, so good sites of very small businesses may be missing.
- **Place:** all ten Brazilian references are in the South or in São Paulo state. Sites from Belém, Salvador, Cuiabá and Campo Grande were judged and did not pass.
- **Missing sub-niches:** no plumber, drain, towing, moving, pest control, solar, air conditioning, appliance repair, metalwork or house cleaning site passed. Locksmith has one, from abroad. Upholstery and furniture weigh too much in the list.
- **Thin evidence:** principles 1, 3, 4, 5, 6 and 10 rest mainly on one site each.
- **Photos:** we cannot tell which photos are the business's own. Some may be bought or generated.
- **Still images only:** nothing was clicked, so WhatsApp messages, sliders, menus and motion were not tested.
- **Most discarded sites** were judged on the first screen alone, as the brief asks.
- **"Passed" is a judgment, not a result:** we have no conversion data for any of these sites.
