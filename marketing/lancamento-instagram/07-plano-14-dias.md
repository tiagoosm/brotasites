# 07 · Plano dos 14 primeiros dias e medição

Agente A7. Escrito em 2026-12-15. Nada aqui foi publicado, agendado ou enviado. Nenhuma linha de código, tabela ou registro foi criada. Leitura do banco: nenhuma (os fatos do funil vêm do código e das migrações, lidos no repositório).

Base: `provas.md` (P01 a P28), `01-tendencias.md`, `02-estrategia.md` (grade dos 9 posts e UTMs), `04-roteiros.md`, `06-publicacao.md` (data, Stories, respostas), `legenda.txt`, os entregáveis (`video-principal.mp4` de 30 s, `cortes/corte-a-gancho.mp4` de 9 s, `cortes/corte-b-passo.mp4` de 12 s, `cortes/corte-c-visuais.mp4` de 12 s), `.agents/product-marketing.md`, `docs/platform-copy.md`, `docs/categories.md`, `apps/platform/src/lib/server/trends.ts`, `apps/platform/src/app/(app)/admin/funil/page.tsx`, `apps/platform/src/components/admin/panel.tsx`, `apps/jobs/src/pipeline.ts` e `supabase/migrations/`.

Skills usadas, nesta ordem: `marketing-skills:marketing-plan` (cada item leva o estágio AARRR; plano curto, sem as 13 seções, porque o pedido é de 14 dias), `content-strategy` (uma peça forte, distribuída em vários formatos), `analytics` (UTMs em minúsculas e com hífen; eventos que servem a uma decisão), `attribution` (uma fonte da verdade, pergunta "como conheceu", pontos cegos), `ab-testing` (hipótese, uma variável, tamanho mínimo, sem espiar), `marketing-loops` (rotina com cadência, condição de agir e parada), `marketing-ideas` (comentário com valor, abordagem do fundador, comunidade), `influencer-marketing` (micro criadores, divulgação, links por criador), `community-marketing` (grupos locais, participar antes de divulgar), `directory-submissions` e `link-building` (só para a lista do que cabe depois).

## Regras deste arquivo

- Toda frase que pode ir a público traz o ID de `provas.md` entre colchetes, fora do texto a copiar. `[RÓTULO]` marca aviso de honestidade sobre a imagem. Frase sem ID é texto interno.
- CTA único: "Crie o seu grátis. Link na bio." [P03]
- Nenhum número de cliente, tempo de uso, desconto ou depoimento. `launchPrice` é `null` [P09].
- Todo limiar numérico deste plano é **hipótese de trabalho**, não dado de mercado. Os limiares foram escolhidos para decidir rápido e podem perder.
- Orçamento assumido: R$ 0. Nada pago (criador, impulsionamento, ferramenta) sem o OK do dono.

---

## 1. Calendário dos 14 dias

**D1 é o dia do lançamento.** Data sugerida em `06-publicacao.md`: quarta 16/12/2026, 19h00 (Brasília). Reserva: terça 22/12/2026, 19h00. A tabela traz as duas.

**Dias sem post no feed:** 24/12, 25/12, 31/12 e 01/01 (escolha editorial de `06-publicacao.md`), e sexta e sábado sempre que der (Buffer aponta como os piores dias, `06-publicacao.md`). Se D1 for 22/12, uma peça que cair num desses dias passa para o próximo dia livre, como indicado na coluna da reserva.

**Peças, no total:** 1 vídeo principal, 3 cortes (Stories e reaproveitamento), 3 carrosséis fixos e 1 opcional, 1 Reel de bastidor, rotina diária de 30 min. Os cortes A e C também viram os dois Reels do teste A/B (seção 5), por isso não aparecem nos Stories antes do dia do seu Reel.

**Alinhamento com a grade de `02-estrategia.md`.** Entram nos 14 dias os posts 1, 2, 3, 4 e 6 da grade (e o 7, opcional). Uma mudança: o post 6 ("O que o seu site nunca inventa") vira **Reel de bastidor** em vez de carrossel, com o mesmo título e as mesmas provas, porque o pedido é de um Reel de bastidor. Se o dono preferir carrossel, fica carrossel. O post 5 (Reel "Se você usa WhatsApp, consegue.") depende da gravação do dono no celular (`04-roteiros.md`, plano de captura) e passa para depois do D14. Os dois Reels do teste entram na grade entre os posts dela e deslocam a ordem do xadrez de cores; se a conta tiver Trial Reels, eles não aparecem no perfil e a grade fica como planejada.

