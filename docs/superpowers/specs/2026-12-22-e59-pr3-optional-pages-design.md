# E59 PR 3: optional marks and the pages step by category

Source: the owner's E59 prompt (PR 3), taken as the approved design.

**Why:** the client cannot tell what is mandatory, and step 3 offers pages that make no sense for the business (a menu for a gym).

## Decisions

- **Optional badge.** `optional` on `TextField`, `SectionCard` and `ChoiceGroup` (`components/steps/fields.tsx`, `step-form.tsx`) shows one badge, "Opcional", read as part of the label. It replaces every "(opcional)" written in a label or note of the 5 steps. One sentence under the title of the steps with fields: "Só o que não está marcado como opcional é obrigatório."
- **It says what the validation does.** Something is optional when the answers still pass with it blank. Three answers depend on others, so their badge does too: the channels (one is enough) and the description, services and page items (one real service or item, or 60 characters of description, `offerMissing`).
- **Matrix.** `packages/schema/src/v1.2/page-matrix.ts`: per family, recommended and possible pages; per category, exceptions. Anything else is hidden.
- **Old drafts.** A page now hidden that holds content stays on and stays on the list. Without content it is off. Nothing is deleted from the draft. Before and after stays forbidden outside its families, content or not.
- **Sites already made do not change.** A draft without its own list keeps the family's defaults of before; the new ones are written when the category is chosen or changed (`withCategory`).
- **Step 3.** Three groups: "Recomendadas para {categoria}", "Você também pode ter", "Na página inicial". Cards with an icon, the name, one line and a switch. Início and Contato become one sentence.

## Approaches

1. Matrix in the schema, read by `pagesOf` and by the screen (chosen: the server and the form agree).
2. A filter only on the screen (rejected: a hidden page would still be on in the draft).
3. A column per category in `category-data.ts` (rejected: 430 rows to edit; most follow the family).
