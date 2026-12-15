# 02 · Estratégia e posicionamento do perfil

Agente A2. Escrito em 2026-12-15. Base: `.agents/product-marketing.md`, `provas.md`, `perguntas-ao-dono.md`, `docs/platform-copy.md`, `apps/platform/src/config/pricing.ts`, `apps/platform/src/content/faq.ts` e a seção "O que todo site tem" da home (`apps/platform/src/app/(site)/[session]/page.tsx`).

Regra deste arquivo: toda frase que pode ir a público (vídeo, capa, legenda, bio, destaque, carrossel) traz entre colchetes o ID de `provas.md` que a sustenta. Frase sem ID é texto interno, não vai ao ar.

Fatos que valem para tudo abaixo:

- A criação de sites está aberta em produção (`provas.md`, seção "A criação de sites está aberta em produção?").
- `launchPrice` é `null` nos 3 planos [P09]. Não há oferta de lançamento, desconto nem preço riscado.
- Nenhum cliente, número, depoimento ou site no ar existe. Nada de prova social, contagem de usuários ou "já são X negócios".
- Nenhuma medição de tempo existe. Nenhum texto público cita minutos.
- Não há escassez verdadeira com limite verificável. Nenhum texto público cria prazo ou vaga.

---

## 1. Público do vídeo

> **Hipótese.** A pessoa abaixo é fictícia e foi montada a partir do contexto de produto (`.agents/product-marketing.md`: casos de uso, objeções, tensões) e dos exemplos de negócio da home. Não vem de entrevista. Vale até existirem pelo menos 5 conversas com donos de negócio reais; depois, trocar as frases da seção "Como ela fala" pelas palavras deles e registrar em `.agents/product-marketing.md`, "Customer Language".

### Persona fictícia: "Rita Exemplo"

| Campo | Hipótese |
|---|---|
| Nome | Rita Exemplo (personagem fictícia, nome inventado para este documento) |
| Negócio | Estúdio de sobrancelha e unhas, ela e mais uma profissional |
| Cidade | Uma cidade média do interior de São Paulo (a cidade não importa para a mensagem; serve para imaginar a rotina) |
| Idade | 38 anos |
| Há quanto tempo | 6 anos com o estúdio; antes atendia em casa |
| Onde está hoje na internet | Instagram do estúdio (fotos de trabalhos), WhatsApp Business para agendar, perfil no mapa feito por uma cliente |
| Site | Nunca teve. Um sobrinho começou um e não terminou |

**Rotina (hipótese).** Abre às 9h, atende até 19h com intervalos curtos. Responde o WhatsApp entre um atendimento e outro, quase sempre as mesmas perguntas: endereço, horário, preço da sobrancelha, se atende sábado. Olha o Instagram à noite, no sofá, com o celular. É ali, rolando o feed e os Reels, que o vídeo encontra a Rita. Ela usa o celular para tudo e quase nunca abre um computador.

**O que ela quer de verdade (trabalho a fazer).**

1. Parar de responder a mesma coisa dez vezes por dia: ter um link com horário, endereço, serviços e WhatsApp.
2. Parecer um negócio sério quando alguém pesquisa o nome do estúdio.
3. Resolver isso sozinha, sem depender de ninguém e sem mensalidade.

**O que trava a Rita.**

- "Não sou de tecnologia." Medo de travar no meio.
- "Vai sair caro." Medo de mensalidade escondida.
- "Vou começar e não vou terminar." Já aconteceu uma vez.
- "Vai ficar com cara de modelo pronto, igual a todo mundo."

**Como ela fala (frases que ela diria; hipótese, não citação de cliente).**

- "Me manda o endereço?" (o que ela mais lê no WhatsApp)
- "Eu até queria um site, mas não tenho cabeça pra isso agora."
- "Quanto vai sair por mês?"
- "Meu sobrinho ia fazer, mas ficou pela metade."
- "O Instagram já resolve, né?"
- "Se for pelo celular, eu faço."
- "Quero uma coisa com a cara do estúdio."

**O que o vídeo precisa fazer com a Rita em poucos segundos.** Mostrar que é pelo celular, que é respondendo, que ela escolhe o visual e que começar não custa nada. Se ela pensar "isso eu consigo", o vídeo cumpriu o papel.