| Dia | Se D1 = 16/12 | Se D1 = 22/12 | Hora | Peça e onde | Texto principal | Prova | AARRR | Link |
|---|---|---|---|---|---|---|---|---|
| D1 | qua 16/12 | ter 22/12 | 19h00 | **Reel principal** (`video-principal.mp4`), legenda final de `06-publicacao.md`, comentário fixado, 5 Stories da seção 5 de `06-publicacao.md` entre 19h00 e 19h30. Fixar o Reel no perfil | 5 passos e seu site pronto. | P01, P02, P03, P04, P05, P06 | Aquisição | bio; Stories |
| D2 | qui 17/12 | qua 23/12 | 19h00 | **Carrossel 1: "O que todo site do BrotaSites já traz"** (post 2 da grade), 1 lâmina por item e CTA no fim. Stories: compartilhar o carrossel, figurinha de link na última tela | O que todo site do BrotaSites já traz | P07, P19, P03 | Aquisição | bio; Stories |
| D3 | sex 18/12 | qui 24/12, passa para sáb 26/12 | 12h00 | **Stories: corte B** (`corte-b-passo.mp4`, 12 s), figurinha de link | O site mostra se você está aberto agora. | P19, P04, P21, [RÓTULO] | Aquisição | Stories |
| D4 | sáb 19/12 | sex 25/12, sem peça | livre | Sem post. Só a rotina, mais leve | | | | |
| D5 | dom 20/12 | sáb 26/12 (recebe os Stories do D3) | livre | Sem post. Rotina leve. Revisar a planilha da semana (seção 4) | | | | |
| D6 | seg 21/12 | dom 27/12, passa para seg 28/12 | 19h00 | **Carrossel 2: "Os 5 passos, um por um"** (post 3 da grade), tela real de cada passo [RÓTULO: "Ilustração da página do BrotaSites"]. Fixar no perfil | 5 passos e seu site pronto. Tudo fica salvo. Feche e volte quando quiser. | P04, P15, P12, P02, P21 | Ativação | bio |
| D7 | ter 22/12 | seg 28/12 | 19h00 | **Reel do teste, variante A** (`corte-a-gancho.mp4`, 9 s), mesma legenda final do D1. Depois, compartilhar nos Stories com figurinha de link | 5 passos e seu site pronto. | P01, P02, P05, P03 | Aquisição | bio; Stories |
| D8 | qua 23/12 | ter 29/12 | 19h00 | **Carrossel 3: "Como escolher entre os 3 visuais"** (post 4 da grade), imagens da Padaria do Zé [RÓTULO: "Exemplo: negócio fictício. Fotos de teste."]. Fixar no perfil | Escolha entre 3 visuais. As cores que você escolheu ficam exatas nas 3. | P05, P06, P22, P02 | Ativação | bio |
| D9 | qui 24/12 | qua 30/12 | livre | Sem post (véspera de Natal na data principal). Rotina leve | | | | |
| D10 | sex 25/12 | qui 31/12 | livre | Sem post | | | | |
| D11 | sáb 26/12 | sex 01/01, passa para sáb 02/01 | 11h00 | **Opcional: Carrossel 4 "Quanto custa, do começo ao fim"** (post 7 da grade), com a marca "pendente de revisão jurídica" visível na lâmina da garantia | Criar é grátis. Você só paga para publicar. | P03, P08, P16, P17, P10 | Receita | bio |
| D12 | dom 27/12 | sáb 02/01 (recebe o carrossel opcional do D11) | livre | Sem post. Revisar a semana (seção 4) | | | | |
| D13 | seg 28/12 | dom 03/01, passa para ter 05/01 (depois do D14, para o Reel do teste ficar na segunda, como o D7) | 19h00 | **Reel de bastidor: "O que o seu site nunca inventa"** (post 6 da grade), sem rosto, telas reais (passo 4 "Conteúdo" e a página da Padaria do Zé) [RÓTULO: "Exemplo: negócio fictício. Fotos de teste."]. Arquivo a produzir: não existe ainda | Preços, horários, endereço, contatos e depoimentos vêm só das suas respostas. Sem logo, o site ganha um monograma. | P14, P13, P15, P22 | Ativação | bio |
| D14 | ter 29/12 | seg 04/01/2027 | 19h00 | **Reel do teste, variante C** (`corte-c-visuais.mp4`, 12 s), mesma legenda final. Depois, nos Stories com figurinha de link | Antes: suas respostas. Depois: 3 visuais. | P02, P21, P22, P06, [RÓTULO] | Aquisição | bio; Stories |

Se D1 for 22/12, os Reels do teste caem em segunda 28/12 e segunda 04/01 (dias equivalentes entre si). Isso continua valendo para a regra da seção 5.

### Reaproveitamento dos cortes

| Corte | Onde mais entra | Prova |
|---|---|---|
| A (gancho, 9 s) | Reel do teste (D7); Stories no D7; destaque "Como funciona" | P01, P02, P05, P03 |
| B (passo 5, 12 s) | Stories no D3; destaque "Como funciona"; material da abordagem à mão para quem tem horário de atendimento (seção 2) | P04, P19, P07, P03 |
| C (3 visuais, 12 s) | Reel do teste (D14); Stories no D14; **o exemplo pronto** enviado na abordagem à mão (seção 2), porque já traz o rótulo "Exemplo: negócio fictício. Fotos de teste." na tela | P02, P06, P05, P22 |

### Rotina diária de 30 min (loop manual)

Cadência: todo dia do D1 ao D14, inclusive feriados, em versão leve (só responder) nos dias marcados "sem post".

