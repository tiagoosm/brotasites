# Design references: education

Date: 2026-12-24. Family: `education` (step E61). Real business sites only, no design galleries. Only principles are recorded, in our own words: no text, image, exact color or measure from any site is here.

| Count | Sites |
|---|---|
| Addresses tried | 84 |
| Opened and judged | 76 |
| Passed | 16 (all in Brazil) |
| Discarded | 60 |
| Blocked: `robots.txt` refuses us | 3 |
| Not a usable site (page not found, parked domain) | 2 |
| Did not load | 3 |

A site passed only when it did well on both conversion (clear offer, main action, first phone screen) and looks (type, color, space, photos).

## References

Widths seen: 1440 and 360 for every site, first screen and full page. Long pages were cut, so the end of some was not seen.

| Site | Place | Sub-niche | Why it passed | Principle | Serves | In the catalog already? |
|---|---|---|---|---|---|---|
| [PoA Aikikai](https://poaaikikai.com/) | Porto Alegre | Martial arts, adults | Gray photos, one red, one action; calm and exact | The empty training room is the hero; a card over its edge says when, where and how the first class works; one card per training day | hero, turmas; elegant and robust looks | Partly. `HeroFullbleed.astro` holds the photo; no card of class facts, no days |
| [Centro Cultural Sotaques](https://centroculturalsotaques.com.br/) | Rio de Janeiro | Dance | Flat bright color blocks and round heavy type; "start" and "see the timetable" side by side | A week grid of day by time with the level in each class, and a mark for a class still forming | turmas, hero; bold looks | No. No timetable block (`blocks.ts`); the `horarios` block reads opening hours only |
| [Forró de Copacabana](https://www.forrodecopacabana.com.br/turmas-aula-de-forro) | Rio de Janeiro | Dance | Purple, lime and cream; the offer is understood in seconds. A cookie box covers the button on the phone | Days, levels and times are the opening itself; two class cards say who each is for and where to start when in doubt; price by times per week | hero, turmas, precos; bold looks | No for the hero. Partly for prices (`tabela-precos`) |
| [oficinalab](https://www.oficinalab.com.br/curso.php?cod=94) | São Paulo | Woodworking course | White page and plain type; the finished piece does the selling | The photo shows what the student makes; dated classes with places left or full; programme day by day | servicos, turmas; modern looks | Partly. `linha-do-tempo` fits the programme; no dates or places |
| [FM Sport](https://escoladefutebolfmsport.com/) | Porto Alegre and Gravataí | Football school | Navy, orange and cream with condensed type; the parent knows what to do next. A bar covers the second button on the phone | Find the class by year of birth; first class to enrolment in three steps; says what to write in the message | turmas, como-funciona; robust looks | Partly. `ComoFuncionaSteps.astro` holds the steps; no age field |
| [The Club](https://theclubbeachtennis.com.br/) | Brasília | Beach tennis | Peach, navy and orange; trial class and WhatsApp on the first phone screen. The logo bar is too tall on a computer | The hero mosaic mixes play and place (court, sign, tables); questions a beginner has, such as bringing a racket | hero, faq; warm and modern looks | Partly. `HeroBento.astro` is offered to this family, with one photo only |
| [Catavento](https://www.ciacatavento.com.br/escola) | Goiânia | Circus school | Deep red and cream with a narrow serif, far from both the kids and the gym look. The hero is a video; a still would do | Age is the first line of each class; the trial class is explained step by step; one opening line removes the fear of not being fit | servicos, como-funciona, faq; elegant looks | Partly. `ServicosList.astro` and `FaqSplit.astro` are close; no age field |
| [Rokaz](https://rokaz.com.br/) | Belo Horizonte | Climbing gym | One strong action, condensed type on green-black, then light sections. It has two units and a larger budget | Doors by experience: never tried, already do it, celebrating; the first visit says what is included | hero, servicos; robust looks | No. Services have no "for whom" |
| [Desenhe](https://www.desenhe.com.br/) | Curitiba | Drawing school | The street front as the hero, typewriter-like type, orange on brown-black. Round buttons cover the second action on the phone | Courses as a list of large names; rooms shown empty with short captions; a dated holiday course beside the hero | hero, servicos, galeria; bold looks | Partly. `ServicosList.astro` and `HeroImmersive.astro`; no dated item |
| [Imago](https://www.imago.art/) | Pindamonhangaba | Arts and design courses | Huge stacked title, clear trial class on the phone | Courses grouped by area, each area with its own color; short tags say what is studied | hero, servicos; bold looks | Partly. `HeroPoster.astro` for the type; no color per group (see `food.md`), no groups on the home page |
| [Estúdio AR](https://estudioardf.com.br/) | Brasília | Small gym | A dark opening that turns to cream; warm yellow and orange | Rooms and equipment stand for each class; every class says in which unit it happens and how many share a teacher | servicos, galeria; robust looks | Partly. `dark-to-light` (`rhythm.ts`); no class size or unit field |
| [Langdom](https://langdom.com.br/) | Vera Cruz, RS | Languages | Four practical facts right under the hero; WhatsApp and call always at hand | Morning, afternoon and evening as cards with the weekdays marked; courses by goal | hero, turmas | Partly. `hero-compact.ts` has tags for place, year and hours only |
| [Up Idiomas](https://www.upidiomastorres.com.br/) | Torres, RS | Languages | The street and a tree in bloom, with no face, tell where the school is | Each language has its own trial class link | hero, servicos; warm and modern looks | Partly. `ServiceOrder.astro` does it only for food and retail |
| [Passos do Saber](https://passosdosaber.com.br/) | Parauapebas, PA | Tutoring | Speaks of the parent's day, not of method; a fixed button on the phone | A ruled sheet with the list of what happens in each class; steps drawn as rising stairs; rooms with captions | como-funciona, diferenciais; warm looks | Partly. `grid-lines` (`patterns.ts`) is close to the paper; `ComoFuncionaPath.astro` to the stairs |
| [Cantinho Mágico](https://cantinhomagicobh.com.br/) | Belo Horizonte | Nursery | The painted gate as the hero; cream with one red | A table of group and age, then the three shifts; photos of hands and books, not faces; the action is a visit | hero, turmas, galeria; warm looks | No for the table. Partly for the hero (`HeroSplit.astro`) |
| [Villa Baby & Kids](https://villababykids.com.br/) | Belo Horizonte | Nursery | Olive, orange and cream; visit button at once on the phone. A weak pass: rotating title, quiz, ratings and pictures that look generated are not principles | A line of ages organises the groups, each with its aim and a visit link | turmas; warm looks | Partly. `linha-do-tempo` has a title and a text, no age and no link |

## New principles for this family

Most useful first. The "photo" line says what happens when the photo is weak or missing.

1. **Timetable opening.** The days, times and levels are the first screen or come right after it: a week grid on a computer, one card per day on the phone. The first question of a student is "is there a class I can attend?".
   - From: Forró de Copacabana, PoA Aikikai, Sotaques; Langdom does it by shift. Needs: a class slot in the schema (class, days, start time, level or age, teacher optional) and a `turmas` block. Today `coursesContentSchema` (`pages.ts`) keeps the schedule as one short free text, and `page-recipes.ts` joins it to the description. Then a type-led hero that shows up to three classes.
   - Photo: none needed. No other hero in the catalog is built on data, so this is the best candidate for a direction that differs in structure.
2. **Find your class.** The visitor starts from age, year of birth or level and lands on the right class. A last line says where to start when in doubt.
   - From: FM Sport, Cantinho Mágico, Villa Baby, Catavento, Forró de Copacabana, Rokaz. Needs: optional "age" and "level" fields per class and two recipes: an age line (nursery, sports) and doors by experience (adults). Year of birth ages badly on a static page, so prefer the age.
   - Photo: works without any. A class with no age stays a normal card.
3. **The first class, explained.** What to wear or bring, how long it takes, what happens, what comes next.
   - From: PoA Aikikai, FM Sport, The Club, Catavento, Rokaz. Needs: a category version of `como-funciona`, asked in the form, plus a ready WhatsApp message with age, level and preferred time. "Free" appears only when the client says so. The ready message extends "What to send us" in `beauty.md` and "What to send for a quote" in `automotive.md`.
   - Photo: not used.
4. **The place without people.** The empty room, the gate, the street front or the equipment is the main photo.
   - From: PoA Aikikai, Cantinho Mágico, Estúdio AR, Up Idiomas, Desenhe. It extends "The shop front as a landmark" in `automotive.md`: here it also solves the photos of minors. Needs: a hint in the photo step ("a sala vazia, a fachada, os materiais") and captions with the name of the room.
   - Photo: an ordinary one is enough when the room is tidy and lit. A dark one can go to gray. Without any, use principle 1.
5. **Looks that do not say "kids" or "gym".** Gray photos with one red (PoA Aikikai); purple, lime and cream (Forró de Copacabana); deep red and a narrow serif (Catavento); a white workshop (oficinalab); peach and navy (The Club).
   - In `personality.ts` this family starts at `acolhedor`, and only martial arts, sports school, swimming and gym have a profile. For music, dance, languages, tutoring, courses, exam prep and nursery, with no feeling chosen, the first two directions both start at `acolhedor`.
   - Needs: profiles for those categories in `categoryProfiles`, for example dance `ousado`, `elegante`, `moderno`; courses `moderno`, `robusto`, `elegante`. It is the cheapest change here. It repeats, for this family, "Three directions of a different kind" (`automotive.md`) and the profiles in `beauty.md`. Client colors stay under the E59 rules.
   - Photo: works without any.
6. **What you will make.** The result of the course is the photo: the stool, the drawing, the dress.
   - From: oficinalab; Imago in part. Needs: a photo hint and an optional "you take home" line per course. For courses with a visible product only; never a promised job, grade or income.
   - Photo: when there is no finished piece, show tools and materials. If those are weak too, the course is a large name in a list (Desenhe).
7. **Facts strip under the hero.** Three or four practical facts: days, neighborhood, class size, first step.
   - From: Langdom, PoA Aikikai, Estúdio AR. Needs: more fact types in `hero-compact.ts` or `RichFacts.astro`, which have place, year, hours and registration. Only what the client gave.
   - Photo: not used.
8. **Inside a class.** A checked list of what happens in every class, or the programme by day.
   - From: Passos do Saber, oficinalab. Needs: a recipe with `lista` or `linha-do-tempo`. Close to "The day step by step" in `beauty.md`; new here is that it shows the routine, not the visit.
   - Photo: not used. A ruled-paper ground can carry it, in tutoring only and once per page, to stay away from the school cliché.
9. **Hands, not faces.** Photos of hands, notebooks, instruments and backs.
   - From: Cantinho Mágico. Needs: a hint in the photo step. A crop does not replace the consent: any photo that shows a minor still goes through the question in the form and the `minor-photo` gate (`gates.ts`).
   - Photo: with none, principle 4.
10. **Dated classes with their state.** Start date, hours, and open, last places, full or waiting list.
    - From: oficinalab; Sotaques marks classes still forming. Needs: a start date and a state per class, set by the client. It extends "Dated notice" in `food.md` and has the same problem: the site is static, so a past date must hide itself, and "last places" must be true.
    - Photo: not used.
11. **Price by times per week.** Once, twice or free access, beside the price of one class.
    - From: Forró de Copacabana. Close to "One service, several lengths" in `beauty.md`; the same recipe can serve both.
    - Photo: not used.

Repeated from the other families, so not new:

- **Fixed bar on the phone** (`food.md`): Langdom with two actions, FM Sport and Passos do Saber with one. On FM Sport and Desenhe a floating button covers an action.
- **Color as an index** (`food.md`): Imago by area of study.
- **A question per item** (`automotive.md`, `beauty.md`): Up Idiomas by language, Passos do Saber by unit, Catavento by class.

Rules for all of them:

- Photos: every principle above works without a child's face. Several references show children; we take nothing from those photos.
- Several sites show ratings, numbers of students, years or awards. None of that is a principle to take. Such facts appear only when the client gives them, and there are no approval rates or guaranteed results.
- No form, booking, countdown, quiz or map: the action is a WhatsApp message.

## Discarded

This repository is public, so the businesses are counted by reason and not named. Each one is counted once, by its main reason.

- Page cut, shrunk, overlapping or blank, mostly on the phone: 20
- Layout, type or contrast below the bar, or sound but too close to the usual school or gym look to teach anything: 17
- No clear labelled action on the first phone screen: 14
- Covered by a popup or a cookie box: 8
- Sells with a countdown and a wall of ratings: 1

## Limits

- **How sites were found:** by web search, with no guessed addresses. The search favors schools whose pages are written for search engines, so good sites of very small schools may be missing.
- **Missing sub-niches:** no music school, swimming school or exam prep passed. At least five music sites and two swimming sites were judged; no site only for exam prep was found. For music, principles 2, 4 and 9 are the closest guide.
- **Place:** twelve of the 16 are in the South and Southeast, three in the Central-West, one in the North, none in the Northeast.
- **Timetable on the phone:** the page of Sotaques was cut before it, so the phone version of the week grid is our proposal, based on the day cards of PoA Aikikai.
- **Photos:** we cannot tell which are the school's own; some look bought or generated.
- **Season:** seen at the end of December, so banners for holiday courses may be more common than in the rest of the year.
- **Still images only:** nothing was clicked. Messages, menus and motion were not tested. Most discarded sites were judged on the first screen alone, and only one page per site was opened.
- **"Passed" is a judgment, not a result:** we have no conversion data for any of these sites.
