# E56 PR 6a: creative AI, the brief, continuous parameters, fonts and harmonies (design)

The owner's brief for PR 6 (`e56.md`): AI with freedom up to level 5, the catalog as support.
It has five parts:
1. a brief;
2. continuous parameters inside ranges (density, type scale, radius, asymmetry, ornaments, page
   and section order, motion intensity);
3. a wide list of OFL fonts and color harmonies, with contrast and color blindness checked by
   rule;
4. generated SVG pieces, with a sanitizer and a bank;
5. composition with the PR 4 blocks.

Every output goes through deterministic validation and the PR 3 gates; an invalid one falls back
to the safety composition. The minimum distance between sites of the same family and city still
holds. Prompts are versioned and the evaluator measures variety. The brief allows a split into 6a
and 6b. The owner set a standing rule to proceed without asking, so every call below is mine.

## Split (my call)

- **6a (this PR): parts 1, 2 and 3.** They change the tokens of a site, not its markup, so the
  risk is low and the gain shows on every site, including sites made by the engine alone.
- **6b: parts 4 and 5.** These are the SVG pieces (sanitizer, bank, retiring a piece from the
  panel, `docs/catalog-promotion.md`) and the AI composing sections from blocks. They need the
  vocabulary 6a adds, and they carry the security work (SVG), which deserves its own review.

## Intent

Today two sites with the same personality differ only in catalog picks: the same radii, the same
spacing and 9 font pairs. 6a gives the art director (and the engine, from the seed) a continuous
space inside safe ranges, so the three directions and neighboring sites feel designed rather
than drawn from a short list. It never trades away AA contrast, the CSP or the "no free code"
rule.

## Goals