| Bloco | Tempo | O que fazer | Para quando agir | Para quando parar |
|---|---|---|---|---|
| Responder | 10 min | Comentários e DMs, com o roteiro da seção 7 de `06-publicacao.md` | **Prazo de resposta (hipótese):** na primeira hora depois de cada post, em até 15 min; entre 8h e 20h, em até **2 horas**; o que chegar depois das 20h, até 10h do dia seguinte | Pergunta fora do roteiro: "Vou confirmar e te respondo por aqui." e levar ao dono (`06-publicacao.md`) |
| Comentar com valor | 15 min | Até 5 comentários por dia em posts recentes de perfis comerciais de negócios locais dos tipos da seção 2. O comentário fala do post deles, não do BrotaSites. Sem link, sem "chama na DM", sem copiar e colar o mesmo texto | Só em post que dê para comentar com algo verdadeiro e específico | Se o perfil não responde nem interage depois de 2 comentários, não insistir |
| Registrar | 5 min | Planilha do dia (seção 4): números do post do dia anterior, perguntas novas (vão para "Customer Language" em `.agents/product-marketing.md`), respostas da pergunta "Como você conheceu o BrotaSites?" (seção 3) | Todo dia | Nunca registrar nome, telefone ou @ de pessoa física; só o texto da dúvida |

Exemplos de comentário com valor (tom da marca; texto da conta @brotasites; nada sobre o produto, por isso sem ID):

```
Esse horário de sábado ajuda muito quem trabalha a semana toda.
```

```
Bonita essa vitrine. Dá vontade de passar aí ainda hoje.
```

```
Gostei de ver o preço junto da foto. Responde a pergunta antes de ela chegar.
```

Comentário vazio ("Top", "Lindo") e comentário que vende ("Quer um site?") ficam de fora: o primeiro não ajuda ninguém e o segundo é spam.

---

## 2. Um quarto do plano: os 10 primeiros clientes por fora do algoritmo

Um quarto do tempo do plano vai aqui: um bloco de 30 min em cada dia útil, além da rotina. Meta do dono: **10 sites publicados e pagos** (pagamento Stripe em modo real; seção 3). É meta, não previsão: não há dado de conversão para prever nada.

O que medir nesta frente, toda semana (são indicadores de esforço e de passagem; a meta final é a de cima): negócios abordados, permissões dadas, exemplos enviados, links enviados, sites começados, direções escolhidas, sites publicados.

### Calendário da abordagem

- Dias úteis do D1 ao D14 (com D1 = 16/12): 16, 17, 18, 21, 22, 23, 28 e 29/12. Até **5 negócios novos por dia** (hipótese de ritmo que uma pessoa sustenta à mão), ou seja, até 40 no período.
- **Dezembro pesa.** Padaria, confeitaria, doces e salgados para festas trabalham no limite antes do Natal (hipótese, sem dado). Do D1 ao D8, priorizar serviços (automotivo, casa, beleza fora do horário de pico, pet); alimentação a partir de 28/12.

### 30 tipos de negócio x cidades

Critério dos tipos: só categorias do catálogo (`docs/categories.md`), de famílias com revisão padrão, sem temas bloqueados e sem categorias de revisão reforçada ou obrigatória (fora: saúde regulada, advocacia, consultoria e coaching, suplementos, bebidas alcoólicas, cuidadores, chaveiro, guincho, desentupidora, mudanças e fretes). Também fora: categorias em que fotos de crianças são o centro (creche, festas infantis), para não abrir a regra de autorização de menores nos primeiros clientes.

Critério das cidades (**o dono escolhe**):

- **Cidade A:** onde o dono mora. Dá para visitar e conversar pessoalmente, o que vale mais que qualquer mensagem.
- **Cidade B:** uma cidade vizinha à A, onde o dono tenha algum contato (amigo, cliente antigo, família) para pedir indicação.
- **Cidade C:** a capital do estado do dono, ou a maior cidade da região, com mais negócios ativos no Instagram.
- Em todas: negócios com perfil comercial ativo no Instagram e **sem site na bio** (só WhatsApp, link de catálogo ou nada).

| # | Tipo de negócio (catálogo) | Família | Cidade | Quando abordar |
|---|---|---|---|---|
| 1 | Barbearia | Beleza | A | D1 a D8 |
| 2 | Salão de beleza | Beleza | A | D1 a D8, fora do pico |
| 3 | Manicure e pedicure | Beleza | B | D1 a D8 |
| 4 | Sobrancelha e cílios | Beleza | A | D1 a D8 |
| 5 | Maquiadora | Beleza | C | D1 a D8 |
| 6 | Estética facial e corporal | Beleza | C | D1 a D8 |
| 7 | Studio de tatuagem e piercing | Beleza | C | D1 a D14 |
| 8 | Oficina mecânica | Automotivo | A | D1 a D14 |
| 9 | Lava-jato e estética automotiva | Automotivo | B | D1 a D14 |
| 10 | Borracharia e troca de óleo | Automotivo | B | D1 a D14 |
| 11 | Auto elétrica | Automotivo | A | D1 a D14 |
| 12 | Eletricista | Casa e serviços técnicos | A | D1 a D14 |
| 13 | Pintor e reformas | Casa e serviços técnicos | B | D1 a D14 |
| 14 | Marcenaria | Casa e serviços técnicos | C | D1 a D14 |
| 15 | Ar-condicionado | Casa e serviços técnicos | C | D1 a D14 |
| 16 | Jardinagem e paisagismo | Casa e serviços técnicos | B | D1 a D14 |
| 17 | Banho e tosa | Pet | A | D1 a D14 |
| 18 | Pet shop | Pet | B | D1 a D14 |
| 19 | Fotógrafo de eventos | Eventos e criativos | C | D1 a D14 |
| 20 | Artesanato e ateliê | Eventos e criativos | A | D1 a D14 |
| 21 | Decoração e cerimonial | Eventos e criativos | C | D1 a D14 |
| 22 | Floricultura | Comércio local | A | depois de 26/12 |
| 23 | Presentes e personalizados | Comércio local | B | depois de 26/12 |
| 24 | Roupas e boutique | Comércio local | C | depois de 26/12 |
| 25 | Padaria | Alimentação | A | a partir de 28/12 |
| 26 | Confeitaria e bolos por encomenda | Alimentação | B | a partir de 28/12 |
| 27 | Marmitaria | Alimentação | A | a partir de 28/12 |
| 28 | Cafeteria | Alimentação | C | a partir de 28/12 |
| 29 | Açaí e sorveteria | Alimentação | B | a partir de 28/12 |
| 30 | Lanchonete e hamburgueria | Alimentação | C | a partir de 28/12 |

