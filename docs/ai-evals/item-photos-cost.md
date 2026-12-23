# Cost of item photos (E59 PR 4, 2026-12-22)

The cap is 24 photos on items per site, besides the 12 general ones (`PHOTO_LIMITS` in `packages/schema/src/v1.2/photo-places.ts`, read by `config/limits.ts`). Measured before choosing it, with synthetic photos (textured noise, the heavy case), on this repository's build container; production times differ.

| | 24 item photos at 1200 px | the same at 2000 px |
|---|---|---|
| Upload per photo | 205 KB | 572 KB |
| Cleaned per photo | 181 KB, 0.25 s | 499 KB, 0.6 s |
| Stored in Supabase (cleaned) | about 4.3 MB | about 11.7 MB |

The browser therefore shrinks an item's photo to 1200 px (`ITEM_MAX_SIDE`): a card never shows it wider.

| A site whose menu page has 24 items | Without photos | 24 photos |
|---|---|---|
| `astro build` | 1.5 s | 16.7 s |
| Built site (AVIF, WebP and JPEG in every width) | 0.65 MB | 13.6 MB |
| Menu page on a phone (412 px, 4x CPU, 150 ms, 1.6 Mbps), first load | 191 KB, LCP 1.2 s, CLS 0 | 393 KB, LCP 2.1 s, CLS 0 |
| The same page, scrolled to the end | 192 KB | 1.3 MB |

LCP stays under the 2.5 s mark. Photos below the first screen are lazy, so a visitor who does not scroll does not pay for them.

## Prices (official pages, checked on 2026-12-22, USD)

- **Supabase Storage:** 1 GB included on Free, 100 GB on Pro, then $0.0213 per GB per month (supabase.com/docs/guides/storage/pricing). About 4.3 MB per full site: more than 200 such sites on Free, more than 20,000 on Pro.
- **R2:** 10 GB per month free, then $0.015 per GB per month (developers.cloudflare.com/r2/pricing). 13.6 MB per published version: about 730 versions in the free tier, $0.0002 per version per month after it.
- **Trigger.dev:** jobs run on `medium-2x` (2 vCPU, 4 GB; trigger.dev/pricing for its price per second, which was not recorded here: to verify). 24 photos add about 21 s to a build (6 s cleaning, 15 s building). At the published price of `medium-1x`, $0.000085 per second, that is $0.002; `medium-2x` costs more per second, so take it as a floor.
- **AI:** nothing. Item photos are not sent to the art director and do not change the photo evidence.
