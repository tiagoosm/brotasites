# E62 PR 2: color climates

**Goal:** when the client chose no color, the 3 directions of a round get 3 clearly different palettes, from several climates per personality.

**Spec:** the owner's E62 prompt, "PR 2: CORES". E59 (colors the client chose) does not change. Stored palettes never change: a palette is saved with its direction.

**Design**

- `packages/catalog/src/climates.ts`: a climate is an id, a mode, a palette recipe and the hues its primary may take. Each personality has 4 or 5, light and dark; the first ones are today's recipes. `generatePalette` takes an optional `climate`; without it, it works as before (E59 code and tests rely on that).
- `packages/engine/src/round-colors.ts`: what a palette may not do next to the others of the round: a second cream page with a serif title, a second near-black page with one bright color, a second palette in the trade's typical hue, or one too close to another.
- The engine draws the climate and redraws until the rules hold. The art director picks one from the menu (`climate`); the engine then only looks for a hue that fits, and refuses the answer when none does.
- A logo or photo color still leads the hue; the climate then sets the page around it.

**Tasks**

- [x] 1. Catalog: climates, AA on all of them, color blindness, light and dark in every personality.
- [x] 2. Engine: round rules, draw, permanent measurement over the 427 categories.
- [x] 3. Art director: `climate` in the schema, the menu, the prompt (new version) and the simulator.
- [ ] 4. Contact sheets, docs, taste regression, review, PR.

**Review focus:** redo with "Mais claro" and "Mais escuro"; photos that ask for a mode; a logo color without a chosen color; a client color with a `climate` from the AI (ignored); an old recommended composition.