**Quem o vídeo não tenta convencer (anti-persona).** Quem quer loja virtual com carrinho, blog, formulário de contato ou mexer em código. Não falar com essas pessoas evita expectativa errada.

---

## 2. Mensagem, promessa, oferta, motivo e CTA

### A única mensagem do vídeo

**Você faz o site do seu negócio respondendo, pelo celular, e escolhe o visual antes de pagar qualquer coisa.**

(Frase interna, para orientar roteiro e edição. A versão pública é a promessa abaixo.)

### A promessa (oficial, sem mudar uma palavra)

- **"5 passos e seu site pronto."** [P01]
- **"Responda, escolha entre 3 visuais e publique."** [P02]

As duas aparecem juntas sempre que houver espaço. A segunda é obrigatória porque o slogan sozinho pode dar a entender que o site sai pronto sem escolher e aprovar (`docs/platform-copy.md`, "The slogan is the structure").

### A oferta honesta

- **"Criar é grátis. Você só paga para publicar."** [P03]
- Se perguntarem o preço: Essencial R$ 197, Completo R$ 297, Premium R$ 497, pagamento único, 12 meses de hospedagem [P08]. Renovação opcional por ano: R$ 79, R$ 149, R$ 249 [P17].
- Se perguntarem sobre desistir: "7 dias para desistir com devolução" [P10], texto exato do site, que ainda marca "pendente de revisão jurídica". Não destacar no vídeo (decisão já registrada em `perguntas-ao-dono.md`, pergunta 9).

Leitura pela equação de valor (skill `offers`): o produto já é forte em "esforço" (responder em vez de montar [P11]) e em "risco" (grátis até publicar [P03]). O ponto fraco é a "probabilidade percebida": não há cliente nem depoimento. A resposta honesta a isso é **mostrar o produto de verdade** (telas reais, as 3 direções reais geradas pelo motor), não inventar prova.

### Motivo para agir agora (sem falsa urgência)

Não existe prazo, vaga nem preço que acaba. O motivo verdadeiro é que **começar não custa nada e não prende**:

- "Criar é grátis." [P03]
- "Tudo fica salvo. Feche e volte quando quiser." [P12]

Em uma linha pública: **"Comece hoje. Tudo fica salvo, e você só paga para publicar."** [P12, P03]

Psicologia por trás (skill `marketing-psychology`): efeito do preço zero e baixa energia de ativação (o primeiro passo é pequeno), mais o efeito Zeigarnik a favor da pessoa (o site começado fica salvo e chama de volta). Nada disso precisa de escassez.

### CTA único

**"Crie o seu grátis. Link na bio."** [P03]

Um só CTA em todo o lançamento: vídeo, legenda, Stories e carrosséis terminam nele. Nada de "comente", "marque um amigo" ou "salve este post".

Link na bio (com UTM):

```
https://brotasites.com.br/?utm_source=instagram&utm_medium=social&utm_campaign=ig-lancamento-2026-12&utm_content=bio
```

Para o adesivo de link nos Stories, o mesmo endereço trocando só `utm_content=bio` por `utm_content=stories`, para separar as duas origens.

---

## 3. Os 3 ângulos comparados

> Conselho simulado (skill `marketing-council`): cada opinião foi construída a partir dos frameworks publicados de cada conselheiro, não é uma avaliação real deles. Nenhuma citação literal.

### Os ângulos

| | A. "O site que você faz respondendo" | B. "3 visuais, você escolhe" | C. "Seu negócio no Google sem programar" |
|---|---|---|---|
| Ideia | O jeito de fazer: perguntas sobre o negócio, não montar layout | O momento de escolha: 3 propostas feitas com as respostas | O resultado: ser encontrado |
| Provas que sustentam | P01, P02, P04, P11, P12 | P02, P05, P06 | P07 (só "Pronto para o Google"); a linha da home é "Título, descrição e dados do negócio já configurados." |
| Ataca qual medo da Rita | "Não sou de tecnologia", "vou travar no meio" | "Vai ficar com cara de modelo" | "Ninguém me acha" |
| Força | É a estrutura do slogan; o mecanismo é o diferencial real; fala com a objeção nº 1 | É o momento mais visual do produto; dá vontade de ver as 3 | Desejo grande e conhecido |
| Fraqueza | Menos espetacular na tela se o vídeo só mostrar formulário | Sozinho, não diz que é fácil; pode parecer "mais um gerador de modelos" | Não podemos prometer aparecer nem posição no Google; o produto só garante título, descrição e dados configurados. A promessa real é pequena perto da expectativa que o ângulo cria. "Sem programar" ainda puxa o assunto para código, que a Rita nem cogita |
| Risco de frustrar | Baixo | Baixo | Alto: quem vier por "Google" e não aparecer na busca se sente enganado |
| Diferencia? | Sim, é como o produto funciona | Em parte | Não: todo construtor de site diz algo parecido |

