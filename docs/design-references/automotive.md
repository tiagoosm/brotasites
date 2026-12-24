# Design references: automotive

Date: 2026-12-24. Family: `automotive` (step E61). Real business sites only, no design galleries. Only principles are recorded, in our own words: no text, image, exact color or measure from any site is here.

| Count | Sites |
|---|---|
| Addresses tried | 81 |
| Opened and judged | 70 |
| Passed | 16 (14 in Brazil, 2 abroad) |
| Discarded | 54 |
| Blocked: `robots.txt` refuses us (4), security check (2) | 6 |
| Not a usable site (disconnected domain, page not found) | 2 |
| Did not load | 3 |

A site passed only when it did well on both conversion (clear offer, main action, first phone screen) and looks (type, color, space, photos).

## References

Widths seen: 1440 and 360 for every site, first screen and full page (long pages were cut at about 6,000 px, or 5,200 px on the phone).

| Site | Place | Sub-niche | Why it passed | Principle | Serves | In the catalog already? |
|---|---|---|---|---|---|---|
| [VEX Funilaria Express](https://vexfunilariaexpress.com.br) | Curitiba | Body shop | Light page, one real job as the hero, quote and call always at hand | The opening is a before and after pair, and the button asks for photos of the damage | hero, cta; modern looks | Partly. The pairs exist as a page or home part (`page-recipes.ts`, `antes-depois`), never as a hero |
| [Recar](https://oficinarecar.com.br) | Curitiba | Body shop | Calm serif type and warm neutrals; the shop front is the photo | Two main services large with photos, the rest small; uneven phone photos made calm by one dark ground | servicos, before and after; elegant looks | Partly. `ServicosCards.astro` gives every service the same size |
| [Hawthorne Auto Clinic](https://hawthorneauto.com) | Portland | Repair shop | Deep green and cream, shop front and mechanic in view, three plain actions on the phone | Schedule, directions and call come before the title on the phone; the text says how to recognise the building | hero, contato; warm looks | Partly. `HeroCompact.astro` has a secondary link only in the food hero; no landmark field |
| [92BOX](https://92box.com.br) | Manaus | Detailing and washing | White page, plain offer, WhatsApp button on the first phone screen. A small group that also sells franchises | Photo tiles in the hero are doors to services; combos list what is included, in ticket-like cards | hero, pacotes; modern looks | Partly. `HeroBento.astro` has one photo, no doors, and is not offered to this family |
| [Borracharia dos Amigos](https://www.borrachariadosamigos.com.br) | Curitiba | Mobile tire service | The problem, the promise and two ways to call fit one phone screen | Urgent opening: WhatsApp and phone with equal weight, repeated in a fixed bar | hero, cta; robust looks | No. One main button (`HeroText.astro`) and a round WhatsApp button (`WhatsAppFloat.astro`) |
| [Borracharia do Zinho](https://www.borrachariazinho.com.br) | São José do Rio Preto | Mobile tire service | Call and WhatsApp first; ordinary roadside photos prove the work | A two-column table: the situation, then what is done about it | servicos, como-funciona | No. `tabela-precos` (`blocks.ts`) holds name, price and description, not a situation |
| [Mauricio Motos](https://mauriciomotos.com) | São Paulo | Motorcycle workshop | Navy and sand instead of black and red; quote and directions side by side. A cookie box covers part of the phone photo | Each service has its own WhatsApp question, and there is a door for who does not know the fault | servicos, cta | Partly. `ServiceOrder.astro` does it only for food and retail |
| [Garage Motos](https://garagemotos.com) | Ceilândia, DF | Motorcycle workshop | The painted shop sign fills the opening; today's hours sit beside the action | Services as a two-column list with the question to ask under each; parts as plain name labels | hero, servicos; bold looks | Partly. `HeroFullbleed.astro` and `ServicosList.astro` are close; no link per row |
| [Automann](https://automann.com.br) | Cascavel | Repair shop | Clear promise and two actions; a strong set of real workshop photos | Each service lists the signs that lead to it; a section explains the dashboard lights | servicos, faq | No. A service has only name, description and price |
| [VR Motors](https://vrmotorsautomotive.com.br) | Passo Fundo | Repair shop | Slanted type and one strong accent; hours and address in the opening. A cookie box covers part of the phone screen | A mid-page band names common warning signs next to the action; the checkup lists what is inspected | cta-final, diferenciais; robust looks | Partly. `CtaFinalBand.astro` is only a closing band; no checklist card |
| [Rosa Studio Automotivo](https://rosastudioautomotivo.com.br) | São Paulo | Detailing | One dramatic car photo, then light and dark sections with much space | A side card for the undecided: send photos and get advice; services grouped by result (recover, protect, highlight) | hero, servicos | No for the card; no group on home services |
| [Gold Impact](https://martelinhogoldimpact.com.br) | Taguatinga, DF | Dent repair | Quiet serif type and a cool light page after a dark opening | Says when the service does not fit; services are named by the damaged part of the car | servicos, faq; elegant looks | Partly. `dark-to-light` (`rhythm.ts`); no "when it fits" recipe |
| [Doutor Martelinho](https://www.doutormartelinho.com.br) | Bauru | Dent repair | Flat yellow with a slanted edge, offer and action at once | Color and small work photos carry the opening, no large photo needed; text and photo tiles take turns | hero, diferenciais; bold looks | Partly. `HeroPoster.astro` is type alone; the slant exists as a divider (`dividers.ts`) |
| [Auto Elétrica Porshe](https://autoeletricaporshe.com.br) | Rio de Janeiro | Electrical parts | Parts are easy to find by group; a fixed quote bar on the phone | Part groups as an index near the top; a short line of what to send for a quote | servicos, cta | Partly. Groups exist on catalog pages (`page-recipes.ts`); no index, no quote checklist |
| [Dois Irmãos Autopeças](https://doisirmaosautopecas.com.br) | Mauá | Collision parts | Wide heavy type, light sections, parts cut out on white | Says to send a photo when the customer does not know the name of the part | servicos, como-funciona | Partly. `ComoFuncionaSteps.astro` can hold the steps; no such prompt |
| [Steve's Imports](https://stevesimports.com) | Portland | Import specialist | Blue on dark, shop front in the photo, call and booking fixed on the phone | A band of served makes set as large type; the customer describes the symptom, not the service | marcas, cta | Partly. `page-recipes.ts` draws `marcas` as a dotted list |

## New principles for this family

Most useful first. The "photo" line says what happens when the photo is weak or missing.

1. **Three directions of a different kind.** The sites that stood out left the dark-garage look: a white page with a real job (VEX, 92BOX), a serif on warm or cool neutrals (Recar, Gold Impact), a deep green or navy (Hawthorne, Mauricio Motos), a flat bright color (Doutor Martelinho).
   - In our engine, `packages/engine/src/personality.ts` starts this family at `robusto`. When the client picks no feeling, the second direction starts there too. Without a client color, `robusto` takes only warm hues (`palette.ts`).
   - Needs: a profile for automotive categories in `categoryProfiles` (for example `robusto`, `moderno`, `elegante`), and later one cool hue range for `robusto`. This is the cheapest change with the most visible effect. Client colors stay under the E59 rules.
   - Photo: works without any.
2. **Urgent opening.** For tires, towing and electrics on the road: the problem in a few words, the area, and WhatsApp and phone with equal weight.
   - From: Borracharia dos Amigos, Borracharia do Zinho. Needs: a hero variant with two equal buttons and a type-only first screen. An arrival time or "24 horas" appears only when the client states it.
   - Photo: none needed. This is its best case.
3. **Not sure what it is?** A door for people who know the symptom and not the service: describe it, or send a photo.
   - From: Rosa Studio, Mauricio Motos, Automann, Dois Irmãos, Steve's Imports. Needs: a small band or card with a WhatsApp link that carries a ready message, written by code as `orderLink` does in `links.ts`.
   - Photo: not used.
4. **Services by symptom or situation.** Rows or cards start from what the driver notices and end in the service.
   - From: Automann, Borracharia do Zinho, Gold Impact, VR Motors. Needs: an optional "signs" list per service, filled or confirmed by the client, and a two-column recipe. The AI must not write a diagnosis or safety advice that the client did not give.
   - Photo: not used. A service without signs stays a normal row.
5. **Before and after as the opening.** One real pair takes the place of the hero photo.
   - From: VEX; Recar and Gold Impact use pairs lower down. Needs: a hero variant with two photos side by side (stacked if narrow), with no drag control. Only real pairs of the same job, as `beforeAfterFamilies` in `pages.ts` already allows.
   - Photo: with no pair the variant is not offered. Weak pairs go on one dark ground, in one crop.
6. **What to send for a quote.** A line beside the button: vehicle, year, photo of the damage or part, location when it is a rescue.
   - From: Auto Elétrica Porshe, Dois Irmãos, VEX, Borracharia dos Amigos. Needs: a fixed list per category and a ready WhatsApp message. No form.
   - Photo: not used.
7. **Question per service.** Each service opens WhatsApp with its own name.
   - From: Mauricio Motos, Garage Motos, Automann. Needs: `ServiceOrder.astro` opened to this family with a quote label and message, since today's text is about ordering an item.
   - Photo: not used.
8. **Makes as large type.** The makes or systems served become one band of names, all in the site's own font.
   - From: Steve's Imports. Needs: a type-led variant of `marcas`, still, on the home page. Names only, never logos, and no hint of being an authorised dealer unless the client says so.
   - Photo: this is a good filler when there are none.
9. **The shop front as a landmark.** The sign or front is the main photo, with a line on how to find the place.
   - From: Garage Motos, Hawthorne, Recar, Steve's Imports. Needs: a hint in the photo step of the form ("a frente da oficina") and an optional reference-point field near "Como chegar".
   - Photo: an ordinary one is enough if the sign can be read. Without it, large address and hours take its place. Text over a sign is hard to read, so keep the photo beside or above the title.
10. **Two large services, the rest small.** The main work gets a photo and space; the others are a compact row.
    - From: Recar. It repeats the food principle "Menu with favorites and groups", without prices. The client picks the two.
    - Photo: size and color mark the two instead.
11. **When it fits, and when it does not.** A short honest block on the limit of the service.
    - From: Gold Impact. Needs: a recipe with two lists, filled only by the client.
    - Photo: not used.

Repeated from `food.md`, so not new:

- **Fixed two-action bar on the phone:** VEX, Borracharia dos Amigos and Steve's Imports use it; Auto Elétrica Porshe has a version. Here the pair is WhatsApp and phone. On several discarded sites a round button covered the main action.
- **Task hub opening:** Hawthorne on the phone, and the photo doors of 92BOX.
- **One ground for all items:** Recar and Dois Irmãos.
- **Kits by occasion:** the combos of 92BOX.
- **Color as an index:** seen in no reference that passed.

Rules for all of them: several sites show ratings, counts of cars served, arrival times, warranties or partner names. None of that is a principle to take. Such facts appear only when the client gives them, and review stars, metrics and logos stay out (`docs/art-direction.md`, "What is left out").

## Discarded

This repository is public, so the businesses are counted by reason and not named. Each one is counted once, by its main reason.

- No clear labelled action on the first phone screen: 13
- Page cut, shrunk or overlapping on the phone, or the main action covered by a floating button: 13
- Covered by a cookie box: 7
- Large chain: 1
- Opens on a booking wizard: 1
- Layout, type or contrast below the bar, or sound but too close to other dark garage sites to teach anything: 19

## Limits

- **How sites were found:** by web search, with no guessed addresses. The search favors shops whose pages are written for search engines, so good sites of very small shops may be missing.
- **Place:** three of the 14 Brazilian references are in Curitiba. The North has one (Manaus) and the Northeast none: two Northeastern sites were judged and did not pass.
- **Missing sub-niches:** no towing, simple car wash, window tint and sound, windshield, driving school or multi-brand parts shop passed. For towing, the two tire rescue sites are the closest guide.
- **Photos:** we cannot tell which photos are the shop's own. One site labels its own as illustrative, and some studio photos may be bought or generated.
- **Still images only:** nothing was clicked. WhatsApp messages, comparison sliders, menus and motion were not tested. Several references have a cookie box, a slider or a form that our sites cannot use.
- **Most discarded sites** were judged on the first screen alone, as the brief asks. Only one page per site was opened.
- **"Passed" is a judgment, not a result:** we have no conversion data for any of these sites.