1. **Brief (`brief` task).** One AI call before the directions returns a closed JSON object:
   - `concept` (one line, at most 160 characters, our own words, never shown to the client);
   - `tone` (1 to 3 words from a closed list);
   - `rhythm` (`calmo`, `equilibrado` or `vibrante`);
   - `highlight` (up to 3 of the site's sections);
   - `avoid` (up to 4 pitfalls from a closed list).

   The art director gets it as data. Without the AI, or when the brief fails twice, the engine
   writes a deterministic brief from the family and the client's feelings, so the directions call
   never waits on it. It is metered as `brief` with `AI_MODEL_BRIEF` (PR 1).
2. **Tuning (`identity.tuning`, optional).** All numbers are bounded and rounded to 2 decimals:
   - `density` 0.8 to 1.2: section spacing;
   - `display` 0.9 to 1.15: display and hero size;
   - `radius` 0 to 1.5: multiplies the shape's radii (pills stay pills);
   - `asymmetry` 0 to 1: offsets section heads on wide screens only;
   - `ornament` 0 to 1: pattern and ornament strength;
   - `motion` 0 to 1: distance and duration of the entrances (reduced motion still turns them
     off);
   - `sectionOrder`: the home's middle sections.

   Each personality has its own sub-range in the catalog (`tuningRanges`). An elegant site is
   never dense, and a vibrant one is never motionless. Values become CSS custom properties in
   `/assets/site.css`, which keeps the CSP and leaves no free CSS.
3. **Section order.** The order covers the middle sections, with fixed ends: hero first, then
   `cta-final`, then `contato` last. An order that names a fixed section is dropped. Sections it
   does not name follow it in their stored order, and unknown names are skipped. My call: be
   lenient, so the order survives the client switching sections on or off after approval. The
   templates read it through one helper, `orderedSections`, for 1.2 and 1.3 homes.
4. **Fonts.** The OFL list grows from 13 to about 23 families and from 9 to about 20 pairs:
   - files come from Fontsource on npm (the source the catalog already uses), Latin subset,
     woff2, served by the site;
   - every license is read, and families with a Reserved Font Name are left out, as today;
   - every family is added to `THIRD_PARTY_LICENSES.md`.
5. **Harmonies.** Each direction has one harmony, which sets the accent's hue against the
   primary: `analoga`, `complementar`, `triade`, `dividida` or `monocromatica`. Personalities
   weight them. The art director picks one per direction, and the engine draws one.
6. **Color blindness by rule.** After the AA floors, the palette is checked under simulated
   protanopia, deuteranopia and tritanopia (Viénot/Machado matrices in linear RGB). The check:
   - measures primary against accent, and primary against background, as OKLab distance;
   - requires at least 0.08 for primary against accent and at least 0.06 for primary against
     background;
   - when the check fails, moves the accent's lightness away from the primary, step by step,
     keeping 3:1 against the background;
   - when nothing passes, uses the text color as the accent (it always stands apart from the primary).

   Every palette that leaves `generatePalette` passes this check, and a test runs it over
   thousands of seeds.
7. **Validation and fallback.**
   - The art director's schema sets the tuning bounds as JSON Schema numbers.
   - The engine then clamps the values to the personality's sub-range and checks the order.
   - An identity whose tuning is out of range is rejected like any other bad choice: retry
     once, then the engine alone.
   - The PR 3 gates run as before on the built site.
8. **Versioning and evaluation.**
   - `BRIEF_PROMPT_VERSION` is new and `ART_DIRECTOR_PROMPT_VERSION` is bumped.
   - The `common` playbook gets a "Brief and tuning" section.
   - `pnpm --filter @brotasites/ai eval` gains a simulated `variety` report: distinct font
     pairs, harmonies and the spread of each tuning value over the 34 businesses × 3
     directions. It is saved under `docs/ai-evals/`, before and after.

## Non-goals

- No SVG generation and no AI block composition (6b).
- No new page kinds and no change to page order (the nav follows the plan, PR 5a).
- No change to the minimum distance rule. Tuning is not in the fingerprint, because the distance
  stays a function of the catalog picks. My call: a site cannot pass the distance check through
  spacing alone.
- No change to the client's colour overrides after approval (AA only, as today).

## Anti-goals

- Any parameter reaching CSS as text other than a bounded number we format ourselves.
- A palette that loses AA or whose primary and accent merge for a colour-blind visitor.
- A stored 1.2 or 1.3 site that renders differently. `tuning` is optional, and absent means
  today's look exactly (every multiplier is 1, asymmetry 0, the stored order).

## Approaches considered

1. **Tuning as numeric fields in the identity, turned into CSS variables (chosen).** It is small
   and it is validated by Zod. Old sites keep working because the field is optional. It works for
   the engine too.
2. Tuning as new catalog ids (more radius and spacing steps). This keeps everything an enum, but
   the space stays coarse, which is the problem the brief names.
3. Letting the AI write CSS. This is ruled out: it is level 6, which is off.

## Decisions

- **Where the numbers become CSS.** `tokenVariables` in the catalog takes an optional `tuning`:
  - `--density`, `--asymmetry` and `--ornament-strength` are emitted as numbers;
  - the radius multiplier and `display` are applied to the existing variables with `calc()`;
  - `motion` scales `--anim-shift`, `--anim-enter` and `--anim-stagger`.

  `site.css` reads `--density` in the section padding and `--asymmetry` in the section head
  offset (from 900 px). Every default is 1 or 0, so an old site's CSS output stays the same
  except for those `var()` defaults.
- **Engine tuning.** It is drawn from the seed inside the personality's sub-range, so
  engine-only sites vary too. For an identity locked after approval, `tuning` is part of the
  identity and is locked with it (`requiredLocks` unchanged; tuning travels with the identity).
- **Redo.** A redo draws new tuning unless the fields it keeps say otherwise. "Outras fontes"
  (E41) works over the larger list.
- **Brief storage.** The brief is not stored in the config. It lives in the AI cache key and in
  the cost log only. Its only job is to steer the directions call.
- **Simulated mode.** The simulated model returns a fixed brief and tuning taken from the
  engine, so tests stay deterministic and free.

## Left to the builder

- The exact `tone` and `avoid` vocabularies, which should be short and in pt-BR.
- The per-personality sub-ranges.
- Which 10 fonts to add (they must have no RFN, and must include a variable weight axis where
  one exists).
- The CVD thresholds can be tuned, but only upwards.
