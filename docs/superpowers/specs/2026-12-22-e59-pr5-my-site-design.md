# E59 PR 5: "Meu site" reorganized, and changes without the 5 steps

The owner's E59 prompt is the approved spec. This file records the calls it left open and the plan.

## What was there

- The site's page stacks every block in one column; changing the site goes back to the form's steps.
- Every rebuild pays the AI again (copy, editor, critic, compliance), even for a new phone number.
- `ai.userEditedFields` is respected by the copy step, but nothing ever filled it.
- The database already lets the owner read the config their site was built with.

## Calls

- **No migration.** Pending changes live in the draft, `draft.edits`:
  - `pending`: the areas saved and not yet built ("3 mudanças não publicadas" counts areas);
  - `texts`: config path to the text the client typed over the site's own text;
  - `lists`: sections whose items the client edited on the finished site (`servicos`, `diferenciais`, `faq`);
  - `rewrite`: the client told more about the business, so the AI writes again.
  The build clears `pending` and `rewrite` once the new version is ready; a failed build keeps them.
- **Textos shows the site's current text**, not the first answers. What the client types goes in as typed (`userEditedFields`); the AI never writes over it.
- **A rebuild reuses the text of the last build** unless `rewrite` is set or the team sent notes. A new business name or city replaces the old one in the reused text. A reused text that cites a number the answers no longer have goes back to the client's own words. The composition (hero and section variants) also stays the one the last build ended with.
- **Reviewer on a reused text:** every measured check and gate runs, as always. The critic (opinion) is not asked. The compliance task runs only when the text changed.
- **Panels are the steps' own cards**, inside `BufferedForm`: the same form context over a copy of the answers. "Salvar" writes the copy at once; "Cancelar" drops it. Files are deleted only when the panel closes and nothing uses them.
- **After a direction is chosen, `/criar/<site>/...` leads to the site's page.** One way to change a finished site.
- **The client still approves the new version** before it replaces the live one, as today ("Publicar as mudanças").
- **Areas:** one set of buttons and panels; a row of tabs on wide screens, a list that opens in place on phones. "Editar" is open first. Taking offline, withdrawing and deleting are folded at the end.
- **The adjustment period** is shown as a date. The server does not block changes after it today, and there is no way to pay for one: unchanged here, reported to the owner.

## Approaches considered

- Pending changes in a new column: a migration for something the draft already carries. Rejected.
- Calling the AI with "keep the rest": still pays, still changes words. Rejected.
- Modals for the panels: long forms with uploads and a phone keyboard do not fit one. Rejected.

## Plan

1. Schema: `packages/schema/src/v1.3/edits.ts`: `textFields(config)`, `withClientEdits(config, draft)`, `clearBuiltEdits(draft)`; `edits` in `FormDraft`. Tests `test/v1.3/edits.test.ts`.
2. AI: `reuseCopy(form, previous)` in `packages/ai/src/reuse.ts`. Tests: AI text kept, client's kept, new service, renamed business, stale number.
3. Jobs: `runBuild` uses it on a rebuild, keeps the composition, skips critic and compliance, clears the pending edits. Tests in `apps/jobs/test/rebuild.test.ts`.
4. Platform: `BufferedForm` and `saveNow` in `form-store.tsx`; `settleAssets` in `asset-upload.tsx`; cards taken out of the steps; `components/site/*` (top, areas, edit panels, pending bar); redirect from the steps.
5. E2E: every status at 360 and 1280 px, each panel, pending count, cancel, failed save, touch areas, axe. Docs.

Review focus: a panel canceled after removing a photo keeps the file; a failed save keeps the panel open; two areas saved in a row both survive; a site built before this PR (schema 1.2, no `edits`); an empty text falls back instead of failing the build.