### Regras da abordagem à mão

- **Sem automação, sem spam, sem raspagem, sem comprar lista.** O dono encontra cada negócio olhando o perfil, um por um, e escreve cada mensagem.
- **Só contato público comercial.** Vale o número de WhatsApp ou o e-mail que o próprio negócio publica para atender clientes (no perfil comercial do Instagram, na placa ou no perfil de empresa no mapa). Número pessoal, número achado em grupo ou indicado por terceiro sem o OK do dono do negócio: não usar.
- **Uma mensagem sem resposta e fim.** Se não responder, não escrever de novo, por nenhum canal. Se disser não, agradecer e não escrever mais.
- **Ordem de preferência do primeiro contato:** (1) pessoalmente, na cidade A; (2) DM do Instagram para o perfil comercial; (3) WhatsApp comercial publicado. No WhatsApp a mensagem sai do número do dono, porque o BrotaSites não tem número público (`06-publicacao.md`).
- **LGPD (dados mínimos).** Registrar só o nome do negócio, onde o contato estava publicado, a data da mensagem e a resposta (sim, não, sem resposta). Apagar o registro de quem disse não ou não respondeu ao fim do D14, guardando só o nome do negócio numa lista de "não contatar". Base legal pretendida: legítimo interesse, com uma mensagem só e saída fácil: **a confirmar com o advogado** (`docs/legal-compliance.md` não trata de prospecção).
- **Política do WhatsApp: a verificar.** A política de mensagens comerciais do WhatsApp pede, pelo que se costuma relatar, que a empresa tenha permissão antes de iniciar conversa. A página oficial (business.whatsapp.com/policy) não abriu nesta sessão (acesso bloqueado). Até o dono conferir, preferir o contato pessoal e a DM do Instagram, e usar o WhatsApp só com o número que o negócio publica para atendimento.
- **Contradição para o dono decidir.** `06-publicacao.md` diz "Mensagem a quem não escreveu primeiro: não mandar." Este plano propõe uma mensagem a quem não escreveu, pedindo permissão antes de qualquer link. As duas regras não cabem juntas. Até o dono decidir, vale a de `06-publicacao.md` para o WhatsApp e esta seção só roda pessoalmente e por DM do Instagram.

### Mensagem curta (WhatsApp ou DM): permissão primeiro, sem link

Primeira mensagem [P01, P04]:

```
Oi, tudo bem? Aqui é o [nome do dono], do BrotaSites. Vi o perfil do [nome do negócio]. No BrotaSites, você faz o site do seu negócio em 5 passos. Posso te mandar um exemplo de site pronto? Se não for a hora, é só me dizer e eu não escrevo mais.
```

Se a pessoa disser que sim, mandar o corte C (`cortes/corte-c-visuais.mp4`) ou as 3 imagens da Padaria do Zé, com esta mensagem [P22, P05, P06, P02, RÓTULO]:

```
Obrigado. Este é um exemplo com um negócio fictício, a Padaria do Zé, com fotos de teste. As 3 opções saíram das mesmas respostas: Do seu jeito, Um passo além e Outro caminho. As cores escolhidas ficam exatas nas 3.
```

Logo depois [P03]:

```
Quer o link para criar o seu? Criar é grátis. Você só paga para publicar.
```

Se disser que sim [P04, P12]:

```
Aqui está: [link com UTM de abordagem, seção 3]
São 5 passos, um por tela. Tudo fica salvo. Feche e volte quando quiser.
```

Se disser que não:

```
Tudo bem. Obrigado pela resposta. Bom trabalho por aí.
```

Sem resposta: nada. Perguntas no meio da conversa: respostas da seção 7 de `06-publicacao.md`, sem improvisar preço, prazo ou recurso.

### Convite para mostrar o exemplo pronto, pessoalmente

Na cidade A, o dono pode levar o exemplo no celular. Fala sugerida [P22, P05, P03]:

```
Posso te mostrar um exemplo de site pronto? É de um negócio fictício, a Padaria do Zé, com fotos de teste. Criar o seu é grátis. Você só paga para publicar.
```

Mostrar o corte C ou as imagens com o rótulo visível. Nunca dizer que a Padaria do Zé é cliente.

### Micro criadores locais

