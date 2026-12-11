# Categories, families and rules

The catalog works with 10 families and 427 categories (E56). The category the client picks selects the family (button, default sections, review level) and gives the copy its vocabulary. Nobody hits a dead end: a client who does not find the type uses "Não achei o meu" (below), and every site ends with a family and a risk level.

Category labels and button texts are product copy, so they stay in pt-BR.

## Families

| Family (id) | pt-BR label | Default CTA | Sections on by default | Extra field | Review |
| --- | --- | --- | --- | --- | --- |
| `food` | Alimentação | "Pedir pelo WhatsApp" | hero, servicos (products), galeria, contato | Order lead time (optional) | Standard |
| `beauty` | Beleza e bem-estar | "Marcar horário" | hero, servicos, galeria, sobre, contato | Image authorization | Standard |
| `health` | Saúde regulada | "Agendar contato" | hero, servicos, sobre, contato | Professional registration | Mandatory |
| `automotive` | Automotivo | "Pedir orçamento" | hero, servicos, galeria, contato | | Standard |
| `home-services` | Casa e serviços técnicos | "Pedir orçamento" | hero, servicos, como-funciona, galeria, contato | Service area | Reinforced for risky categories |
| `retail` | Comércio local | "Falar com a loja" | hero, diferenciais, sobre, contato | Instagram or catalog link | Standard |
| `education` | Educação e aulas | "Aula experimental" | hero, servicos (classes), sobre, contato | Confirmation for photos of minors | Standard |
| `professionals` | Profissionais liberais | "Falar com o profissional" | hero, servicos, sobre, faq, contato | Registration when applicable | Reinforced for law and consulting |
| `events-creative` | Eventos e criativos | "Pedir orçamento" | hero, galeria, servicos, sobre, contato | Image authorization | Standard |
| `pet-agro-institutions` | Pet, agro e instituições | "Falar pelo WhatsApp" | hero, servicos, galeria, contato | | Standard; institutions without donations |

## Example categories per family

The full list lives in `packages/schema/src/v1.2/category-data.ts` (one row per category: id, label, synonyms, vocabulary and, when it differs from the family, review level and button). A few examples:

- **Alimentação:** padaria, confeitaria e bolos por encomenda, doces por encomenda, marmitaria, cafeteria, açaí e sorveteria, food truck, lanchonete e hamburgueria, pizzaria, restaurante e self-service, hortifrúti e açougue.
- **Beleza:** salão de beleza, barbearia, manicure e pedicure, sobrancelha e cílios, maquiadora, estética facial e corporal, massagem e spa, depilação, studio de tatuagem e piercing.
- **Saúde regulada:** dentista, fisioterapia, psicologia, nutrição, fonoaudiologia, veterinário, clínica médica pequena, terapias integrativas, pilates e personal trainer (CREF registration).
- **Automotivo:** oficina mecânica, funilaria e pintura, auto elétrica, lava-jato e estética automotiva, borracharia e troca de óleo, martelinho de ouro e polimento, som e insulfilme, vidraçaria automotiva, oficina de moto, autoescola, autopeças, guincho.
- **Casa e serviços técnicos:** eletricista, encanador, pintor e reformas, marcenaria, serralheria e vidraçaria, ar-condicionado, limpeza, jardinagem e paisagismo, piscineiro, assistência técnica, dedetização, mudanças e fretes, chaveiro, desentupidora, energia solar, câmeras e segurança.
- **Comércio local:** floricultura, presentes e personalizados, papelaria, roupas e boutique, calçados, joalheria e semijoias, ótica, brechó, móveis e decoração, material de construção, celulares, perfumaria, livraria e sebo, artigos de festa, adega.
- **Educação:** reforço escolar, idiomas, música, dança, artes marciais, escolinha de esportes, natação, academia pequena, cursos profissionalizantes, preparatório, creche e berçário.
- **Profissionais:** contador, arquiteto e interiores, fotógrafo e videomaker, despachante, corretor de imóveis, corretor de seguros, advogado, engenheiro e técnico, consultor e coach, tradutor, agência de viagens, personal organizer e cuidadores.
- **Eventos e criativos:** buffet e festas infantis, espaço de eventos, DJ e sonorização, decoração e cerimonial, aluguel de mesas, cadeiras e brinquedos, salgados e doces para festas, fotógrafo de eventos e newborn, barman, artesanato e ateliê, personalizados e estamparia, oficinas, turismo local, pousada e chalé.
- **Pet, agro e instituições:** banho e tosa, pet shop, hotel e creche pet, adestrador e passeador, agropecuária, produtor rural, feiras, igreja e templo, ONG e associações.

## Catalog, search and "Não achei o meu" (E56)