### O que disseram os conselheiros (simulação)

**April Dunford (posicionamento contra as alternativas reais).** Começaria pelas alternativas da Rita: ficar só no Instagram, pedir a alguém, um construtor de arrastar e soltar. O atributo que só o BrotaSites tem diante delas é responder perguntas em vez de montar tela, e o valor disso é a pessoa conseguir terminar. Escolhe **A**, com B como prova dentro do vídeo. Descartaria C porque não diferencia de nenhuma alternativa.

**Eugene Schwartz (nível de consciência e sofisticação do mercado).** A Rita sabe que existe "site fácil" há anos; o mercado já ouviu "fácil" demais. Num mercado sofisticado, a promessa precisa vir com um mecanismo novo e visível. "Respondendo" é o mecanismo. Escolhe **A**, mostrando o mecanismo na tela em vez de dizer "fácil". Vê C como promessa de estágio antigo, gasta.

**Alex Hormozi (oferta e equação de valor).** Diria que o que a pessoa compra é o resultado que ela consegue ver, e que ver 3 opções prontas aumenta a probabilidade percebida mais do que qualquer frase. Puxaria para **B**, com "Criar é grátis" logo no início para zerar o risco. **Discorda de A como abertura**: formulário não prende ninguém nos primeiros segundos.

**Byron Sharp (dissidente designado: disponibilidade de marca).** Desconfia da busca pelo ângulo "diferente". Para uma marca que ninguém conhece, o que importa é ser lembrada e fácil de achar: repetir sempre a mesma frase e os mesmos ativos (o slogan, a cor folha, o nome). **Discorda do conselho inteiro** quanto à persona estreita: falaria com qualquer dono de negócio, não com um tipo. Aceita A porque é o próprio slogan, e a repetição dele é o ativo.

**Seth Godin (menor público viável).** Diria o contrário de Sharp: fale com a pessoa que já desistiu uma vez de fazer site, e ela vai contar para outras. Fica com **A**, porque é exatamente para quem travou antes.

### Onde o conselho discordou

1. **Abertura do vídeo: mecanismo (A) ou resultado visível (B).** Dunford, Schwartz e Godin querem o "respondendo" na frente; Hormozi quer as 3 direções na frente porque são o que prende o olho. A troca real: clareza do diferencial contra atenção nos primeiros segundos. O que decide: retenção nos 3 primeiros segundos de duas versões de abertura (teste de corte no Reel ou nos Stories), quando houver dados.
2. **Público estreito ou largo.** Godin quer a persona específica; Sharp quer alcance amplo e repetição. A troca: ressonância contra alcance. Saída adotada: a persona orienta o tom e as cenas; o texto público fala com "seu negócio" e mostra negócios variados (padaria, barbearia, estúdio).
3. **Valor do ângulo Google.** Ninguém defendeu C como principal. Sharp e Hormozi aceitariam "Pronto para o Google" como item de lista, nunca como promessa de resultado. Ficou assim.

### Escolha: ângulo A, "o site que você faz respondendo", com B como prova

**Por quê.**

- É o slogan [P01, P02]. Não cria uma segunda mensagem para a marca guardar (o ponto de Sharp).
- Responde à objeção nº 1 da Rita com uma frase do produto: "Se você usa WhatsApp, consegue. 5 passos, um por tela." [P11]
- É verdade e verificável na tela: o formulário real tem 5 passos [P04].
- Não cria expectativa que o produto não entrega (o problema de C).

**Como incorporar a objeção de Hormozi.** O vídeo não abre num formulário vazio. A abertura mostra a pergunta já sendo respondida no celular e, cedo, as 3 direções lado a lado [P05]. O "3 visuais, você escolhe" é o pico visual do vídeo, a prova de A, não o tema.