- **Quem:** perfis de dicas da cidade (onde comer, onde cortar o cabelo, o que fazer), com público da própria cidade A, B ou C. Olhar quem comenta: tem de ser gente da cidade e, de preferência, gente que tem negócio.
- **Abordagem:** 1:1, citando um post específico do criador. Sem formulário em massa.
- **O que propor primeiro (sem custo):** o criador conhece um negócio da cidade que precisa de site e apresenta o BrotaSites a ele. Ou um post em colaboração (Collab) com o primeiro cliente real que autorizar, nunca com caso inventado (`01-tendencias.md`, padrão 7).
- **Nada pago sem o OK do dono.** Isso inclui dinheiro, plano de presente e qualquer troca.
- **Divulgação, sempre que houver qualquer vínculo** (pagamento, presente, plano grátis, parentesco): o post leva "#publi" ou "publicidade" visível no começo da legenda e no vídeo, e o rótulo "Parceria paga" do Instagram ligado. Referência: Guia de Publicidade por Influenciadores Digitais do CONAR (texto não aberto nesta sessão; **a verificar** a versão atual) e a ferramenta de parceria paga do Instagram (nome e disponibilidade **a verificar** no app). O BrotaSites também responde pela divulgação: conferir o post no ar.
- **O que o criador pode dizer:** só frases de `provas.md`, nas palavras dele. Não pode dizer que é cliente se não for, nem citar tempo, resultado ou número.
- **Link por criador:** UTM próprio (seção 3), com o nome do perfil em `utm_content`.

### Comunidade

- **Onde:** associação comercial ou CDL das cidades A, B e C, eventos e grupos de empreendedores (presenciais ou de WhatsApp e Facebook) onde o dono já participa ou é convidado.
- **Como:** participar antes de divulgar. Responder dúvidas sobre ter presença na internet sem citar o produto. Pedir licença ao administrador antes de qualquer post sobre o BrotaSites, e seguir a regra do grupo. Nunca pegar números do grupo para mandar mensagem.
- **Primeiro cliente real:** pedir autorização por escrito para mostrar o site dele, registrar em `provas.md` antes de ir ao ar, e só então propor o Collab.

---

## 3. Medição

### UTMs padronizados

Regras: tudo em minúsculas, palavras com hífen, uma grafia por origem, nenhum dado pessoal no link. `utm_campaign=ig-lancamento-2026-12` em todos. Bio e Stories são os de `02-estrategia.md`, sem mudança; DM e WhatsApp de resposta são os propostos em `06-publicacao.md`; os demais são propostos aqui e entram com o OK do dono.

| Uso | utm_source | utm_medium | utm_content | Link completo |
|---|---|---|---|---|
| Link na bio | instagram | social | bio | `https://brotasites.com.br/?utm_source=instagram&utm_medium=social&utm_campaign=ig-lancamento-2026-12&utm_content=bio` |
| Figurinha de link nos Stories | instagram | social | stories | `https://brotasites.com.br/?utm_source=instagram&utm_medium=social&utm_campaign=ig-lancamento-2026-12&utm_content=stories` |
| Resposta por DM do Instagram (a pessoa escreveu primeiro) | instagram | social | dm | `https://brotasites.com.br/?utm_source=instagram&utm_medium=social&utm_campaign=ig-lancamento-2026-12&utm_content=dm` |
| Resposta por WhatsApp (a pessoa escreveu primeiro) | whatsapp | mensagem | dm | `https://brotasites.com.br/?utm_source=whatsapp&utm_medium=mensagem&utm_campaign=ig-lancamento-2026-12&utm_content=dm` |
| Abordagem à mão por WhatsApp (seção 2) | whatsapp | mensagem | abordagem | `https://brotasites.com.br/?utm_source=whatsapp&utm_medium=mensagem&utm_campaign=ig-lancamento-2026-12&utm_content=abordagem` |
| Abordagem à mão por DM do Instagram (seção 2) | instagram | social | abordagem | `https://brotasites.com.br/?utm_source=instagram&utm_medium=social&utm_campaign=ig-lancamento-2026-12&utm_content=abordagem` |
| Micro criador (um link por criador) | instagram | criador | nome-do-perfil | `https://brotasites.com.br/?utm_source=instagram&utm_medium=criador&utm_campaign=ig-lancamento-2026-12&utm_content=nome-do-perfil` |
| Grupo de comunidade (um link por grupo) | whatsapp ou facebook | comunidade | nome-do-grupo | `https://brotasites.com.br/?utm_source=whatsapp&utm_medium=comunidade&utm_campaign=ig-lancamento-2026-12&utm_content=nome-do-grupo` |

Antes de usar, abrir cada link no celular e conferir que a home abre com o endereço inteiro.

**Limitação, em uma linha: hoje esses UTMs não ficam guardados em lugar nenhum que a equipe consulte.** A plataforma não tem análise de visitas e não grava UTM. Além disso, "Criar meu site" sem sessão leva a `/cadastro?voltar=%2Fcriar` (`provas.md`), e o UTM não segue nesse caminho. Os links saem marcados mesmo assim, para que, se o dono decidir guardar a origem no futuro, os links já publicados estejam certos. Nos 14 dias, o que se vê por link é só o que o Instagram mostra: toques no link da bio e nas figurinhas, por post e por Story.

### Eventos mínimos do funil: o que existe hoje e onde

Leitura do código e das migrações em 2026-12-15. Nenhuma consulta foi feita ao banco.