- **Size and fields.** 427 categories across the 10 families, covering niches (muay thai, jiu-jitsu, crossfit, yoga, pilates, escolinha de futebol and so on). Each one has a stable `id`, a pt-BR label, synonyms, vocabulary words, its family, a risk level, the button and the default sections (the family's unless the row overrides them). Ids never change: stored drafts point at them. The 118 ids of the first catalog all stay, in the same family (`packages/schema/test/v1.2/legacy-category-families.json`).
- **Risk.** `low`, `medium` or `high`, from the review level: standard is low, reinforced is medium, mandatory is high (`riskOf` in `taxonomy.ts`).
- **Search** (`searchCategories`, `packages/schema/src/v1.2/category-search.ts`): no accents, case-insensitive, by label and synonyms, the joined form of a name too ("jiujitsu"), one typo from 4 letters and two from 8 (Damerau-Levenshtein), common words such as "loja", "studio" and "centro" ignored. Each result shows its family; once picked, the step shows the family and three other types in it.
- **"Não achei o meu".** The client writes the business in their own words (3 to 120 characters).
  1. The deterministic block rule runs first. Blocked text stops there: it is not stored and never reaches the AI.
  2. The request is stored (`category_requests`, 10 per account per day, `limits.categoryRequestsPerDay`) and the job `category-classify` asks the AI (task `classify`, a small call with the catalog as a cached reference) for family, nearest category, risk and whether the topic is blocked.
  3. The block rule runs again on the answer. The AI can block; it can never unblock. A category outside the catalog is ignored, the risk is the higher of the AI's and the category's.
  4. Without the jobs, or when they take more than 20 seconds (`limits.categoryClassifyWaitSeconds`), the search answers instead (`source: "search"`).
  5. The screen shows "Entendi como: {categoria} ({família})"; the client confirms or goes back to the list. The typed words are kept as `business.categoryLabel` (up to 60 characters) and the copy uses them instead of the catalog label.
- **"outro".** No longer offered. Old drafts on "outro" are reclassified when read (`reclassifyLegacyCategory`, from the business name and description); if nothing fits, the category is cleared and the client picks one. Old configs stay valid and count as medium risk (E56: they wait for a person only under `REVIEW_POLICY=human`).
- **Personal data.** The requests are the client's own words: they show in "Baixar meus dados", stay while the account exists (a deleted site leaves them without a site) and go with the account. The text is checked for invisible characters and look-alike letters before the block rule.
- **The team's queue** "Categorias pedidas" (`/admin/categorias`, under Sistema): the requests grouped by text, how many asked, what was understood, how many confirmed and which category. "Gerar trecho" drafts the row for `category-data.ts`, to go into a pull request after a person reviews it. The panel never changes the catalog.
- **What the team sees after (E56 PR 8).** "Qualidade › IA e gosto" (`/admin/qualidade/ia`) counts review incidents by the check that held the site, so a family whose rules hold many sites shows there; a new category still only enters through a pull request.
- **Tests.** `apps/jobs/test/categories.test.ts` runs every category in simulated mode and tries to open blocked topics through the free text, including prompt injection. `packages/schema/test/v1.2/category-search.test.ts` covers synonyms and typos ("muay thai", "jiujitsu").

## Blocked (the form refuses, explains kindly and charges nothing)

Betting and gambling; adult content; sale of weapons and ammunition; controlled medicines and unregistered online pharmacies; e-cigarettes and tobacco; pyramid schemes, guaranteed income, miracle investments and unregistered crypto; loans, payroll loans, debt collection and "limpa nome"; get-rich-quick courses; imitation of a bank, government body, brand or well-known site; fake tech support; replicas and counterfeits; sale of followers, accounts or reviews; electoral advertising; any content sexualizing minors (block and report).

## Reinforced review (never published without human review)

Chaveiro, guincho, desentupidora, mudanças e fretes, regulated health, supplements, law, consulting and coaching, alcoholic beverages, caregivers, and old drafts still on "outro" (see below).

## Rules by topic

- **Regulated health:** require the professional registration and show it in the footer. The AI never promises a cure or a result, never compares, never says "o melhor". Testimonials blocked for psychology and under review for the others. No "before and after" and no photos of patients. Advertising by these professionals is regulated by their councils: confirm with legal counsel before opening (wave 3).
- **Aesthetics:** no generated "before and after", no promised results.
- **Minors:** a photo showing the face of a child or teenager only with the guardians' authorization confirmed. The AI never generates nor picks photos of minors.
- **Donations:** no Pix key, bank account or donate button in the MVP. An external link given by the client, with manual review.
- **Food:** never claim "sem glúten", "vegano", "sem açúcar" or "natural" without the client saying so; never invent health inspection seals.
- **Launch waves:** wave 1 food, beauty, automotive, home services, events and creatives (except reinforced-review categories). Wave 2 education, selected retail, pet and agro, low-risk professionals. Wave 3 regulated health and reinforced review.
  - **All three waves are open since 2026-11-12 (E38).** It was the owner's decision. The legal validation of the advertising rules of the wave 3 professions (health councils, OAB) is still pending.
  - `OPEN_LAUNCH_WAVE` in `packages/schema/src/v1.2/form.ts` is the highest wave. `CLOSED_CATEGORIES` closes a single category again, whatever its wave.
  - **What opening changes nothing about:**
    - Registration: health requires the professional registration and shows it in the footer.
    - Psychology never shows testimonials.
    - Blocked topics are refused.
    - The automatic gates (E56 PR 3) check every category, whatever the policy: blocked topics, health promises (cure, results, "o melhor", comparisons), beauty before-and-after, food claims the client did not make, invented numbers and seals, minors without consent, registration in the footer, no testimonials in psychology.
    - Who waits for a person comes from `REVIEW_POLICY` (`docs/ai-and-reviewer.md`, "Review policy"): `automatic` (default) no category, `hybrid` the high-risk ones (mandatory review), `human` all. `REVIEW_SKIP_HUMAN` (E38) is gone.
  - `apps/jobs/test/categories.test.ts` runs every category in simulated mode: directions, config, copy and these rules.
