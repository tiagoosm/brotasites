# Critique of the visual baseline (2026-12-10)

Design critique of the contact sheets in this folder, in the "Persuade" mode (a small business landing page whose job is to make a visitor call or message). Made with the `impeccable` skill's principles. Its scripts and the `critique` reference were not available in this environment, so this is a manual review of the sheets, not a scored one. A first run of the sheets left the galleries blank (lazy images never loaded in a full-page shot); the generator now loads every image first. Read with care: the sheets come from the simulated mode (the engine's choices and the client's own words, no AI copy), and the fixture photos are abstract warm gradients, not real business photos. So "good photo" here measures layout, not photography.

What later PRs should be compared against: the problems below, with their sheet and state, so a fix shows up in the next contact sheet.

## What already works

- **The three directions are really different.** On every sheet "Fiel à marca", "Evolução" and "Contraste" change mode (light or dark), type, hero shape and section rhythm, not just the accent color. Barbearia do Tonho swings from a dark, heavy "robusto" to a light "elegante" with an arch. This is the strongest property of the engine and should be kept.
- **Phone and desktop agree.** Each direction keeps its identity at 390 px; nothing breaks the layout between widths in the normal states.
- **No photo fails gracefully.** Without photos the hero gets an ornament (a sun, an arch, a flower) or a monogram card, and the gallery disappears instead of leaving an empty frame. The page stays complete, just quieter.
- **Contact closes the page.** Every direction ends with "Vamos conversar?", a WhatsApp button and a contact block with address and hours.

## Problems, most important first

1. **The display year collides with the text (Evolução, "Quem somos").** The big "2009" in Barbearia do Tonho sits on top of the paragraph next to it, on desktop and phone, in the good photo, no photo and long text states. It reads as a bug. The numeral needs its own column, or the text must start below it.
2. **Long names take over the hero.** With an 80-character name, "Contraste" on Studio Bella sets the name at display size, so it fills the whole first screen and more on the phone (about 10 lines), with hyphenated breaks ("Stu-dio"). The other directions cope better but still push the button below the first screen. The hero needs a length-aware type scale (smaller display size or a shorter visible name past about 30 characters) so the WhatsApp button stays on the first screen.
3. **Long text makes the service cards a wall.** Nine services with 200-character descriptions turn the cards into dense columns, worst in the four-column grid of "Fiel à marca" and "Evolução". Past a few lines the descriptions should be clamped or the grid should drop to two columns.
4. **Weak photos are shown as large as good ones.** The weak state (small, soft, cropped) still fills the big hero frame and the gallery tiles, where its softness shows most. A small or low-quality photo should go to a smaller frame (the "sobre" block or a tile) and the hero should fall back to the ornament, as in the no photo state.
5. **The first screen is thin on facts.** In the simulated text the hero says the name, one line of description and a button. City, hours or "atende com hora marcada" are in the page but not in the first screen, where a visitor decides. This is a copy and layout question for the creative AI (PR 6), not a bug.
6. **The same warm gradient everywhere.** Because the fixture photos are all orange gradients, many sheets look alike at a glance. Before comparing directions by eye, a set of realistic photos per family would make the baseline more honest (to decide in PR 7, the visual critic).

## Checks for later contact sheets

- No text overlaps a display numeral or an ornament, in any state.
- With an 80-character name, the WhatsApp button is visible on the first screen at 390 × 844.
- Long service descriptions never produce cards taller than the first screen.
- A weak photo never fills the hero.