| Evento | Existe? | Onde | Observação |
|---|---|---|---|
| Visita à home | **FALTA** | Nenhum lugar | Sem ferramenta de análise. O substituto parcial são os toques no link do Instagram, que contam cliques, não visitas |
| Conta criada | Existe | `auth.users` (`created_at`, confirmação de e-mail); painel "Contas" (`/admin/contas`) | Não diz de onde a pessoa veio |
| Início do formulário | Existe | `sites.created_at`: a linha do site nasce quando a pessoa, já com conta, começa em `/criar` (`createSite` em `apps/platform/src/lib/sites.ts`, função `server_create_site`). No painel: "Funil > Tendências" (`/admin/funil`, "Sites começados", que inclui os apagados via `site_removals`) e "Números do funil" (`/admin/visao-geral`, estágio "Criado") | O clique em "Criar meu site" antes do cadastro não é registrado: **FALTA** |
| Passo concluído | Parcial | `site_configs.completed`: lista dos passos concluídos pelo nome curto (`negocio`, `marca`, `secoes`, `conteudo`, `contato`), com `site_configs.updated_at` da última mudança | Só o estado de agora, sem data por passo e sem histórico. Não dá para saber em que dia cada passo foi concluído nem ver abandono ao longo do tempo: **FALTA** um evento datado por passo |
| Site criado | Existe | É o mesmo registro do início do formulário (`sites`): neste produto o site nasce no primeiro passo, não no fim. Status em `sites.status` (`draft` e seguintes) | Para separar "começou" de "terminou os 5 passos", usar "Direções pedidas" |
| Direções pedidas | Existe | `site_events.kind = 'directions_requested'` (gravado pela função do banco ao enviar as respostas); `sites.status = 'generating_directions'` | Não aparece como estágio próprio no painel |
| Direções prontas | Existe | `site_events.kind = 'directions_ready'` (`apps/jobs/src/pipeline.ts`); painel "Números do funil", estágio "Direções prontas" | |
| Direção escolhida | Existe | `site_events.kind = 'direction_chosen'`; painel "Números do funil", estágio "Direção escolhida" | |
| Site montado | Existe | `site_events.kind = 'site_built'`; `/admin/funil`, "Sites prontos (gerados)"; estágio "Site montado" | |
| Aprovado pelo cliente | Existe | `site_events.kind = 'approved'`; estágio "Aprovado" | Os 2 sites de hoje estão antes disso, em `awaiting_approval` |
| Pagamento | Existe | `payments` (`provider = 'stripe'`, `livemode`, `status = 'paid'`, `plan`, `amount_cents`, `paid_at`); `site_events.kind = 'payment_confirmed'`; painel "Receita" (só modo real, `livemode = true`, `trends.ts`) e estágio "Pago" | Pagamentos de teste não entram na receita do painel |
| Site no ar | Existe | `site_events.kind = 'published'` (`pipeline.ts`); `/admin/funil`, "Sites publicados" | **Correção do levantamento:** em `site_events` o tipo gravado é `published`. `site_published` é o tipo do **aviso** ao cliente (tabela de avisos, migrações de notificações), não do evento do site |
| Origem do cliente (UTM ou "como conheceu") | **FALTA** | Nenhum lugar | Ver atribuição abaixo |

### O que falta, como sugestão de passo futuro (o dono decide; nada criado)

1. **Guardar a origem da primeira visita junto da conta.** Levar os parâmetros UTM pela ida ao cadastro e gravar na conta no momento do cadastro. Decisão do dono: isso pode ser feito sem cookie, mas muda a política de privacidade (texto com o advogado).
2. **Evento datado por passo concluído** (por exemplo, um `site_events` por passo), para ver onde as pessoas param.
3. **Contagem de visitas na plataforma.** Hoje não existe. Se o dono quiser, comparar opções de contagem sem cookie nas documentações oficiais (preço, privacidade, onde os dados ficam): **a verificar**, nada escolhido aqui.
4. **Pergunta "Como você conheceu o BrotaSites?"**, opcional e com resposta livre, no cadastro ou no envio das respostas. Também muda texto da plataforma e a política de privacidade.
5. **Lembrete de regra:** os sites dos clientes continuam sem análise, sem cookies e sem pedidos externos (CLAUDE.md, "Product rules"). Qualquer decisão acima vale só para a plataforma, e é decisão do dono.

### Atribuição nos 14 dias (com a limitação marcada)

**Limitação:** sem UTM guardado e sem análise de visitas, não é possível ligar um site começado a um post. A atribuição destes 14 dias é por **janela de tempo** mais a **pergunta feita à mão**, e serve para orientar, não para provar.

- **Fonte da verdade da contagem:** o banco, pelo painel. Sites começados (`/admin/funil`) e pagamentos em modo real (Receita). O Instagram explica de onde veio a atenção; não redefine quantos sites houve.
- **Janela:** para cada post, contar os sites começados nas 48 horas seguintes (hipótese de janela) e comparar com a base dos 14 dias anteriores ao D1 (hoje: 2 sites, ambos em `awaiting_approval`). Janelas que se sobrepõem (dois posts em menos de 48 h) ficam juntas e não se dividem.
- **Pergunta à mão:** em toda conversa de DM ou WhatsApp em que a pessoa escreveu ou aceitou conversar, perguntar uma vez, no fim:

