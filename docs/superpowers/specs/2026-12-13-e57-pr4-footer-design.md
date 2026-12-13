# E57 PR 4: New footer (design)

Owner's brief (E57, PR 4): redesign the client sites' footer: an optional call band, a main
grid and a bottom bar; a brand column (logo or monogram under the PR 2 rules, a short phrase,
accessible social icons with 44 px targets, only for the networks given), navigation (the 1.3
site map), contact (WhatsApp, phone, email, address with "Como chegar"), compact hours; a
bottom bar with © name, professional registration when there is one, legal links and the
credit the project uses today. 3 to 4 footer styles chosen by the composition (classic
columns, centered, giant name, compact), responsive, one spacing system, the exact PR 1
colors. Research 8 to 10 references and record what each gave, copying none.

The owner's standing rule is to proceed without questions; every call below is mine.

## Intent

The footer is the last thing a visitor reads and, on a phone, where people go looking for the
address, the hours and how to call. Today it holds the mark, the registration, two text links
to social networks, the site map and ©. It should answer "how do I reach them, when are they
open, where are they" at a glance, look designed (not a template's afterthought), and vary
with the site's identity.

## Goals

- One new footer component with four styles: `columns`, `centered`, `giant`, `compact`.
- Brand column: the mark (PR 2 rules, including the footer tile), the business tagline when
  the client gave one (`business.tagline`, never invented or cut), Instagram and Facebook icons
  (the only networks in the schema, `social.ts`) as 44 × 44 px links named for screen readers
  ("Instagram de <nome>"), opening in a new tab.
- Navigation: the 1.3 site map when the site has more than one page.
- Contact: WhatsApp (wa.me), phone, email, the address and a "Como chegar" link, each only
  when the client gave it; the same helpers as the contact section (`links.ts`).
- Hours: compact rows (`hoursRows`), or the one-line summary for "24 horas" and "com hora
  marcada".
- Bottom bar: © year and name, "Registro profissional: <conselho> <número>" when present, and
  "Voltar ao topo".
- Call band: "Vamos conversar?" with the site's main contact button, only on a page that has no
  closing call (the `cta-final` section turned off), so a page never asks twice.
- Colors from the theme's tones (exact PR 1 colors): `columns`, `centered` and `giant` on the
  inverse tone; `compact` on the alternate tone. Spacing from the site's tokens only.

## Non-goals and anti-goals

- No change for 1.2 sites or stored 1.3 sites: the new footer needs the marker below.
- No new facts: nothing in the footer is written by the AI.
- No contact form, no map embed, no external request, no script.
- No legal links and no BrotaSites credit: client sites have no legal pages (the platform's
  legal texts are pending with a lawyer, and the sites collect no data, set no cookies and run
  no analytics), and the project uses no credit on client sites today (no watermark, decision of
  2026-10-25). The brief's "credit the project already uses" is therefore none. If the owner
  wants either, it is one line in the bottom bar.
- Anti-goal: a footer that repeats the page's call to action, a grey-on-grey low-contrast
  footer, or icons without names.

## Approaches considered

1. **A new component behind a marker (chosen).** `FooterRich.astro` draws the four styles;
   Home and SubPage use it when `design.footer === "rich"`, the old `Footer.astro` otherwise.
   Old sites stay byte for byte; the new one can be built freely.
2. Rewrite `Footer.astro` in place. Simpler, but every 1.2 and stored site would change on its
   next build, which E57 forbids.
3. A footer style in the identity, drawn by the engine and the art director. Gives the AI a
   say, but changes the identity shape, the distance measure, the prompts and the cache keys
   for a part of the page the client never chooses. Not worth it now.

## Decisions

- **Marker:** `design.footer: "rich"`, optional, schema 1.3 only (`design13Schema`), written by
  `formToSiteConfig13` with the compact hero marker. Without it, the old footer.
- **Style choice:** `footerStyle(identity)` in templates, deterministic: the personality gives
  two styles and the identity's seed picks one (`elegante`: centered or columns; `acolhedor`:
  columns or compact; `moderno`: giant or compact; `ousado`: giant or columns; `robusto`: giant
  or columns). Every style is reachable, the 3 directions of a round tend to differ, and the
  same identity always gets the same footer.
- **Layout:** a 12-column idea collapsed to CSS grid: brand wider, then nav, contact and hours;
  two columns on tablets; one on phones with the contact first after the brand. `centered`
  stacks everything centered with the social icons under the mark; `giant` is `columns` plus
  the name edge to edge, cut at the bottom (aria-hidden, as today); `compact` is one band:
  brand and social on one side, contact and hours summary inline, the site map as a row.
- **Social icons:** the shared icon set (`iconSvg` "instagram", "facebook"), never a new SVG.
- **Rhythm:** paddings and gaps from the site's spacing tokens; one radius family from the
  theme; link rows at least 44 px tall.

## Constraints

- CSP: no inline style attributes, no scripts. Static HTML only.
- Accessibility: AA contrast on the tone, `nav` with a label, headings for the columns (h2,
  visually small), touch targets of 44 px (the reviewer measures them), no text cut, no
  sideways overflow at 360, 768 and 1280 px.
- Weight: no new font, no image beyond the logo already shipped.
- Product copy in pt-BR; code and docs in English.

## Left to the builder

Exact sizes within the tokens, the column headings' wording ("Contato", "Horários", "Páginas"),
and how the compact style wraps on a phone.

## Done when

- Unit tests: `footerStyle` (deterministic, all four reachable), the footer's content plan
  (which columns appear for which facts; the band only without a closing call).
- A browser build test: four styles × phone and desktop with no overflow, cut text, touch
  target or contrast finding; social links named; the band rule; the old footer without the
  marker.
- Taste regression with no new grave problem; baseline updated with `--update` if the look
  moves, explained in the PR.
- `docs/art-direction.md` documents the footer; screenshots on phone and desktop; the PR lists
  the references and what each gave.