**O que fica de C.** Só como um item da lista "O que todo site já traz", com o nome exato "Pronto para o Google" [P07] e, se houver linha de apoio, "Título, descrição e dados do negócio já configurados." (linha da home; ver pendência no fim deste arquivo).

---

## 4. Plano do perfil

### Nome de usuário

- Sugestão: **@brotasites** (o mesmo nome do domínio). Reserva: **@brotasites.br**.
- **Passo do dono:** verificar se o nome está livre no app. Esta sessão não acessa o Instagram (`perguntas-ao-dono.md`, pergunta 5).

### Nome de exibição

O campo de nome entra na busca do Instagram, então leva a palavra que a Rita digitaria.

- Sugestão: **BrotaSites · Site em 5 passos** (29 caracteres) [P01]
- Alternativa: **BrotaSites | Seu site pronto**
- O limite de caracteres do campo de nome está **a verificar** no app (o que se costuma ver é 30).

### Bio (143 caracteres, contados)

```
5 passos e seu site pronto.
Responda, escolha entre 3 visuais e publique.
Criar é grátis. Você só paga para publicar.
contato@brotasites.com.br
```

Provas: linha 1 [P01], linha 2 [P02], linha 3 [P03]. O e-mail é o do rodapé do site (`docs/platform-copy.md`, "Contact"; `perguntas-ao-dono.md`, pergunta 8). O limite de 150 caracteres da bio está **a verificar** no app no dia de configurar.

Se o Instagram oferecer botão de contato por e-mail no perfil comercial, usar o mesmo endereço e tirar a linha 4 da bio, liberando espaço.

### Link na bio

```
https://brotasites.com.br/?utm_source=instagram&utm_medium=social&utm_campaign=ig-lancamento-2026-12&utm_content=bio
```

Link direto, sem página intermediária de links: um só destino, um só CTA. A home já leva a "Criar meu site".

### Categoria do perfil

- Conta profissional, tipo **Empresa** (não Criador de conteúdo).
- Categoria sugerida: **Software** ou **Site** / **Serviço de internet**, a primeira que aparecer na lista em português. A lista exata de categorias está **a verificar** no app; escolher a que descreve um serviço on-line, nunca "Agência de design", que daria a entender serviço feito por pessoa.
- Não mostrar endereço físico no perfil.

### Os 3 destaques

Capas: fundo Paper `#F7F8F3` com um ícone de linha em Stem `#2F5D45`, o mesmo traço botânico da plataforma (`docs/platform-design.md`). Sem emoji.

| Destaque | O que entra (cada Story com a sua prova) |
|---|---|
| **Como funciona** | 1. "5 passos e seu site pronto." [P01] · 2. Os 5 passos: Seu negócio, Marca e sensação, Páginas, Conteúdo, Contato [P04] · 3. "Tudo fica salvo. Feche e volte quando quiser." [P12] · 4. As 3 direções: "Do seu jeito", "Um passo além", "Outro caminho" [P05] · 5. "Responda, escolha entre 3 visuais e publique." [P02] · 6. CTA "Crie o seu grátis. Link na bio." [P03] |
| **Preço** | 1. "Criar é grátis. Você só paga para publicar." [P03] · 2. Os 3 planos e preços, pagamento único, 12 meses de hospedagem [P08] · 3. Ajustes pelo painel: 7 dias, 30 dias ou 12 meses, conforme o plano [P16] · 4. Renovação opcional por ano: R$ 79, R$ 149, R$ 249 [P17] · 5. "7 dias para desistir com devolução" com a marca "pendente de revisão jurídica" visível [P10] |
| **Dúvidas** | 1. "Preciso entender de tecnologia? Não. Se você usa WhatsApp, consegue. 5 passos, um por tela." [P11] · 2. "E se eu não tiver fotos agora? O site fica bonito sem fotos, e você envia depois." [P13] · 3. Sem logo, o site ganha um monograma [P15] · 4. "Preços, horários, endereço, contatos e depoimentos vêm só das suas respostas." [P14] · 5. O rascunho fica num endereço particular, fora do Google [P18] |

As perguntas do destaque "Dúvidas" são as do FAQ do site, com a resposta logo em seguida. Não são perguntas retóricas.

### A grade dos 9 primeiros posts

Formato de todas as capas: 4:5 (1080 × 1350). A grade do perfil corta a miniatura mais estreita do que 4:5 (o corte exato está **a verificar** no app no dia): título sempre no centro da capa, longe das bordas de cima e de baixo.