```
Uma curiosidade: como você conheceu o BrotaSites?
```

  Resposta livre, anotada sem nome. Não perguntar por e-mail: os e-mails da conta são só os da própria conta, e e-mail novo ao cliente só quando ele precisa agir (CLAUDE.md, "Product rules").
- **Pontos cegos:** quem viu o Reel e digitou o endereço depois, quem recebeu o link por um amigo, quem pesquisou o nome. Vão aparecer como "sem origem". Isso é normal e não quer dizer que o post falhou.

---

## 4. Métricas por post, onde ver e regra de decisão

Os nomes dos menus do Insights abaixo são os que costumam aparecer e estão **a verificar no app**: mudam entre versões. Caminho geral: no post, "Ver insights"; na conta, "Painel profissional" e "Insights da conta".

| Métrica | Como calcular | Onde ver | Vale para |
|---|---|---|---|
| Alcance | Contas alcançadas; separar seguidores e não seguidores | Insights do post, "Visão geral" ou "Alcance" | Todos |
| Retenção até 3 s | % de quem ainda assiste aos 3 s, no gráfico de retenção | Insights do Reel, gráfico de retenção | Reels |
| Retenção até o fim | % no último segundo do gráfico; também o tempo médio de visualização | Insights do Reel, gráfico de retenção | Reels |
| Taxa de pulo | % de quem passou o vídeo nos primeiros segundos (o Instagram mostra pronta; `01-tendencias.md`, padrão 1) | Insights do Reel | Reels |
| Compartilhamentos por mil contas alcançadas | compartilhamentos ÷ contas alcançadas × 1.000 | Insights do post, "Interações" | Todos |
| Salvamentos por mil contas alcançadas | salvamentos ÷ contas alcançadas × 1.000 | Insights do post, "Interações" | Todos (pesa mais em carrossel) |
| Visitas ao perfil | número absoluto | Insights do post, "Atividade do perfil" | Todos |
| Toques no link | toques em links externos (bio) atribuídos ao post; nos Stories, toques na figurinha | Insights do post, "Atividade do perfil"; Insights de cada Story | Todos |
| Sites começados na janela | sites com `created_at` nas 48 h depois do post | `/admin/funil`, por dia | Todos |

Planilha: uma linha por peça, com data, hora, formato, gancho, as métricas acima lidas **7 dias depois** de publicar (todas na mesma idade), e a coluna "decisão".

### Quando NÃO tirar conclusão (amostra pequena)

Hipóteses de trabalho, escritas antes de ver os números:

- Não comparar dois posts antes de **cada um** ter pelo menos **1.000 contas alcançadas** e **7 dias** no ar.
- Não comparar formatos diferentes entre si (Reel com carrossel). Comparar Reel com Reel e carrossel com carrossel.
- Taxa por mil com menos de **10 ocorrências** no numerador (por exemplo, 4 compartilhamentos) é ruído: anotar, não decidir.
- Com 1.000 visualizações por post e taxa de pulo perto de 50%, só diferenças de **uns 6 pontos percentuais** ou mais se distinguem do acaso (conta: erro padrão da diferença de duas proporções, 95% de confiança e 80% de poder). Diferença menor que isso é empate.
- Na primeira semana, a conta não tem média própria. A referência é o Reel principal do D1, não um número de mercado.

### Regra de decisão (hipóteses)

Referência: a mediana dos posts do mesmo formato publicados até ali (nos primeiros dias, o post 1 do formato).

| Decisão | Condição (todas as amostras acima do mínimo) | O que fazer |
|---|---|---|
| **Repetir** | Compartilhamentos mais salvamentos por mil contas alcançadas **pelo menos 1,5 vez** a referência, e toques no link iguais ou maiores; em Reel, taxa de pulo igual ou menor | Fazer outra peça com o mesmo gancho ou o mesmo tema, mudando uma coisa só |
| **Manter** | Entre 0,5 e 1,5 vez a referência | Seguir a grade sem mudar |
| **Cortar** | **Até 0,5 vez** a referência em **dois posts seguidos** do mesmo ângulo, ou taxa de pulo pelo menos 6 pontos acima da referência em dois Reels seguidos | Tirar o ângulo da grade seguinte; registrar o motivo em `.agents/product-marketing.md`, "Learnings" |

Abaixo do mínimo de amostra, a decisão é sempre **manter**, com a anotação "inconclusivo".

### Revisão semanal (loop manual)

Nos dias D5 (ou D6) e D12: 30 min. Ler a planilha, aplicar a regra acima, contar os sites começados por janela, juntar as respostas de "como conheceu" e as dúvidas novas. Saída: uma linha por decisão em "Learnings". Se nada passou do mínimo de amostra, a saída é "nada a decidir", e isso é resultado válido.

---

## 5. Teste A/B de dois ganchos

**Hipótese.** Porque o conselho de `02-estrategia.md` discordou sobre a abertura (mecanismo ou resultado visível), acreditamos que abrir mostrando o resultado (corte C: "Antes: suas respostas. Depois: 3 visuais." [P02, P21, P22]) faz menos gente pular o Reel do que abrir com o slogan (corte A: "5 passos e seu site pronto." [P01]). Saberemos quando a taxa de pulo do corte C for pelo menos 6 pontos percentuais menor que a do corte A.

