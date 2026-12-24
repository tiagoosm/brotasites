# Design references: health

Date: 2026-12-24. Family: `health` (step E61). Real business sites only, no design galleries. Only principles are recorded, in our own words: no text, image, exact color or measure from any site is here.

| Count | Sites |
|---|---|
| Addresses tried | 80 |
| Opened and judged | 75 |
| Passed | 15 (14 in Brazil, 1 abroad) |
| Discarded | 60 |
| Blocked: `robots.txt` refuses us | 2 |
| Did not load (server error or no connection) | 3 |

A site passed only when it did well on both conversion (clear offer, main action, first phone screen) and looks (type, color, space, photos). Passing is about the principle in the table. Some of these sites also show things our rules forbid (see "What not to take").

## References

Widths seen: 1440 and 360 for every site, first screen and full page (long pages were cut at about 5,000 to 6,000 px).

| Site | Place | Sub-niche | Why it passed | Principle | Serves | In the catalog already? |
|---|---|---|---|---|---|---|
| [Studio Principia](https://principiapilates.com.br) | Porto Alegre | Pilates with physiotherapists | Who, how many people and the trial class on the first phone screen; warm photo of the empty room | A list of short questions about how the place works, each answered in one or two words before the detail | diferenciais, faq; elegant looks | No. `DiferenciaisSplit.astro` and `FaqColumns.astro` do not put a short answer first |
| [Ancore](https://ancorepilates.com) | Florianópolis | Pilates | Place, format and one action, nothing else; very light type on black and off-white | A row of plain facts about the session (people, minutes, place) right after the hero | after the hero; elegant and modern looks | Partly. `RichFacts.astro` shows year, city and registration, only inside "Sobre" |
| [Seven Studio](https://www.sevenstudiopilates.com.br) | Campinas | Pilates and physiotherapy | One dark wine mood from top to bottom, with a clear WhatsApp action | Small numbers as facts (at most two people, one professional), not as achievements; a small card joins name, role and registration to the photo of the room | sobre; dark looks | Partly. `SobreCard.astro` lays a card over the photo, without the professional's name or role |
| [La Posture](https://www.clinicalaposture.com) | São Paulo | Physiotherapy and Pilates | Clear service and two actions on a dark photo; calm slate and sand further down | The stages of the treatment as cards with a photo each: assess, treat, reassess | como-funciona | Partly. `ComoFuncionaCards.astro` has the cards, no photo per step |
| [Helen Pereira](https://nutrihelenpereira.com.br/consulta-nutricional/) | Sorocaba | Nutrition | The appointment explained almost without a photo; good type does the work | In-person and online side by side in a small table, each with its own action; what to bring; what happens after | como-funciona; modern looks; no photos | No. `tabela-precos` in `packages/schema/src/blocks.ts` holds name, price and description only |
| [Camila Roque de Lima](https://camilaroquedelima.com.br) | Online | Psychology | Calm portrait, registration above the name, two actions on the phone | The person is the title: registration, name, how sessions happen, then the action | hero; warm looks | Partly. The name hero (`packages/templates/src/v12/lib/hero-compact.ts`) makes the name the title and has no tags; the registration only has a place in `RichFacts.astro` ("Sobre") and the footer |
| [Flaviana Teixeira](https://flavianafisiopelvica.com.br) | Belo Horizonte | Pelvic physiotherapy | Editorial serif, one clay accent, a sensitive subject treated without shock. On the phone the button is below the first screen | "Do you recognize this?": a numbered list of situations, then what happens at the first visit, with consent stated | new section, como-funciona | No. `ServicosList.astro` lists services, not situations |
| [Clínica Meg Martins](https://fisioterapiaembh.com.br/tratamentos/gestacao/) (one treatment page) | Belo Horizonte | Pelvic physiotherapy | Plum instead of light blue; action and three calm facts on the phone | One treatment per page: what it is, for whom, the steps, the first visit, with a row of links to each part | page, page navigation | Partly. `page-recipes.ts` has a services page, not one page per service |
| [Angelo Bannack](https://angelo.med.br) | Curitiba | Family doctor | Says who he sees, where and how to pay. A cookie box covers part of the first phone screen | One strip with address, contact, hours and plans or private care; a dated absence notice with where to go in an emergency; a dated photo of the real office | hero, contato | No. No plan, payment or notice field in `packages/schema/src/v1.2/form.ts` |
| [Family Tree](https://familytreeodontologia.com.br/odontopediatria/primeira-consulta/) (first visit page) | São Paulo | Children's dentistry | Every worry of a parent gets a place. A cookie box covers the phone screen's lower half | A whole page for the first visit: how long, what is included, how to prepare the child, who will be there | como-funciona page | Partly. Steps exist (`ComoFuncionaSteps.astro`); no "how to prepare" list and no page of its own |
| [Eyes & Smiles](https://eyesandsmilesdentalpractice.com/nervous-patients/) (nervous patients page) | London | Dentistry | Starts from the visitor's fear. Cookie and chat boxes cover part of the phone screen | Promise how people are treated, never the result: pause at any time, plain words, a first visit that is only a talk | new section; warm looks | No. `diferenciais` could hold it, but nothing asks the client for these commitments |
| [Plim Plim](https://www.plimplimsaude.com.br) | Goiânia | Children's clinic: speech therapy, psychology, physiotherapy and others | Clear, playful and strong with no photo at all | The hero's picture is a card with specialties, hours, district and whether it takes plans; one soft tone per card | hero, servicos; bold and warm looks | Partly. `HeroBento.astro` is close, but not offered to `health` (`variants.ts`) |
| [Espaço Saúde Dom Pedro](https://www.espacosaudedompedro.com.br) | Manaus | Physiotherapy | Action first and a complete page made of ordinary photos | The street front as the main photo, then the empty rooms: nobody being treated is needed | hero, galeria | Partly. The variants take any photo; nothing asks for these |
| [Catus](https://www.catusmedicinafelina.com.br) | Fortaleza | Vet, cats only | Black and yellow, seen at once. A cookie bar covers the buttons on the phone | One clear limit ("only cats") explains the whole place: waiting room, noise, smell | sobre; bold looks | Partly. Type and color exist; no field for whom the place is for |
| [Kaya](https://kayamedicinafelina.com.br) | Paranavaí | Vet, cats only | Deep green, peach and brown, with a large logo. On the phone the main button is just below the first screen | Half the hero is a solid color field that stays solid through the next section, joining the two | hero, rhythm; elegant looks | No. The hero always takes the base tone (`HeroSplit.astro`); `rhythm.ts` starts after it |

## New principles for this family

Most useful first. The "photo" line says what happens when the photo is weak or missing.

1. **The first visit as the center of the page.** What to bring, what happens, how long it takes, what comes after. It answers the main fear without promising a result.
   - From: Helen Pereira, Family Tree, Flaviana Teixeira, Eyes & Smiles. Needs: a `como-funciona` variant with three parts (before, during, after) and optional form questions (length, what to bring). An empty field shows nothing.
   - Photo: not needed.
2. **Appointment card opening.** The first screen has a card with what is treated, district, hours, in person or online, and private care or plans. For a direction with no photo.
   - From: Plim Plim, Angelo Bannack, Ancore. Needs: a new hero variant, or `hero-bento` opened to `health` with these facts. Close to food's principle 5 ("visit card opening"), with health facts in place of the photo.
   - Photo: this is its best case without one.
3. **The professional as the title.** Portrait, name, role and registration read as one line of facts, in quiet type. No seal, check mark or badge beside the number.
   - From: Camila Roque de Lima, Seven Studio, Flaviana Teixeira. Needs: the registration as an optional hero fact (the name hero shows no tags today, `hero-compact.ts`) and a small name card for "Sobre". The footer keeps it in every case.
   - Photo: name in large type, or the monogram. Never a stock person.
4. **Colors that do not say "clinic".** Wine, plum, forest green with peach, black with yellow, sand with slate. The three directions should not all be cream or light blue.
   - From: Seven Studio, Meg Martins, Kaya, Catus, La Posture. Needs: a rule more than new palettes: `acolhedor`, the health default (`packages/engine/src/personality.ts`), only has light cream recipes (`palette.ts`), so the other two directions could be a deep color and a near-white one with strong type. The client's own colors stay under the E59 rules.
   - Photo: works without any.
5. **"Do you recognize this?"** A quiet list of everyday situations that lead someone to look for help, ending in one action.
   - From: Flaviana Teixeira, Principia. Needs: a new section or a `servicos` arrangement, with situations written or confirmed by the client. It names situations, never a diagnosis, and never says what will improve.
   - Photo: not used.
6. **Practical strip: plans, private care, receipt.** One line or small table: private, which plans, receipt for a refund request, online or not.
   - From: Angelo Bannack, Plim Plim, Family Tree, Helen Pereira. Needs: new optional form fields and a place in `contato`. Plan names in our own type, no third-party logos. Without an answer, nothing is said, not even "consult us".
   - Photo: not used.
7. **In person and online, side by side.** Two columns with what is equal and what changes, each with its own WhatsApp message.
   - From: Helen Pereira. Needs: a two-column comparison block and a field for the ways of service. On the phone it can stay a small table or turn into two cards.
   - Photo: not used.
8. **Short answer first.** Each question gets one or two words in bold ("No, at most two"), then the detail.
   - From: Principia. Needs: a `faq` or `diferenciais` variant with an optional short answer.
   - Photo: not used.
9. **Commitments of care.** Three or four things the place really does: explains before starting, stops when asked, asks for consent, same professional every time.
   - From: Eyes & Smiles, Flaviana Teixeira, Principia. Needs: a form question with options the client confirms. The AI must not add one on its own.
   - Photo: not used.
10. **The empty place as proof.** Street front, reception, the room ready, tools at rest. Nobody being treated.
    - From: Dom Pedro, Principia, La Posture. Needs: photo tips for this family in the form, and a gallery with a short label per room. Repeats automotive's principle 9 (`automotive.md`) for the street front; the rooms are new.
    - Photo: with weak photos, keep them small; with none, the gallery leaves the page as today.
11. **Color field that crosses sections.** The solid half of the hero continues into the next section, so the page opens in large blocks and not in stripes.
    - From: Kaya. Needs: a hero with its own tone and a rhythm that starts in the hero.
    - Photo: the color field is the picture.
12. **Dated absence notice.** Holiday dates and where to go in an emergency, in one line at the top.
    - From: Angelo Bannack. Repeats food's principle 9 ("dated notice"). New for health: a fixed line saying the clinic does not handle emergencies, only if the client asks for it.
    - Photo: not used.

### Three directions that would differ in kind

An example from the principles above, not a decision:

- **The person:** portrait or name as the title, serif, light ground (3, 5).
- **The appointment:** no photo, a card of facts and the first visit explained, strong sans type (1, 2, 7).
- **The place:** deep color block and the empty room or street front (4, 10, 11).

## What not to take

- Stars, review counts, seals, patient reviews and photos of people in treatment or of children appear in several sites here, passed ones included. None is a principle to take.
- Headlines about relieving pain or recovering quality of life are close to a promise of result. Describe the service instead.
- Several sites put text over a photo. Our rule stays: no text on a photo without a computed darkening.
- Advertising rules of each health council still need the legal check already pending in `docs/categories.md`.

## Discarded

This repository is public, so the businesses are counted by reason and not named. Each site is counted once, by its main reason.

- Depends on what our health rules forbid (promised result, "the best", sample or patient reviews in psychology, before-and-after): 9
- No clear offer or action on the first phone screen: 12
- Cut, overlapped or hard to read on the phone: 10
- Covered by a popup, cookie box or notice, with too little left to judge: 8
- Layout, type or photos below the bar: 15
- Decent, but with stock photos or nothing the chosen ones do not show: 6

## Limits

- **Sub-niches seen:** Pilates, physiotherapy, pelvic physiotherapy, nutrition, psychology, family medicine, dentistry (children and adults), a children's clinic with speech therapy, and cat vets. No adult dentist in Brazil passed. No acupuncture, personal trainer or stand-alone speech therapy site passed either.
- **Sample:** found by search. Pilates and cat clinics are over-represented because many have their own sites; dentists and doctors appear mostly in directories. Only one foreign site passed.
- **Overlays:** nothing was clicked, so Family Tree, Eyes & Smiles, Angelo Bannack and Catus were judged by what was visible around their boxes.
- **Footers:** long pages were cut, so whether each site shows the registration in its footer was not checked.
- **Claims not checked:** registrations, plans and hours shown by the sites were not verified.
- **Still images only:** menus, motion and links were not judged.
- **"Passed" is a judgment, not a result:** we have no conversion data for any of these sites.