**Ordem de publicação** (1 é o primeiro a ir ao ar):

| # | Formato | Título da capa | O que tem dentro | Provas |
|---|---|---|---|---|
| 1 | **Reel (vídeo principal)** | 5 passos e seu site pronto. | O vídeo de lançamento: responder no celular, ver as 3 direções, escolher, o site pronto. Fecha com "Criar é grátis. Você só paga para publicar." e o CTA | P01, P02, P03, P04, P05 |
| 2 | Carrossel | O que todo site do BrotaSites já traz | 1 lâmina por item: WhatsApp a um toque; Aberto ou fechado, na hora; Como chegar; Feito para o celular; Pronto para o Google. Última lâmina: CTA | P07, P03 |
| 3 | Carrossel | Os 5 passos, um por um | 1 lâmina por passo com a tela real: Seu negócio, Marca e sensação, Páginas, Conteúdo, Contato. Depois "Escolha entre 3 visuais" e "Tudo fica salvo." | P04, P15, P12, P02 |
| 4 | Carrossel | Como escolher entre os 3 visuais | "Do seu jeito", "Um passo além", "Outro caminho", com uma folha de contato real de negócio fictício; as suas cores ficam exatas nas 3; o que olhar antes de escolher | P05, P06 |
| 5 | Reel curto | Se você usa WhatsApp, consegue. | Tela do celular respondendo o passo 1, sem cortes enganosos de tempo (não citar minutos) | P11, P04 |
| 6 | Carrossel (bastidor) | O que o seu site nunca inventa | Bastidor da regra da casa: preços, horários, endereço, contatos e depoimentos vêm só das respostas. Sem foto do negócio? O site fica bonito sem fotos. Sem logo? Um monograma | P14, P13, P15 |
| 7 | Carrossel | Quanto custa, do começo ao fim | Criar grátis; os 3 planos; o que muda entre eles (ajustes); renovação opcional; 7 dias para desistir (com a marca de revisão jurídica) | P03, P08, P16, P17, P10 |
| 8 | Carrossel | Antes de publicar, só você vê | O rascunho num endereço particular, fora do Google; conferir, aprovar, publicar | P18, P02 |
| 9 | Carrossel | Dúvidas de quem vai começar | As 4 dúvidas principais do FAQ, cada uma com a resposta | P11, P13, P14, P03 |

O bastidor (6) segue a decisão padrão de `perguntas-ao-dono.md`: sem rosto, telas reais. Se o dono decidir aparecer, o 6 vira o bastidor do fundador com 10 segundos de rosto, e o tema continua o mesmo.

**Como a grade fica em 3 colunas.** O Instagram mostra o post mais novo no canto de cima à esquerda. Depois dos 9 posts, sem fixar nada:

```
| 9 Dúvidas        | 8 Só você vê     | 7 Quanto custa   |
| 6 Bastidor       | 5 Reel WhatsApp  | 4 3 visuais      |
| 3 5 passos       | 2 Todo site traz | 1 VÍDEO          |
```

Recomendações para a grade:

- **Fixar o vídeo principal (1)** no topo do perfil desde o primeiro dia; fixar também o 2 e o 3 quando forem ao ar, para a primeira linha de quem chega ser "o vídeo / o que todo site traz / os 5 passos". O número de posts fixados permitido está **a verificar** no app (hoje se costuma ver 3).
- **Xadrez de duas cores de fundo**, para nenhuma capa encostar em outra igual: posts ímpares (1, 3, 5, 7, 9) com fundo Leaf `#2F7A4A` e texto Paper; posts pares (2, 4, 6, 8) com fundo Paper `#F7F8F3` e texto Ink `#14241B`. Pollen `#E2B23C` só em um detalhe pequeno por capa, nunca como fundo (na plataforma ele marca "agora" e "sua vez").
- Cada linha de 3 conta uma parte: de baixo para cima, "o que é" (1, 2, 3), "como escolher e como é fácil" (4, 5, 6), "quanto custa e dúvidas" (7, 8, 9).
- Título curto, em caixa normal (não tudo maiúsculo), uma ideia por capa. Sem ponto de exclamação e sem emoji.
- A capa de todos os carrosséis mostra uma tela real do produto ou uma folha de contato real, nunca ilustração genérica de "site".

---

## 5. Riscos e o que não dizer