- **Variável:** o gancho (os primeiros segundos do corte). Legenda igual nos dois: a legenda final de `06-publicacao.md`. Mesma hora (19h00), mesmo tipo de dia.
- **Métrica principal:** taxa de pulo. **Secundárias:** retenção até 3 s, compartilhamentos por mil contas alcançadas. **Guarda:** toques no link (o corte vencedor não pode trazer menos toques por mil contas alcançadas).
- **Com Trial Reels (se a conta tiver; elegibilidade a verificar no app, `01-tendencias.md`, padrão 7):** publicar os dois como Trial Reels no mesmo dia e na mesma hora (D7). Eles vão só para quem não segue a conta. Ler os números em 72 horas. O vencedor vai para o perfil; o outro fica arquivado.
- **Sem Trial Reels (o mais provável numa conta nova):** corte A no D7 e corte C no D14, os dois no mesmo dia da semana e às 19h00.
- **Limitações do caminho sem Trial Reels:** as duas semanas não são iguais (a do Natal está no meio), a conta tem mais seguidores no D14 do que no D7, o Instagram entrega cada post de um jeito, e os cortes também mudam no corpo e na duração (9 s e 12 s). Por isso a retenção até o fim não entra na decisão, e o resultado é **indicação, não prova de causa**.
- **Regra de parada:** ler cada variante **7 dias** depois de publicar (ou 72 horas no caso de Trial Reels), uma vez só, sem espiar antes. Se cada uma tiver pelo menos **1.000 visualizações** e a diferença na taxa de pulo for de 6 pontos ou mais, o gancho que perdeu sai da próxima rodada. Se a diferença for menor, empate: escolher pelo critério da marca (o slogan, ponto de Sharp em `02-estrategia.md`). Se alguma variante ficar abaixo de 1.000 visualizações em 7 dias, o teste é **inconclusivo**: não escolher vencedor e repetir quando a conta tiver Trial Reels.
- **Registro:** hipótese, datas, números das duas, decisão e motivo, em `.agents/product-marketing.md`, "Learnings".

---

## 6. Depois dos 14 dias: diretórios e links que cabem (listar, não fazer)

Nada abaixo foi feito. Cada item depende do OK do dono e de conferir as regras do próprio site no dia.

**Antes de qualquer cadastro:** os diretórios funcionam melhor quando o link cai numa página que explica bem o produto. Hoje a home faz esse papel. Páginas de comparação com concorrentes ficam de fora: o produto não compara com concorrentes.

| O que | Por que cabe | Cuidado |
|---|---|---|
| Página da empresa no Reclame Aqui | É onde muita gente no Brasil confere se uma empresa é séria | Reivindicar o perfil e responder tudo; regras e custo **a verificar** |
| Perfil de empresa no mapa do Google | Busca pelo nome | Exige endereço ou área de atendimento; um serviço só on-line pode não ser elegível: **a verificar** |
| Página da empresa no LinkedIn e no Crunchbase | Fontes que buscadores e assistentes de IA leem | Só dados verdadeiros; sem número de clientes |
| Diretórios de associados da associação comercial ou CDL das cidades A, B e C | Público local e link de site confiável da região | Pode exigir ser associado (custo **a verificar**) |
| AlternativeTo e SaaSHub | Diretórios de software com página por produto | Descrição sem comparação com marca nomeada |
| Product Hunt e BetaList | Lançamento para público de tecnologia | Público em inglês, pouco alinhado com o dono de negócio daqui; prioridade baixa |
| Menções sem link | Quando alguém citar o BrotaSites (matéria local, blog, podcast), pedir o link | Uma mensagem só, educada |
| Listas em português de "como fazer o site do seu negócio" | Páginas que buscadores e assistentes de IA citam para a pergunta | Pedir avaliação honesta; nunca pagar por link sem a marcação de patrocinado |
| Entrevista em podcast ou canal local de empreendedorismo | Alcance emprestado, com público certo | O que for dito segue `provas.md` |
| Artigo como especialista em blog do Sebrae regional ou de associação comercial | Autoridade e link de site confiável | Conteúdo útil, sem anúncio; regras do site **a verificar** |

**Fora, de propósito:** selo ou link "feito com BrotaSites" nos sites dos clientes (os sites não têm marca d'água; CLAUDE.md, "Commercial model"), compra de links, redes de blogs, pacotes pagos de cadastro em diretórios, e cadastro automático em massa.

---

## Pendências para o dono

1. **WhatsApp para quem não escreveu primeiro:** este plano propõe, `06-publicacao.md` proíbe. Decidir. Conferir também a política de mensagens comerciais do WhatsApp (página oficial não aberta nesta sessão).
2. **Cidades A, B e C** da seção 2.
3. **UTMs novos** (abordagem, criador, comunidade): aprovar.
4. **Post 6 como Reel de bastidor** em vez de carrossel, e quem produz o arquivo (não existe ainda).
5. **Carrossel 4 opcional** ("Quanto custa") no D11 ou depois do D14.
6. **Passos futuros de medição** (seção 3, "O que falta"): nenhum foi criado. Cada um muda a plataforma e, alguns, a política de privacidade.
7. **A verificar no app:** Trial Reels, nomes dos menus do Insights, rótulo de parceria paga, Collab. **A verificar com o advogado:** base legal da abordagem à mão (LGPD) e a versão atual do guia do CONAR.
8. **Correção no levantamento do funil:** em `site_events`, o site no ar é `published`; `site_published` é o aviso ao cliente.
