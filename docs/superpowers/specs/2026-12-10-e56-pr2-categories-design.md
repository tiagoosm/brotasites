# E56 PR 2: categories without limit (design)

The owner's brief is the spec (E56, PR 2). The owner asked for no questions; every call below
marked "my call" is mine and can be corrected in review.

## Intent

A small business owner must find their own trade in the list (muay thai, crossfit, escolinha de
futebol...). When they do not, typing what they do must still end in a family and a risk level,
never in a dead end ("outro") that always waits for a person.

## Decisions

- **Data (my call: a compact row format).** `packages/schema/src/v1.2/category-data.ts` holds
  about 450 rows, `[id, label, synonyms, vocabulary, options?]`, synonyms and vocabulary as
  `|`-separated strings. Every existing id keeps its family, so stored drafts and configs stay
  valid. Each category exposes `id`, `label`, `synonyms`, `family`, `review`, `risk`,
  `vocabulary`, `cta` (the family's unless the row overrides it) and `defaultSections` (the
  family's). Recommended pages come in PR 5.
- **Risk (my call).** `risk` is `low | medium | high`, read from the review level that already
  exists: `standard` is low, `reinforced` medium, `mandatory` high. PR 3 builds its policy table
  on `risk`; `review` stays for the code that reads it today.
- **Blocked topics.** No row, label or synonym may match `blockedTopic`; a test walks them all.
  The "acompanhante" pattern no longer blocks "acompanhante de idosos" (a caregiver).
- **Search (my call: in `@brotasites/schema`).** `searchCategories(query)` normalizes accents
  and case, matches label and synonyms by whole word, prefix, or a small typo distance
  (Damerau-Levenshtein 1 from 4 letters, 2 from 8), drops Portuguese stop words, and ranks label
  hits over synonym hits. The form shows the family next to each result and examples of the
  family once one is picked.
- **"Não achei o meu".** The typed text goes to a `category_requests` row. The deterministic
  block check runs first (blocked text never reaches the AI). The manual Trigger.dev task
  `category-classify` asks the `classify` model task for `{family, categoryId, risk, blocked}`,
  with the client text delimited and the category list as cached reference. The result is then
  resolved deterministically: the block check runs again, the AI can block but never unblock, the
  category must exist (else the search's best match), the family is the category's own, and the
  risk is the higher of the AI's and the category's. Without Trigger.dev (local, tests) or when
  the AI fails, the search's best match answers (`source: "search"`); with no match the person
  picks from the list. The screen says "Entendi como: …" and the person confirms or corrects.
- **The typed label.** On confirm the draft keeps `business.categoryLabel` (up to 60 characters);
  the config carries it and the copy uses it instead of the category's label.
- **"outro".** It stays a valid id only so old configs still parse. The form no longer offers it;
  a stored draft with "outro" is reclassified on read by the search over its name and description
  (no AI on read); with no match the category is cleared and the form asks again. Production has
  no draft with "outro" today (checked 2026-12-10).
- **Limits (my call).** 10 classification requests per account per day; the text is 3 to 120
  characters.
- **Admin "Categorias pedidas".** `/admin/categorias` groups requests by normalized text with
  the count and the AI's classification. "Gerar trecho" shows the data row to paste in a PR; the
  page never writes the catalog.

## Non-goals

- Pages per category (PR 5) and the review policy by risk (PR 3).
- Any automatic promotion of a requested category to the catalog.
