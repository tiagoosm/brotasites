# Product Marketing Context: BrotaSites

**Document version:** v1
**Last updated:** 2026-12-15

Rascunho automático feito a partir do repositório (`docs/platform-copy.md`, `docs/product.md`, `docs/launch-status.md`, `apps/platform/src/config/pricing.ts`, `apps/platform/src/content/faq.ts`) e da home em produção (https://brotasites.com.br, lida em 2026-12-15). Itens que dependem do dono estão marcados `[a confirmar]`.

## Product Overview
**One-liner:** 5 passos e seu site pronto. Responda, escolha entre 3 visuais e publique.
**What it does:** A pessoa responde 5 passos guiados (seu negócio, marca e sensação, páginas, conteúdo, contato). A plataforma devolve 3 propostas de visual feitas com as respostas ("Do seu jeito", "Um passo além", "Outro caminho"); a pessoa escolhe uma, confere o site pronto num endereço particular, aprova e publica. Ninguém vê código.
**Product category:** criador de site para o seu negócio, feito por respostas guiadas (a prateleira em que o cliente procura: "fazer site", "site para meu negócio", "criar site grátis").
**Product type:** serviço on-line (SaaS de pagamento único por site).
**Business model:** criar, ver as 3 direções e o site pronto é grátis. Publicar é um pagamento único por site: Essencial R$ 197, Completo R$ 297, Premium R$ 497 (`pricing.ts`, `launchPrice: null` nos 3, ou seja, sem preço de lançamento). Todos com 12 meses de hospedagem. Renovação anual opcional: R$ 79, R$ 149, R$ 249. Sem mensalidade.

## Target Audience
**Target companies:** donos de negócio local no Brasil (padaria, barbearia, salão, oficina, pet shop, clínica, estúdio; os exemplos da home são esses). A copy nunca nomeia tamanho nem "de bairro": fala com "seu negócio".
**Decision-makers:** o próprio dono, que decide e paga sozinho.
**Primary use case:** ter um site de verdade, com WhatsApp, horário e como chegar, sem aprender tecnologia.
**Jobs to be done:**
- Ser encontrado e parecer confiável quando alguém pesquisa o nome do negócio.
- Ter um lugar só com horário, endereço, serviços e WhatsApp, para mandar o link em vez de repetir a mesma resposta.
- Resolver o site sem depender de sobrinho, agência ou mensalidade.
**Use cases:**
- Quem hoje só tem Instagram e WhatsApp.
- Quem tem só cartão de visita ou placa.
- Quem já teve site e largou por custo ou complicação.

## Problems & Pain Points
**Core problem:** precisa de um site, mas tem medo do custo e da complicação.
**Why alternatives fall short (inferência, ver `03-concorrencia.md` para fatos):**
- Agência e freelancer: depende de outra pessoa, prazo e preço variam.
- Construtores de arrastar e soltar: muitas escolhas de layout, a pessoa trava diante da tela em branco.
- Ferramentas de IA que geram código: falam a língua de quem programa.
- Só Instagram e WhatsApp: o cliente não acha horário, endereço e serviços num lugar só.
**What it costs them:** tempo respondendo as mesmas perguntas no WhatsApp; clientes que não acham o horário ou o endereço `[a confirmar com pesquisa de cliente]`.
**Emotional tension:** "não sou de tecnologia", "vai sair caro", "vou começar e não vou terminar".

## Competitive Landscape
**Direct:** Wix, Hostinger (construtor com IA) e similares: construtores de site para leigos.
**Secondary:** Lovable e ferramentas de IA que geram site a partir de um texto.
**Indirect:** agência local, freelancer de site, ficar só no Instagram e no WhatsApp.
Regra: nenhuma comparação pública com marca nomeada nem com freelancer (CLAUDE.md, `platform-copy.md`).

## Differentiation
**Key differentiators (só o que o produto faz hoje):**
- 5 passos, um por tela, salvos na conta ("Feche e volte quando quiser").
- 3 direções de visual feitas com as respostas; as cores escolhidas ficam exatas nas 3.
- Sem código em nenhum momento.
- WhatsApp a um toque (botão fixo), "Aberto ou fechado, na hora", "Como chegar", feito para o celular, pronto para o Google.
- Criar é grátis. Você só paga para publicar. Pagamento único, sem mensalidade.
- O texto é arrumado a partir do que a pessoa escreveu; preços, horários, endereço, contatos e depoimentos vêm só das respostas.
**How we do it differently:** a pessoa responde perguntas sobre o negócio, não monta layout.
**Why that's better:** quem não é de tecnologia consegue terminar.
**Why customers choose us:** `[a confirmar: ainda não há clientes]`.

## Objections
| Objection | Response (palavras do produto) |
|-----------|----------|
| Preciso entender de tecnologia? | Não. Se você usa WhatsApp, consegue. 5 passos, um por tela. |
| Quanto custa? | Criar é grátis. Publicar é um pagamento único: Essencial R$ 197, Completo R$ 297 ou Premium R$ 497. Todos incluem 12 meses de hospedagem. |
| E se eu não tiver fotos agora? | Sem problema. O site fica bonito sem fotos, e você envia depois. |
| Vão inventar coisas do meu negócio? | Não. Preços, horários, endereço, contatos e depoimentos vêm só das suas respostas. |
| Posso mudar depois? | Pode. Ajustes pelo painel por 7 dias, 30 dias ou 12 meses, conforme o plano. Depois, à parte, com o valor informado antes. |
| E se eu desistir? | 7 dias para desistir com devolução (texto pendente de revisão jurídica). |

**Anti-persona:** quem quer loja virtual com carrinho, formulário de contato, blog ou integrações; quem quer editar código; negócios de temas bloqueados (`docs/categories.md`).

## Switching Dynamics
**Push:** perguntas repetidas no WhatsApp; ninguém acha o horário; vergonha de não ter site.
**Pull:** responder perguntas em vez de montar; ver 3 visuais antes de pagar; grátis até publicar.
**Habit:** "o Instagram já resolve".
**Anxiety:** custo escondido, mensalidade, não conseguir terminar, ficar feio.

## Customer Language
**How they describe the problem:** `[a confirmar: sem entrevistas ainda; ver 01-tendencias.md]`
**How they describe us:** `[a confirmar: sem clientes ainda]`
**Words to use:** seu negócio, passo, responda, escolha, publique, direção, visual, WhatsApp, celular, grátis para criar.
**Words to avoid:** pequeno negócio, de bairro, etapa, pergunta (para as partes do formulário), template, código, IA como argumento principal, ponto de exclamação, travessão.
**Glossary:**
| Term | Meaning |
|------|---------|
| Passo | Cada uma das 5 telas do formulário |
| Direção | Cada uma das 3 propostas de visual |
| Publicar | Pagar e colocar o site no ar |
| Meus sites | A página da conta com o status de cada site |

## Brand Values (propostas, a confirmar pelo dono)
**1. Só dizemos o que é verdade sobre o seu negócio.** Nada de depoimento, número ou selo inventado.
*Costs us:* o site sai sem "prova social" até o cliente ter a dele; o nosso marketing também sai sem números até existirem.
**2. Você vê antes de pagar.** Criar, ver as 3 direções e o site pronto é grátis.
*Costs us:* custo de IA em sites que nunca serão pagos.
**3. Seu site é seu.** Depois dos 7 dias de garantia, nos planos Completo e Premium, a cópia para baixar.
*Costs us:* o cliente pode sair levando o site.
**4. Sem mensalidade.**
*Costs us:* receita recorrente menor.

**Where each one is enforced:**
1. CLAUDE.md "AI rules"; revisor automático com portões obrigatórios.
2. `pricing.ts` e o fluxo de pagamento só em Publicar.
3. `apps/platform/src/lib/ownership.ts`.
4. `pricing.ts` (pagamento único, renovação anual opcional).

## Brand Voice
| Attribute | Means | Doesn't mean | Example line |
|-----------|-------|--------------|--------------|
| Calorosa | fala com a pessoa, "seu negócio" | íntima demais, gíria forçada | "Tudo fica salvo. Feche e volte quando quiser." |
| Simples | frases curtas, verbos do dia a dia | infantil | "Responda, escolha entre 3 visuais e publique." |
| Confiante | afirma o que faz | promessa exagerada | "Criar é grátis. Você só paga para publicar." |

**Tone by context:**
- Social: o mesmo tom; sem ponto de exclamação, sem travessão, sem emoji como marcador, sem isca de engajamento.
- Launch: mostrar o produto de verdade, sem números inventados.
**Terms we own:** "5 passos e seu site pronto." / "Do seu jeito", "Um passo além", "Outro caminho".
**Never use (and why):** "pequeno negócio", "de bairro" (exclui quem não se vê assim); "etapa" (a palavra é passo); comparações com concorrentes ou freelancers (regra do produto).

## Proof Points
**Metrics:** nenhuma ainda. Só números do próprio produto (5 passos, 3 direções, preços de `pricing.ts`) ou medições registradas em `marketing/lancamento-instagram/provas.md`.
**Customers:** nenhum ainda.
**Testimonials:** vazio até existir depoimento real e autorizado.
**Value themes:**
| Theme | Proof |
|-------|-------|
| Fácil | 5 passos, um por tela (produto) |
| Você escolhe | 3 direções (produto) |
| Sem risco para começar | Criar é grátis (pricing.ts) |

## Goals
**Business goal:** primeiros clientes pagantes.
**Conversion action:** criar conta e começar o primeiro site em https://brotasites.com.br.
**Current metrics:** 2 sites em "aguardando aprovação", nenhum no ar (consulta somente leitura em 2026-12-15).

## Learnings
| Date | Learning | Evidence | Applies to | Status |
|------|----------|----------|------------|--------|
| | | | | |

## Changelog
- v1 (2026-12-15) — Initial context, auto-drafted from the repository and the live home page for the Instagram launch (M01).