### Riscos

| Risco | O que pode acontecer | Como evitar |
|---|---|---|
| Fluxo com falha no dia | Quem vem do vídeo trava no cadastro ou no formulário | O dono faz o teste de 2 minutos com conta nova antes de publicar (`provas.md`) |
| Expectativa de "pronto na hora" | A pessoa acha que o site sai sem escolher e aprovar | Promessa sempre com a linha de apoio [P02]; nenhum tempo citado |
| Expectativa de Google | Pessoa acha que vai aparecer na busca | Só "Pronto para o Google" como item de lista [P07]; nunca "apareça", "seja encontrado no Google", "primeira página" |
| Perfil vazio de prova social | Desconfiança ("ninguém usa isso") | Mostrar o produto real; não inventar número; quando houver cliente real com autorização, entra em `provas.md` antes de ir ao ar |
| Garantia sem revisão jurídica | Texto mudar depois | Citar só o texto exato [P10], com a marca "pendente de revisão jurídica" onde aparecer por inteiro |
| Perguntas nos comentários fora do escopo | Loja virtual, blog, formulário | Responder com o que o produto faz, sem prometer o que não faz |
| Imagem dos 2 sites de teste em produção | Uso de dado de outra pessoa | Não usar; usar as folhas de contato de negócios fictícios (`docs/ai-evals/baseline-2026-12-13/`) |
| Voz sintética | Exigência de rótulo de IA | Seguir `perguntas-ao-dono.md`, pergunta 2 |
| Tema bloqueado | Comentário pedindo site de tema que a plataforma não publica | Responder que esse tipo de negócio a plataforma não atende, sem detalhar |

### O que não dizer (lista para roteiro, legenda, Stories, carrosséis e respostas)

- Nenhum número que não esteja em `provas.md`: usuários, sites criados, minutos, "em X tempo", porcentagem, nota, ranking.
- Nenhum depoimento, comentário de cliente, logo de cliente ou "quem usa aprova".
- Nenhum desconto, preço riscado, "preço de lançamento", "só hoje", "últimas vagas", contagem regressiva [P09].
- Nada de "apareça no Google", "seja encontrado", "mais clientes", "venda mais". O produto não mede nem garante resultado.
- Nada de "feito por IA" como argumento principal, nem "sem código" como chamada (a Rita nem pensa em código; a meta da home usa "Sem código", mas o Instagram não precisa).
- Nada de "pequeno negócio", "de bairro", "etapa", "template", "pergunta" para as partes do formulário.
- Nenhuma comparação com marca nomeada, agência ou freelancer, nem indireta ("mais barato que...").
- Nenhuma promessa de que o site sai pronto sem escolher e aprovar.
- Nenhuma frase do tipo "não é X, é Y", "sem X, sem Y, sem Z", pergunta que se responde sozinha, "comente SITE", "marque quem precisa", "salve para depois".
- Sem ponto de exclamação, sem travessão, sem emoji como marcador de lista.
- Não citar "contato@" de outra forma nem outro canal de atendimento que não exista.
- Não falar de domínio `.com` gerenciado como incluído: o registro automático está desligado (`DOMAINS_REGISTRAR_MODE=off`).
- Não prometer "Até N alterações por mês" (`adjustmentsPerMonthEnforced: false`).

---

## Pendências para o revisor (não bloqueiam este arquivo)

1. **Linhas de apoio de P07.** `provas.md` registra os 5 títulos de "O que todo site tem", mas não as linhas de apoio da home ("Botão fixo que abre a conversa com você.", "O site mostra se você está aberto agora.", "Um toque abre a rota até você no mapa.", "Rápido e bonito na tela do seu cliente.", "Título, descrição e dados do negócio já configurados."). Elas estão em `apps/platform/src/app/(site)/[session]/page.tsx` e em `docs/platform-copy.md`. Se o carrossel 2 for usá-las, alguém precisa acrescentá-las a `provas.md` (por exemplo, como P19) antes de ir ao ar.
2. **Nome do passo 3.** Vale "Páginas" (código e site), não "Seções" (`docs/platform-copy.md` desatualizado), conforme nota de P04.
3. **Itens "a verificar" no app do Instagram:** disponibilidade de @brotasites, limite do nome (30?), limite da bio (150), lista de categorias, número de posts fixados, corte da miniatura na grade.
