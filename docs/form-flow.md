# Form flow (5 steps)

Target flow from the master plan (2026-10-27), built in step E10. Since E25 (owner's decision of 2026-11-05) the form has 5 steps, the ones that ask for information; choosing the look and publishing come after them, on the site's own pages, and are not numbered. The word is *passo* everywhere the client reads it. It replaces the previous flow (business, template, colors, sections, content, contact, address) and removes the live preview: the client no longer sees the site while answering.

UI copy shown to the client is in pt-BR; labels quoted below are the actual pt-BR texts.

## Principles

- One main question per screen. Plain, informal language.
- Draft saved at every step: the client can close the page and come back later.
- E59: one badge, "Opcional", next to the label of every field and block that may stay blank (`optional` in `components/steps/fields.tsx`), and one sentence under the title: "Só o que não está marcado como opcional é obrigatório." The badge follows the validation, also when it depends on other answers: one channel of contact is enough, and the description is optional once there is a named service or item (`offerMissing`, which step 4 now checks too). `optional.test.ts` renders each step and compares the badge with the schema.
- Per-step validation with the schema, with clear error messages in Portuguese.
- No live preview. Generation is asynchronous: after sending, the client follows the status on *Meus sites* (`/meus-sites`, "Painel" until E26).

## Sign-in

Signing in is required to create a site (decision of 2026-10-27, replacing the decision of 2026-10-21 that left it optional until publishing). An account comes before step 1: sign-up with name, email, password and the accepted terms, the email confirmed by link (E15); after that, sign-in by password or by a link sent to the email. The draft is saved in the account at every step, and the directions and the finished site appear on the client's dashboard.

## Steps

1. **Negócio (business):** name, category (searchable list from `docs/categories.md`), city and state, short description (up to 500), founding year (optional: the field shows what is typed and the draft gets the year at 4 digits; "Use 4 números, como 1998." only after leaving the field or trying to move on, E38). A blocked category stops here, with a kind explanation and no charge. Optional but encouraged questions that make the site specific: how it started, what only they do, what clients praise most, a detail of the neighborhood or city, the most requested item or service. E41: under the description, a quiet tip ("Quanto mais você escrever, melhor fica o seu site…"), a "Ver um exemplo" with a thin and a detailed answer for the client's family, and a gentle live note (`aria-live="polite"`): under 80 characters, "Dá para contar um pouco mais:" with two guiding questions of the family; from 200, "Isso ajuda muito." Never blocks, never scores. Each story question has a hint asking for concrete details. Examples and questions live in `packages/schema/src/v1.2/writing-tips.ts`. The limits stay at 500 (description) and 200 (each answer): 500 characters already hold 3 or 4 rich sentences, and the site's sections use less than that. 

Photos (E41, part C): the photos card opens with a tip ("Fotos reais deixam o site com a sua cara…", `photoTip` in `packages/schema/src/v1.2/photo-tips.ts`), and a finished site with no photo repeats it in short next to the "more details" note, as one note that opens the panel to change (E59 PR 5). Upload and the size rules are unchanged.

Photos by place (E59 PR 4): instead of a list with "Onde usar", the card has a block per place of the site: "Foto principal", "Sobre", "Galeria", "Portfólio" and "Antes e depois" (the last two when those pages are on; Sobre and Galeria when they are on or have photos). Each block shows its photos where the site shows them, a short hint and an empty place to send or take one.

- **Moving:** drag the photo with the mouse, or by its grip with a finger (the page still scrolls elsewhere). Dropped on a photo in a place that holds one, the two swap; in the gallery it takes that position. Without dragging, the photo's options have "Lugar no site" with a "Mover" button and arrows for the order. Nothing is ever removed by a move.
- **Photo options** (press the photo): what it shows, the place, "Trocar por outra" (keeps the place, asks for the description and the confirmations again) and "Pessoas na foto", folded until a confirmation is missing. A photo with one missing says "Falta autorização".
- **Older drafts** open with each photo in the place their site already used (`placePhotos`); the first change writes the places down (`content.photosPlaced`).
- **Phones:** "Enviar foto" opens the gallery, "Tirar foto" the camera.

Photos sent since E64: the browser measures each one before sending (`lib/photo-quality.ts`) and says the most useful thing to fix (dark, too bright, small, blurry); it is a hint and nothing is refused. The photo's options have "Ajustar luz, cor e corte no site", on for every new photo (`adjust` in the answer): the job corrects light and color on the site's copy with one low-limit curve for the whole photo (`packages/generator/src/photo-adjust.ts`) and crops around its subject (`photo-focus.json`). The original file stays, nothing in the picture is changed, a photo from before E64 stays as it was until the client turns it on, and a before and after is never corrected. The guide lists what to photograph in each family (`photoIdeas`).

Story questions (E64): all optional. "Como é o lugar?" joined them, and a short answer reaches the text with its meaning ("O mais pedido: pão de queijo"), so the writer knows what it is. What customers praise is the owner's own summary, never a testimonial, a quote nor a rating.

Item photos (E59 PR 4): an optional photo in each service, product, menu item, package, promotion, course and person of the team. None in Marcas, Dúvidas or Depoimentos. Up to 24 per site besides the 12 general ones (`limits.photos`). The team's photo always needs the person's authorization; minors need the parents'. A row with only a photo is kept until it is named. "Próximo" waits for a photo still being sent.
2. **Marca e sensação (brand and feeling):** logo upload (optional), brand colors (optional, up to 3), up to 2 feelings among acolhedor, elegante, moderno, robusto and ousado. Without a logo, the system generates a monogram.
3. **Páginas (pages, E56 PR 5b; the slug stays `secoes`):** "Quais páginas o seu site vai ter?". E59: three groups of short cards (icon, name, one line, switch). "Recomendadas para {categoria}" come on; "Você também pode ter" lists only what makes sense for the trade; "Na página inicial" keeps Diferenciais and Chamada final. One sentence says Início and Contato always show. What each trade is offered is the page matrix (`packages/schema/src/v1.2/page-matrix.ts`): the family's recommended pages (`familyInfo[family].recommendedPages`) and possible ones, with exceptions by category. A page the category is no longer offered stays on the list, and on, while the draft has content for it; without content it is off. Nothing is deleted from the draft. The recommended pages are written to the draft when the category is chosen or changed (`withCategory`): what the client turned on or off stays, and a page with content is never left out. A draft from before E59 without its own list keeps the family's defaults, so a site already made never gains a page. Pages that are 1.2 sections (Sobre, Serviços, Galeria, Depoimentos, Dúvidas) live in `draft.sections`; the others (Cardápio, Produtos, Pacotes, Promoções, Portfólio, Equipe, Cursos e turmas, Antes e depois, Onde atendemos, Marcas) in `draft.pages` (`pagesOf`). Before and after only in home services, automotive and events. A food site leads with its menu, so Serviços starts off there unless the draft already lists services. Testimonials only turn on with a real testimonial, never in psychology.
4. **Conteúdo (content):** services (name, short description, price and photo, up to 60), differentiators (up to 8, short), FAQ (optional), real testimonials with name and authorization, photos (up to 12, with a guide on how to take them). E56 PR 5b: one card per page that is on, with the page's minimum in its note: items for Cardápio, Produtos, Pacotes and Promoções (name, description, price and group, up to 48), people for Equipe (name, role, one sentence), Cursos e turmas (name, days and hours, description, price), brand names for Marcas (never logos), and "Mais sobre o negócio" when Sobre is on (history up to 1200, up to 6 values, up to 4 numbers the client can prove). Photos go to Portfólio and Antes e depois in their own blocks when those pages are on (above); those photos leave the gallery. A page under its minimum never blocks sending: it stays off, and the site's page in Meus sites says what would show it ("Para ganhar páginas", up to 3 tips from `pageTips`). Image authorization confirmation when people appear, and parents' or guardians' authorization when minors appear.

   **Prices (E64).** The same field in services, menu, products, packages, promotions and courses: "R$" is fixed, the client types digits (1290 is R$ 12,90), with "A partir de" and a unit (kg, hora, unidade) as options, or "Sob consulta". It is stored in cents (`cost`, `packages/schema/src/v1.2/price.ts`) and required on every item with a name, on the screen, in the request for directions and in the jobs. An item from before E64 keeps its written price on the site and is asked for one only when the client edits it; nothing converts the old text. Health trades (except the vet, personal training, integrative therapies and educational psychology) and law have no price field. Preços is no longer a page: `readDraft` moves its items to Produtos, or to Serviços in the trades that sell only services, losing none, and the Worker sends `/precos/` to the page that took them. The step shows how many of the 24 item photos are left.
5. **Contato (contact):** WhatsApp, phone, email (at least one channel). Full address, or "não tenho endereço fixo" with a list of neighborhoods or cities served. Structured opening hours, day by day (E38):
   - one card per day, open or closed, with up to 3 intervals of its own;
   - "Copiar o horário de [dia] para…" Seg a Sex, Seg a Sáb or Todos os dias. It only copies: each day can change alone afterwards;
   - same time to open and close, and overlapping intervals, are flagged next to the day; an interval past midnight shows "Fecha depois da meia-noite";
   - a summary follows the list ("Seg a Sex 08:00–18:00; Sáb 08:00–12:00; Dom fechado");
   - the "sob agendamento" and "24 horas" options stay;
   - the draft keeps the schema's rules unchanged: days with the same hours share one rule (`apps/platform/src/lib/hours-days.ts`), and drafts saved with groups of days open as they were.

   Instagram and Facebook (E38):
   - a pasted link (any of the network's addresses, `m.`, `fb.com`, `?igsh=...`) or "@nome" becomes the name;
   - typing keeps every letter;
   - the message says the cause (spaces, characters, length, another network's link, `profile.php`), on leaving the field or moving on, with the same words as the server (`packages/schema/src/v1.2/social.ts`).

   Professional registration when the family requires it.
The 5th step ends with a short look at the answers of steps 1 to 4 (each with a link back) and **Enviar e ver as direções**: the answers are saved, the directions are requested and the client goes to the site's page. Drafts saved by the former 7-step form may list `direcao` and `endereco` as done; they are ignored when read (`knownSteps`), the answers stay.

## After the 5 steps (not numbered)

- **Changing the site (E59 PR 5):** on the site's page, one area at a time, with the cards of these steps (`docs/product.md`). The steps themselves close once a look is chosen.
- **Escolha da direção (direction choice, asynchronous):** the client can close the page after sending. When the 3 directions are ready, the dashboard shows the "Escolha uma das 3" card. 3 free rounds per site (the first and 2 redos), then 1 more round per hour; the count never resets, and choosing is never blocked (values in `apps/platform/src/config/limits.ts`). Choosing one locks the identity. "Nenhuma serviu: criar outras 3" opens "O que você não gostou?" (E41) before the round is spent: optional chips (Mais sóbrio, Mais colorido, Mais moderno, Mais clássico, Mais claro, Mais escuro, Layout diferente, Outras fontes; opposite pairs replace each other) and an optional note of up to 140 characters (checked against the blocked topics, cleaned, sent to the art director only as data). "Criar outras 3" sends them; "Criar sem dizer o motivo" skips them. They travel in the round's job payload (`feedback`); the job validates them again. The next round is always far from, and visibly different from, the earlier ones (`docs/art-direction.md`, Redo).
- **Publicar (`/meus-sites/<site>/publicar`):** subdomain choice (validation and availability in real time), summary of the answers, approval and payment. Before a direction is chosen it only says what comes first.
- **Gerenciar o site (E42, on the site's page, once published):** "Tirar do ar" (one confirmation; reversible, nothing deleted; "Recolocar no ar" brings it back), and "Excluir o site" in steps: what is deleted and what stays, the .zip download, then typing the address; the site goes offline at once and is deleted after `deletionWaitDays` (7), with "Cancelar a exclusão" until then. When the team took the site offline or scheduled its deletion, the section shows the reason it chose to show and the contact address, without a button to undo it. No refund is promised: a neutral line points to the contact address (pending owner decision). Not shown for suspended or unpublished sites (an unpublished one is still discarded, E24).

Old addresses keep working (permanent redirects in `apps/platform/next.config.ts`): `/criar/<site>/direcao` leads to the site's page, `/criar/<site>/endereco` to Publicar, and `/criar/<site>/etapa/<passo>` to `/criar/<site>/<passo>`.

## Minimum to generate

Name, category, city, at least one contact channel, and (one service, one item on a catalog or courses page that is on, or a description of 60 characters or more).

## Missing data

Nothing is invented and nothing shows up empty:

| Missing data | Behavior |
| --- | --- |
| WhatsApp | The main button becomes "Ligar"; without a phone, "Enviar e-mail" |
| Phone | No call button |
| No channel at all | Blocks |
| Full address | The address block and "Como chegar" disappear |
| Service area only | "Atendemos em {list}" |
| Opening hours | The block does not appear |
| Logo | Generated monogram |
| Photos | No gallery; typographic hero, gradient with grain or a pattern; never a generated photo |
| Photo for "Sobre" | Text only, with an adjusted layout |
| Social networks | The icon does not appear |
| Description | The AI writes only from the facts given; without enough facts, "Sobre" is turned off |
| Tagline | Suggested by the AI (marked as generated) |
| Testimonials | Section turned off |
