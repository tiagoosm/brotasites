# E58 PR 4: the footer in the logo's colors, in the site's fonts, on one spacing system

## Intent

The rich footer of E57 PR 4 reads as a separate piece: it ignores the logo's colors, its column
headings come in a third font, and the phone stacks the groups in desktop order. This PR makes it
part of the site. Published sites never change on their own: the color, order and spacing changes
only reach configs built from the form after this PR.

## What changes

1. **4a, logo colors.** A config with `brand.logo` and the new marker gets a footer in the logo
   header's colors (`--bg`, `--fg`, `--button-bg`, `--button-fg` of `LogoBrand.header`), so the
   logo sits on its own background and needs no tile. Text must keep 4.5:1 against that background
   and the button label 4.5:1 against the button; if either fails, the footer stays on the inverse
   tone (the old rule, with the tile). When the logo header is the site background, a top rule
   separates the footer from the last section.
2. **4b, one family of fonts.** Cause (measured read-only on 3 locally built sites, see
   `docs/art-direction.md`, "Footer"): `.footer-heading` used `var(--font-label)`, the handwriting
   label font of every pair (Caveat or Kalam), uppercase and tracked, while the rest of the footer
   is in the body font. The fix: column headings use `--font-body` in every rich footer (the
   E57 look otherwise unchanged) and `--font-heading`, heading weight and normal case, in the
   unified one. The font part applies to every rich footer, not only the new marker: it is a
   bug, not a design choice, and production has no published site (only 2 awaiting approval),
   so no live page changes. A new blocking check
   (`footer-font`, high) fails any visible footer text whose first font is neither the site's
   `--font-body` nor its `--font-heading`.
3. **4c, spacing and order.** One spacing scale for the footer (`--footer-space`, `--footer-gap`)
   instead of per-style margins; on the phone the groups come brand, contact, hours, pages, then
   the social icons (moved out of the brand block into their own group, which also is the reading
   order); the bottom bar keeps room for the floating WhatsApp button.

## Marker

`design.footer` becomes `"rich" | "unified"`. `formToSiteConfig13` writes `"unified"`; stored
`"rich"` configs keep the E57 layout and colors (only the heading font changes, item 2). Both
values draw `FooterRich.astro`; `"unified"` adds the class `footer-unified` and, with a passing
logo, `logo-footer`.

## Approaches considered

- *Change the rich footer for every config.* Rejected: stored configs would change layout and
  colors on the next rebuild.
- *A new component.* Rejected: two footers to keep in sync for the same content plan.
- *A marker value on the same component* (chosen): one content plan, the new look behind a class.

## Checks

- Unit: `logoBrand` (footer colors only for `"unified"`, fallback under 4.5:1, no tile with logo
  colors), `formToSiteConfig13` writes `"unified"`, `footerFontFindings`.
- Browser (reviewer e2e): the unified footer at 360, 768 and 1280 px with no overflow, cut text,
  touch target under 44 px, contrast or `footer-font` finding; the phone order; the footer bottom
  clear of the WhatsApp button; the old `"rich"` fixture now passes `footer-font`.

## Left to the builder

Exact spacing values, the rule color, test fixture details.
