# Third-party licenses

Notices for third-party work that the BrotaSites platform uses or draws on. npm dependencies keep their own license files in `node_modules`; this file covers what is not installed as a package.

## React Bits

React Bits (https://reactbits.dev, https://github.com/DavidHDev/react-bits) is used on the BrotaSites platform in two ways.

Files adapted from React Bits (their code, ported to TypeScript and changed), each with a header comment naming the component:

- `apps/platform/src/components/site/side-rays.tsx`: SideRays (the morning light behind the sign-in page; on the home page until 2026-11-05).
- `apps/platform/src/components/site/vine-trail.tsx`: the vine that follows the cursor grew from Ribbons; since E31 it is a 2D canvas rewrite, kept on this list because it descends from that code.

Effects designed after React Bits components, written from scratch in CSS and our own components, with no React Bits code and no added dependency: SplitText (the titles and, since E31, the hero title), AnimatedContent, ScrollExpand, SpecularButton, BorderGlow, StaggeredMenu (the home page animations) and Click Spark (`click-sparks.tsx`, E31).

When React Bits code is copied or adapted, list the file above and keep this notice with it.

Rules for this project:

- React Bits code may only be used on the BrotaSites platform itself (marketing site, form, dashboard). Never in `packages/templates`, `packages/generator`, the generated sites or the static export delivered to clients, because the license forbids redistributing the components.
- Do not install GSAP to run React Bits components without checking its license first: GSAP is not MIT. Its "Standard No Charge" license (https://gsap.com/standard-license) restricts use in no-code tools that compete with Webflow.

License of React Bits, as published in its repository (`LICENSE.md`):

```
MIT + Commons Clause License Condition v1.0

Copyright (c) 2026 David Haz

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, and distribute the Software **as part of an application, website, or product**, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

## Commons Clause Restriction

You may use this Software, including for any commercial purpose, **so long as you do not sell, sublicense, or redistribute the components themselves-whether alone, in a bundle, or as a ported version.**

The same restriction covers the React Bits tools (Background Studio, Texture Lab, Shape Magic, Center Stage, Sound Lab and any tools added later) and the sounds in the sound library. **You may not sell, sublicense, or redistribute the tools or the sounds themselves, or offer the tools or a substantially similar copy of them as a hosted service-whether alone, in a bundle, or as a ported version.**

What you make with the tools is yours to use. You can use exported code, images, videos, and audio files in any personal or commercial application, website, or product, including paid ones. **You may not sell or redistribute the exports on their own, either individually or as the product itself, such as a sound, texture, background, or template pack.**

## No Warranty

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Lucide icons

The service icons added in E63 (`packages/schema/src/icons.ts`, the group marked "From Lucide") are copied from `lucide-react` 1.57.0 (https://lucide.dev), checked in the package's `LICENSE` on 2026-12-24. Lucide is under the ISC License; `music` and `shopping-bag` come from the Feather project, under the MIT License, Copyright (c) 2013-present Cole Bemis (https://github.com/feathericons/feather/blob/main/LICENSE).

```
ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
```

## Fonts of client sites

Client sites use these font families, hosted with each site as woff2 files (Latin subset). All are licensed under the SIL Open Font License 1.1 (https://openfontlicense.org), which allows using, embedding and redistributing them, including commercially, as long as the fonts are not sold by themselves and the license goes with them. Each family's license text is in `packages/catalog/fonts/<id>/OFL.txt` and must be copied into every site and every static export next to the font files (the generator does this from E5 on).

Licenses checked on 2026-10-27 (the ten families added on 2026-12-10, E56 PR 6a: in each package's OFL text, none with a Reserved Font Name on its own name; Lora was left out for that reason) in the Google Fonts repository (`github.com/google/fonts`, `ofl/<family>/METADATA.pb`: `license: "OFL"`). Files taken from the Fontsource npm packages 5.3.0 (`@fontsource-variable/<id>` or `@fontsource/<id>`), which repackage the Google Fonts binaries and ship the same OFL text.

| Family | Source repository | Copyright |
| --- | --- | --- |
| Fraunces | https://github.com/undercasetype/Fraunces | 2020 The Fraunces Project Authors |
| Instrument Serif | https://github.com/Instrument/instrument-serif | 2022 The Instrument Serif Project Authors |
| DM Serif Display | https://github.com/googlefonts/dm-fonts | 2014-2017 Adobe Systems Incorporated, with Reserved Font Name "Source"; 2019 Google LLC |
| Cormorant Garamond | https://github.com/CatharsisFonts/Cormorant | 2015 The Cormorant Project Authors |
| Young Serif | https://github.com/noirblancrouge/YoungSerif | 2023 The Young Serif Project Authors |
| Bricolage Grotesque | https://github.com/ateliertriay/bricolage | 2022 The Bricolage Grotesque Project Authors |
| Space Grotesk | https://github.com/floriankarsten/space-grotesk | 2020 The Space Grotesk Project Authors |
| Manrope | https://github.com/googlefonts/manrope | 2019 The Manrope Project Authors |
| DM Sans | https://github.com/googlefonts/dm-fonts | 2014 The DM Sans Project Authors |
| Fredoka | https://github.com/hafontia-zz/Fredoka-One | 2016 The Fredoka Project Authors |
| Baloo 2 | https://github.com/yanone/Baloo2-Variable | 2019 The Baloo 2 Project Authors |
| Caveat | https://github.com/googlefonts/caveat | 2014 The Caveat Project Authors |
| Kalam | https://github.com/itfoundry/kalam | 2014 Indian Type Foundry |
| Newsreader | https://github.com/productiontype/Newsreader | 2020 The Newsreader Project Authors |
| EB Garamond | https://github.com/octaviopardo/EBGaramond12 | 2017 The EB Garamond Project Authors |
| Bitter | https://github.com/solmatas/BitterPro | 2011 The Bitter Project Authors |
| Archivo | https://github.com/Omnibus-Type/Archivo | 2020 The Archivo Project Authors |
| Plus Jakarta Sans | https://github.com/tokotype/PlusJakartaSans | 2020 The Plus Jakarta Sans Project Authors |
| Outfit | https://github.com/Outfitio/Outfit-Fonts | 2021 The Outfit Project Authors |
| Sora | https://github.com/sora-xor/sora-font | 2019 The Sora Project Authors |
| Syne | https://gitlab.com/bonjour-monde/fonderie/syne-typeface | 2019 The Syne Project Authors |
| Unbounded | https://github.com/googlefonts/unbounded | 2022 The Unbounded Project Authors |
| Nunito | https://github.com/googlefonts/nunito | 2014 The Nunito Project Authors |

Rules for this project:

- Keep `OFL.txt` next to the font files wherever they are shipped (sites and exports).
- Do not add fonts whose Reserved Font Name is their own name (Playfair Display, for example): the OFL treats a subset as a modified version, and a modified version may not use a reserved name. DM Serif Display reserves only "Source", which it does not use.
- Never sell the fonts by themselves.

## Public Suffix List

`apps/platform/src/lib/domains/public-suffixes.ts` holds the ICANN section of the Public Suffix List (https://publicsuffix.org/list/public_suffix_list.dat), generated by `apps/platform/scripts/public-suffixes.mjs` (E25). The list is licensed under the Mozilla Public License, version 2.0 (https://mozilla.org/MPL/2.0/). It is data used on the platform's server only, to find the registrable part of a host; it is not changed, and refreshing it means running the script on a newer copy of the list.

## The product's own skills

`packages/ai/skills/` (E64) was written by us, in our own words; no text, list or code was copied from another skill. The skills below were read on 2026-12-28 for their ideas only. What contradicts our rules was left out on purpose: testimonials, ratings and numbers to fill in, countdowns, Next.js, JavaScript and remote images.

| Skill read | License stated in the copy we have |
| --- | --- |
| impeccable | Apache 2.0 |
| marketing-skills (copywriting) | MIT |
| frontend-design | Points to a `LICENSE.txt` that did not come with it: treated as unlicensed |
| design-taste-frontend, antialgorithm, emil-design-eng, landing-page-guide-v2 | None stated: treated as unlicensed |

Before copying any text from another skill into this folder, its license has to be clear and registered here.

## Photos of the E64 prototype

`apps/jobs/prototype/` holds photos for two fictional businesses, used only by the prototype task and never on a client's site. They come from PD12M (Spawning, `huggingface.co/datasets/Spawning/PD12M`), a set of public domain and CC0 images; each one is marked CC0 1.0 there, with Wikimedia Commons as its origin. Resized to 1500 px. Checked on 2026-12-28.

| File | Image in PD12M |
| --- | --- |
| `cafe/cafe-coado.jpg` | `f9cc9d41-f9e0-55aa-98a4-ab05753db3ce.jpeg` |
| `cafe/graos-na-torra.jpg` | `06376d90-6145-52c3-927f-2dd62a3e1800.jpeg` |
| `cafe/croissants.jpg` | `d45d9cd0-14f0-5d98-be68-28055676ab6b.jpeg` |
| `cafe/cappuccino.jpg` | `bc5352b8-0d8d-5c0a-86c4-3b876a26ecc7.jpeg` |
| `cafe/cafe-gelado-com-creme.jpg` | `b67059b2-aea4-553d-81ee-98c6395a6d6b.jpeg` |
| `flores/buque-colorido.jpg` | `2366236e-1c4e-555b-ad8c-c27ec1f87735.jpeg` |
| `flores/rosas-cor-de-rosa.jpg` | `ece82cb4-932d-55d2-906a-f04b7f7b25f5.jpeg` |
| `flores/girassois.jpg` | `ad7d138c-d379-57d1-9636-5a1bff52399f.jpeg` |
| `flores/rosas-vermelhas.jpg` | `2ef10559-b44f-5259-8535-6e989c2ec563.jpeg` |

`packages/freeform` uses parse5 (MIT) and postcss (MIT).
