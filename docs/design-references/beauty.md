# Design references: beauty

Date: 2026-12-24. Family: `beauty` (step E61). Real business sites only, no design galleries. Only principles are recorded, in our own words: no text, image, exact color or measure from any site is here.

| Count | Sites |
|---|---|
| Addresses tried (all found by search, none guessed) | 78 |
| Opened and judged | 66 |
| Passed | 18 (12 in Brazil, 6 abroad) |
| Discarded | 48 |
| Blocked: `robots.txt` refuses us (3), access denied (1) | 4 |
| Did not load (cause not established) | 8 |

A site passed only when it did well on both conversion (clear offer, main action, first phone screen) and looks (type, color, space, photos). Nine sub-niches passed: tattoo, piercing, braids, curly hair, hair salon, barber, nails, massage, bridal make-up.

## References

Widths seen: 1440 and 360 for every site, first screen and full page (long pages were cut at about 6,000 px on desktop and 5,200 px on the phone). Libertà, Hive and Jano were judged on the page linked.

| Site | Place | Sub-niche | Why it passed | Principle | Serves | In the catalog already? |
|---|---|---|---|---|---|---|
| [Marina Monaco](https://marinamonaco.com.br/tattoo/) | São Paulo | Fine line tattoo | Quote button first on the phone; olive and brown, and photos that share a light, low-color look | Says which facts to send for a quote, right above the WhatsApp button; short guides for before and after the session | como-funciona, faq; acolhedor | Partly. `ComoFuncionaSteps.astro` shows steps; the button opens an empty chat (`v12/lib/links.ts`) |
| [Nyjuliabraids](https://www.nyjuliabraids.com.br) | Campinas | Braids | Strong plain type, clear action, honest client photos. The hero photo is the weakest one | The service is chosen by its photo: style, starting price and time sit under each one | servicos; moderno | Partly. `ItemFrame.astro` puts a photo on an item, small or equal in size; no time field |
| [Floreal](https://www.florealsalon.com.br) | São Paulo | Curly hair | One vivid color on near-black, one large button; hair is the subject | Work shown from behind, named by hair texture; team strip with what each person does | galeria, equipe; ousado, elegante | Partly. `page-recipes.ts` draws the team on its page; the gallery shows no visible names |
| [Amme](https://ammeesmalteria.com.br) | Brasília | Nails | Two saturated colors carry the whole page; a booking button on each service | Two opposite brand colors, one for bands and one for buttons, instead of pale neutrals | color; ousado, acolhedor | Partly. `brand-treatments.ts` can do it with two client colors |
| [Aurea](https://aureaclinicspa.com/massagens.html) | Curitiba | Massage | Calm, easy to compare; the photos look like stock | Each massage lists its session lengths, each with its price | servicos, catalog page; elegante | No. One price text per item (`v1.3/pages.ts`) |
| [Nails Deborah](https://nailsbydeborah.com.br) | Curitiba | Nails at home | Personal and tidy. A cookie box covers part of the phone screen; the round WhatsApp button stays visible | The condition sits under the name in the price list (area served, days since the last visit) | servicos; elegante | Partly. `ServicosMenu.astro` has the leader and a description, not grouped conditions |
| [Aline Silva Nails](https://studioalinenails.com.br) | São José | Nails | Title, action and photo fit the first phone screen; time and price on every card. Usual cream and pink colors | Gallery photos have plain captions, and a photo that is not the studio's work says so | galeria, servicos | No. `GaleriaGrid.astro` uses the description only as alt text |
| [Carol Nascimento](https://carolnascimentomakeup.com.br) | São Paulo | Bridal make-up | Quiet and well spaced; portfolio photos in uneven sizes | The service is told as a day: trial, arrival, make-up, dress, entrance | como-funciona; elegante | Partly. `ComoFuncionaPath.astro` has the path, with numbers, not moments |
| [Bankai](https://bankaitattoo.com.br) | São Paulo | Tattoo | One-tap WhatsApp and directions; the usual black and gold saved by its type | One word of the title in a very different face from the trade's own tradition | hero; robusto, ousado | No. The highlighted word changes color, italics or underline (`HeroPoster.astro`) |
| [Libertà](https://www.libertasp.com) | São Paulo | Piercing and jewelry | White, sharp, one jewel at a time. The bar covers the second button on the phone | The object replaces the before-and-after: what the client will wear, on an even ground | hero, catalog page; moderno | Partly. `HeroSplit.astro` is close; no even ground (food, principle 4) |
| [Barbearia Clip](https://barbeariaclip.com.br) | Belo Horizonte | Barber, two shops | Heavy type, one orange, action first | A price list with one column per shop, and prices larger than the names | servicos, catalog page; robusto | No. `tabela-precos` has one price per row (`docs/blocks.md`) |
| [CAB](https://www.cabtudo.com.br) | São Paulo | Salon with a bar and a shop | Its real terrace first, and strong navy, rust and green | Full blocks of color, one per part of the business, beside a photo of the same size | sobre, servicos; ousado | Partly. `rhythm.ts` colors whole sections in one brand tone. Repeats food's principle 8 |
| [Khan Barber](https://khanbarber.com) | Dublin | Barber | Team at the door, starting price, no booking needed, call and WhatsApp fixed at the bottom | A row of three or four key prices in very large figures, right after the hero | hero, servicos; robusto | No. Prices are small text in every `Servicos*` variant |
| [Hive](https://www.hivecommunitywellness.com/pricing) | Bozeman, United States | Massage (also acupuncture) | Navy, olive and bone; every price on one calm page. No action on the first phone screen, since it is the price page | One table per service, by session length, and the booking rules right after it | catalog page, faq; elegante, moderno | No. Same gap as Aurea |
| [Polite Society](https://www.politesocietyhairsalon.com) | Columbus, United States | Hair salon | Warm room photo, one action, peach, green and mint | The room is the hero, not a client's face; its colors become the palette | hero, color; acolhedor | Partly. `HeroImmersive.astro` takes the photo; the palette comes from the client's or logo colors first |
| [GreenHouse Studio](https://www.greenhousestudio.co.uk/nail-studio-hackney) | London | Nails, two studios | Cobalt, white and very wide type: nothing says "beauty salon". A moving notice covers part of the screen | Each artist has a photo, a role, a studio and the kind of work they like | equipe; moderno, ousado | Partly. `teamContentSchema` has role and bio, no action |
| [Clean Fade](https://cleanfade.co.uk) | Glasgow | Barber | Black-and-white photo and a single orange, action on it | One color appears only in actions, prices and one word, all else is gray | hero, color; robusto | Partly. `duotone` in `treatments.ts` tints the photo; no plain gray |
| [Jano](https://www.jan-o.com/services) | Glasgow | Barber | A list that answers price, time and how to book. A chat button covers part of the phone list | Two prices side by side (walk in or booked), time under the name, and a booking button per row | servicos, catalog page | No. Per-item buttons are for food and retail only (`v12/lib/rich.ts`) |

## New principles for this family

Most useful first. The "photo" line says what happens when the photo is weak or missing.

1. **Price board opening.** The first screen (or the band right after it) is three or four services with their prices in very large type, the hours and one action. It is a first screen of a different kind from photo and title, so it helps one of the 3 directions stand apart.
   - From: Khan Barber, Barbearia Clip, Jano. Needs: a hero variant or a `servicos` variant that opens the page. The client chooses the services; the figures come only from the form.
   - Photo: none needed. Without prices, the names alone take the large type.
2. **Choose by the look.** A grid of work photos where each one is a service, with its name, starting price and time below. The client points at a photo instead of learning technical names.
   - From: Nyjuliabraids, Libertà. Needs: a `servicos` variant with tall photos, one larger, and a time field. A finished look is shown alone, never beside a "before".
   - Photo: it needs good ones. With weak or missing photos the engine should offer principle 1 instead.
3. **One service, several lengths.** Session time and price in pairs inside the same item. Also covers two prices by condition (short or long hair, maintenance by days, walk in or booked).
   - From: Aurea, Hive, Jano, Barbearia Clip, Nails Deborah. Needs: optional price options per item (label and price) in the schema and the form, and a table block with more than one price. Today the only field is one text of 30 characters.
   - Photo: not used.
4. **What to send us.** A short list by the button with what the message should say: for a tattoo, place on the body, size and reference; for hair, length and current color; for a bride, date and city. The button opens WhatsApp with those lines ready to fill.
   - From: Marina Monaco, Bankai. Needs: a `como-funciona` recipe and a prepared text for the main WhatsApp link, by category. It replaces a form without being one.
   - Photo: not used.
5. **Choose the professional.** Photo, name, role and specialty, then one action: a WhatsApp message with that person's name.
   - From: GreenHouse Studio, Floreal. Needs: a booking link in the team recipe and a compact strip for the home page. The seen sites link to social profiles or nowhere; the booking action is our addition.
   - Photo: the frame already falls back to an icon or initial. A mix of portraits looks better in one shared gray tone.
6. **Book this service.** A small action on each service opens WhatsApp with its name.
   - From: Jano, Amme, Aurea, Nails Deborah. Needs: the owner's decision. E57 kept item buttons to food and retail because a haircut is booked, not ordered (`v12/lib/rich.ts`). With "Marcar" as the word, that reason may no longer hold for beauty.
   - Photo: not used.
7. **Colors that do not say "salon".** Cobalt with white; coral with deep green; navy with olive; peach with sage; lime on near-black; gray with one orange. Each uses one strong idea, not a pale base with a metallic accent.
   - From: GreenHouse Studio, Amme, Hive, Polite Society, Floreal, Clean Fade. Needs: beauty-specific starting colors when the client chose none, and personality profiles by category (barber, tattoo, nails). Today a beauty client who picks no feeling starts from `elegante`, barber and tattoo included: no beauty category has its own profile (`packages/engine/src/personality.ts`). Client colors keep the E59 rules.
   - Photo: color carries the page without any.
8. **Work shown without before-and-after.** Close crops of the finished work, from behind or without a face, in one light and on similar grounds, with a visible caption that names the technique. A picture that is not the business's own work is labeled as illustrative.
   - From: Floreal, Aline Silva Nails, Marina Monaco, Nyjuliabraids. Needs: a gallery variant with captions and an "illustrative" mark on images.
   - Photo: one repeated close crop helps ordinary phone photos; without any, the section leaves the page, as today.
9. **Gray place, true work.** Photos of the room, the tools and the team may go gray to look like a set. Photos of nails, hair color, make-up and tattoos keep their real color, because color is what is being sold.
   - From: Clean Fade, Floreal (team photos). Needs: a plain gray treatment and a rule by photo role; `duotone` today can apply to any photo.
   - Photo: this is mainly a rescue for weak ones.
10. **The day, step by step.** Steps carry a moment (weeks before, on arrival, before leaving), not a number.
    - From: Carol Nascimento. Needs: an optional moment label on `como-funciona` steps. Fits brides, spa days and long tattoo sessions.
    - Photo: not used.
11. **Care before and after.** Two or three short guides: how to arrive, what to avoid, how to care for it later.
    - From: Marina Monaco. Needs: a recipe over `faq`. The text must come from the client, because it can touch health; the AI only tidies it. No promise of healing or result.
    - Photo: not used; simple ornaments are enough.
12. **One word in the trade's own lettering.** A single title word in a contrasting face (blackletter for tattoo, for example), the rest plain.
    - From: Bankai. Needs: an open-license face with Portuguese accents and a rule to use it on one word only. Lowest priority.
    - Photo: not used; type becomes the image.

**Repeats of `food.md`** (more evidence, not new): fixed bar on the phone (food 6: Khan Barber, Libertà, Nyjuliabraids), color as an index (food 8: CAB), hours and address up front (food 5: Bankai, Khan Barber), one ground for all items (food 4: Libertà), dated notice (food 9: GreenHouse Studio, which also shows the harm of using a popup for it).

**Three directions, three kinds of opening.** For a beauty client, principle 1 (prices), principle 2 (work as the menu) and Polite Society's room photo would differ in structure, not only in color and type. This is a suggestion for the candidate list, not a decision.

Beauty rules for all of them: no generated before-and-after and no promised result. Several sites here show ratings, client counts, years, "best in town" claims or treatment benefits; none of that is a principle to take.

## Discarded

This repository is public, so the businesses are counted by reason and not named.

- Layout, type or contrast below the bar: 17
- No clear offer or action on the first phone screen: 9
- Correct, but the usual look of the trade (black and gold, or cream and pink) with nothing new: 8
- Covered by a popup, cookie box or chat: 7
- Page cut, unstyled or blank when seen: 6
- Illustrated before-and-after that suggests a result: 1

## Limits

- **How sites were found:** search returned mostly booking platforms and directories until those were excluded. What is left leans to businesses with recent sites; six of the 18 are in São Paulo, and none is in the North or Northeast.
- **Missing sub-niches:** no site for brows and lashes, facial and body treatments or hair removal passed. Several were judged and failed on looks or brought nothing new.
- **Booking:** some buttons lead to an outside booking app. We cannot use a booking widget; only the place and wording of the action were taken. Links were read in a few cases, not opened.
- **Photos:** some pictures look like stock or generated images. We cannot confirm that every photo shows the business's own work.
- **Choosing a professional:** the clearest price list by person we saw belongs to a site that broke on the phone, so it is not a reference.
- **Still images only:** nothing was clicked, so menus, carousels and motion were not judged. Lazy sections showed blank in some full pages (Nyjuliabraids on the phone).
- **Most discarded sites** were judged on the first screen alone, as the brief asks.
- **"Passed" is a judgment, not a result:** we have no conversion data for any of these sites.
