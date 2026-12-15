# 04 · Roteiros e storyboard do primeiro Reel

Agente A4. Escrito em 2026-12-15. Base: `provas.md` (P01 a P20), `01-tendencias.md`, `02-estrategia.md`, `03-concorrencia.md`, `perguntas-ao-dono.md`, `.agents/product-marketing.md`, `docs/platform-copy.md`, e as imagens de `project/capturas/` e `docs/ai-evals/baseline-2026-12-13/`.

Skills usadas, nesta ordem: `marketing-skills:video`, `marketing-skills:copywriting`, `marketing-skills:marketing-psychology`, `marketing-skills:social` (com a referência `short-form-video.md`) e, no fim, `marketing-skills:copy-editing` no roteiro escolhido. A skill `anthropic-skills:copywriting` **não existe** neste ambiente (a ferramenta respondeu "Unknown skill"); o trabalho seguiu sem ela.

## Regras que valem para os três roteiros

- **Toda frase falada ou escrita na tela cita um ID** de `provas.md`. Duas marcas extras, que não são afirmações de produto:
  - `[RÓTULO]`: aviso de honestidade sobre a imagem ("Exemplo", "negócio fictício", "Ilustração da página do BrotaSites", "Antes", "Depois").
  - `[OPINIÃO DO DONO]`: só no roteiro 3. É a opinião do dono, escrita como rascunho para ele trocar pelas palavras dele. Não vai ao ar sem ele confirmar que pensa assim.
- **IDs pendentes** (o revisor precisa acrescentar a `provas.md` antes de ir ao ar; o texto já está na home em produção):
  - `P21 (pendente)`: os textos das telas ilustrativas da home, que aparecem dentro das imagens: "Passo N de 5 · {nome}", "Qual é o seu negócio?", "Como você quer que o seu negócio pareça?", "Quais páginas o seu site vai ter?", "O que você oferece?", "Como os clientes falam com você?", "Escolha entre 3 visuais" e as descrições curtas de cada bloco.
  - `P22 (pendente)`, na seção "Imagens, marca e áudio": as folhas de contato de `docs/ai-evals/baseline-2026-12-13/` são sites gerados pelo motor real para negócios fictícios do repositório, com a IA em modo simulado e fotos de teste.
- **Nenhum tempo de uso.** Nenhum roteiro diz minutos ou segundos, nem dá a entender pela edição que o site sai na hora. Não há medição em `provas.md`.
- **CTA único, falado e escrito:** "Crie o seu grátis. Link na bio." [P03]
- **Funciona sem som.** A legenda queimada repete a fala inteira. A voz em off é do dono e opcional (`perguntas-ao-dono.md`, perguntas 1 e 2). Sem voz, o vídeo vai só com legenda, texto na tela e trilha.
- **Só material real.** Capturas da home e do cadastro em produção, folhas de contato do motor real, a marca. Nada de interface desenhada, moldura de celular falsa ou imagem gerada por IA. As telas do formulário são **ilustrações da própria página do BrotaSites que reproduzem o formulário**: o rótulo na tela diz isso. Nunca dizer que é gravação do formulário.
- **Formato:** 1080 × 1920, 9:16, 30 fps. Texto e legenda dentro da área segura: longe dos 250 px de cima e dos 400 px de baixo (botões do app) e dos 120 px da direita. Texto nunca cobre a maior parte da imagem (`01-tendencias.md`, padrão 4).
- **Legenda queimada:** no máximo 2 linhas, 3 a 5 palavras por linha, fonte da plataforma, sem caixa alta. Desligar a legenda automática do Instagram para não sobrepor (`01-tendencias.md`, padrão 4).
- **Áudio:** voz em off opcional; trilha baixa da Coleção de Sons da Meta (licença para uso comercial a conferir no app no dia, `01-tendencias.md`, "Áudio"); toques de tela gravados pelo dono no celular. Nada de música em alta da biblioteca pessoal.

### Mapa das imagens (para o editor)

`home-full.png` tem 1080 × 24808 px. Recortes aproximados (conferir ±100 px ao montar):

| Bloco | Faixa vertical em `home-full.png` |
|---|---|
| Hero ("5 passos e seu site pronto.", botão "Criar meu site", "5 passos / 3 direções / Criar é grátis") | 0 a 2040 (é o mesmo que `home-top.png`) |
| "Como funciona" ("5 passos, um de cada vez.") | 2300 a 2950 |
| Passo 1 de 5 · Seu negócio (chips Padaria, Barbearia...) | 3000 a 4100 |
| Passo 2 de 5 · Marca e sensação (3 cores, Acolhedor...) | 4200 a 5600 |
| Passo 3 de 5 · Páginas (Topo, Serviços, Galeria de fotos, Depoimentos) | 5650 a 7000 |
| Passo 4 de 5 · Conteúdo ("Pão de fermentação natural, todo dia às 6h") | 7150 a 8100 |
| Passo 5 de 5 · Contato (Seg a Sex, 06:00 às 19:00, "Aberto agora") | 8250 a 9750 |
| "Escolha entre 3 visuais" (3 cartões) | 9800 a 10950 |
| "O que todo site tem" (5 itens com linha de apoio) | 12050 a 14100 |
| Preços | 14500 a 20000 (não usar no vídeo) |
| Chamada final | 22700 a 23800 (não usada: o texto "Seu site começa com 5 passos." não tem ID) |

Folha de contato `docs/ai-evals/baseline-2026-12-13/padaria-do-ze.jpg` (1460 × 3152 px). Linha "Foto boa", em px do original:

| Coluna | Desktop (x) | Celular (x) | y |
|---|---|---|---|
| fiel-a-marca = "Do seu jeito" | 163 a 464 | 473 a 570 | 110 a 811 |
| evolucao = "Um passo além" | 594 a 893 | 904 a 1000 | 110 a 811 |
| contraste = "Outro caminho" | 1025 a 1324 | 1335 a 1430 | 110 a 811 |

Cuidados com a folha:
- Cortar a linha de cima (y menor que 105), que traz os ids internos ("fiel-a-marca · acolhedor"), e a coluna da esquerda ("Foto boa"). Os nomes de tela entram como texto sobreposto: "Do seu jeito", "Um passo além", "Outro caminho" [P05].
- As fotos são de teste (gradientes desfocados). O rótulo diz "Fotos de teste".
- O texto de amostra da seção "Quem somos" da Padaria do Zé usa a expressão "de bairro", que a nossa voz evita. Não deixar essa seção legível: enquadrar o topo e "Serviços".
- A coluna de celular tem só 97 px de largura. Ampliada para 1080 fica borrada: usar no máximo como miniatura ao lado do desktop, nunca em tela cheia.

**Página de celular nítida.** Se o agente de produção gerar, com o gerador do repositório, a página de celular da Padaria do Zé (direção "Do seu jeito"), ela vira a imagem da cena "site no celular": em tela cheia, sem moldura de aparelho, rolagem lenta do topo até "Serviços", com um anel de destaque no botão fixo do WhatsApp. Se não houver, o plano B de cada cena está indicado.

---

## Roteiro 1 · Demonstração real (30 s)

**Ideia:** os 5 passos passando, as 3 direções lado a lado, o site no celular. Ângulo A com B como prova (`02-estrategia.md`, seção 3).

**Gancho nos primeiros 1,5 s (três camadas ao mesmo tempo):**
- Imagem: o card do Passo 1 já com "Padaria" marcado, em zoom lento. É o produto no primeiro quadro, sem logo de abertura.
- Fala: "5 passos e seu site pronto." [P01]
- Texto na tela: "5 passos e / seu site pronto." [P01]
- Sem som, o texto e a imagem contam sozinhos o que é.

| Tempo (s) | Imagem exata | Fala | Texto na tela | Legenda queimada | Áudio | Provas |
|---|---|---|---|---|---|---|
| 0,0 a 1,5 | `home-full.png`, y 3000 a 4100 (Passo 1). Zoom de 100% para 108% centrado no chip "Padaria". Rótulo pequeno fixo no canto de cima, até 9,0 s: "Ilustração da página do BrotaSites" | 5 passos e seu site pronto. | 5 passos e / seu site pronto. | 5 passos e seu site pronto. | Voz; trilha entra baixa; toque no chip | P01, P21 (pendente), [RÓTULO] |
| 1,5 a 6,5 | Corte seco a cada 1 s: Passo 1 (y 3000 a 4100), Passo 2 (4200 a 5600), Passo 3 (5650 a 7000), Passo 4 (7150 a 8100), Passo 5 (8250 a 9750). Cada um com leve subida de 40 px | Você responde um passo por tela. | Linha 1 fixa: "Um passo por tela." Linha 2 muda: "Passo 1 · Seu negócio", "Passo 2 · Marca e sensação", "Passo 3 · Páginas", "Passo 4 · Conteúdo", "Passo 5 · Contato" | Você responde um passo por tela. | Voz; um toque a cada corte | P11, P04, P21 (pendente) |
| 6,5 a 9,0 | `home-full.png`, y 9800 a 10950 ("Escolha entre 3 visuais", 3 cartões). Zoom para os 3 cartões | Depois, escolhe entre 3 visuais. | Escolha entre / 3 visuais | Depois, escolhe entre 3 visuais. | Voz; trilha sobe um pouco | P02, P21 (pendente) |
| 9,0 a 15,0 | `padaria-do-ze.jpg`, linha "Foto boa" (y 110 a 811). Pan da esquerda para a direita: 2 s em cada direção (desktop + miniatura do celular). Nome sobreposto em cima de cada coluna. Rótulo fixo embaixo: "Exemplo: Padaria do Zé, negócio fictício. Fotos de teste." | As cores que você escolheu ficam nas 3. | Suas cores ficam / exatas nas 3 (e os nomes "Do seu jeito", "Um passo além", "Outro caminho" sobre as colunas) | As cores que você escolheu ficam nas 3. | Voz; um "tic" suave em cada direção | P05, P06, P22 (pendente), [RÓTULO] |
| 15,0 a 21,0 | Plano A: página de celular da Padaria do Zé gerada pelo gerador, em tela cheia, rolando do topo até "Serviços"; anel no botão fixo do WhatsApp aos 17 s. Plano B: `home-full.png`, y 12050 a 14100 ("O que todo site tem"), destaque em "WhatsApp a um toque" e "Feito para o celular" com rótulo "Ilustração da página do BrotaSites". Rótulo no plano A: "Exemplo: negócio fictício" | No celular, seu cliente chama no WhatsApp com um toque. | WhatsApp a um toque / Feito para o celular | No celular, seu cliente chama no WhatsApp com um toque. | Voz; toque no botão | P07, P19, P22 (pendente), [RÓTULO] |
| 21,0 a 26,0 | `home-top.png` inteira, zoom de 110% para 100% até mostrar "Criar é grátis / Paga só para publicar." no pé | Criar é grátis. Você só paga para publicar. | Criar é grátis. / Você só paga para publicar. | Criar é grátis. Você só paga para publicar. | Voz; trilha estável | P03, P01, P02 |
| 26,0 a 30,0 | `home-top.png`, recorte y 980 a 1220 ampliado no botão "Criar meu site", com um pulso leve; marca (broto + "BrotaSites") no topo | Crie o seu grátis. Link na bio. | Crie o seu grátis. / Link na bio. | Crie o seu grátis. Link na bio. | Voz; trilha fecha | P03 |

### Plano de captura ideal (o dono grava depois, no celular, com uma conta de teste)

Gravar com a gravação de tela do próprio celular, modo "não perturbe" ligado, notificações escondidas, brilho alto, tela limpa. Uma tomada por passo, sem pressa: o editor corta. Nunca acelerar a ponto de sugerir tempo.

1. Abrir `https://brotasites.com.br` no navegador do celular. Gravar 3 s da home parada no hero.
2. Tocar "Criar meu site". Em `/cadastro`, criar a conta de teste (e-mail de teste do dono). **Não gravar** o e-mail nem a senha: pausar a gravação. Confirmar o e-mail e entrar.
3. Em "Meus sites", tocar "Criar meu site".
4. Passo 1 · Seu negócio: nome "Padaria do Zé", tipo "Padaria", história curta de exemplo. Gravar o toque no chip "Padaria".
5. Passo 2 · Marca e sensação: três cores (laranja, creme, marrom), clima "Acolhedor". Sem logo. Gravar o toque em "Acolhedor".
6. Passo 3 · Páginas: deixar o que já vem ligado. Gravar um toque num interruptor.
7. Passo 4 · Conteúdo: escrever "Pão de fermentação natural, todo dia às 6h". Gravar a digitação.
8. Passo 5 · Contato: Seg a Sex, 06:00 às 19:00. WhatsApp: um número de teste do dono; **enquadrar a gravação longe do campo do número** ou cortar essa parte na edição. Gravar o toque em "Confira antes de enviar" e em "Enviar e ver as direções".
9. Parar a gravação. Voltar quando o aviso "As 3 direções de Padaria do Zé estão prontas." aparecer em "Meus sites". Na edição, corte seco entre o envio e o aviso, sem texto de tempo.
10. Tocar "Escolher direção". Em "Escolha uma das 3", rolar devagar pelos 3 cartões ("Do seu jeito", "Um passo além", "Outro caminho"). Tocar "Escolher esta" em "Do seu jeito" e confirmar.
11. Quando o site estiver pronto, tocar "Ver o site pronto" (endereço particular). Rolar do topo até "Serviços". Mostrar o botão do WhatsApp sem tocar nele.
12. Não gravar a tela de pagamento.
13. Anotar em `provas.md`, "Medições de tempo", só se quiser medir (3 repetições). O vídeo não cita tempo de qualquer forma.

Na edição, as tomadas reais substituem as cenas de mesmo tempo (`perguntas-ao-dono.md`, pergunta 7), e o rótulo "Ilustração da página do BrotaSites" sai das cenas trocadas. O rótulo "Exemplo: Padaria do Zé, negócio fictício" fica.

### Plano com o material disponível hoje

Exatamente a tabela acima: recortes de `home-full.png` e `home-top.png`, a folha `padaria-do-ze.jpg`, e a página de celular do gerador se o agente de produção conseguir gerá-la (senão, plano B da cena 15 a 21 s). Montagem programática (Hyperframes ou Remotion) com zoom e pan sobre imagens fixas, texto sobreposto em código, legenda queimada. A fonte do projeto fica em `project/`.

---

## Roteiro 2 · Antes e depois (30 s)

**Ideia:** um negócio fictício que hoje só tem cartão de visita, contra o site dele abrindo no celular.

**Como encenar o "antes" com honestidade:**
- Objeto real fotografado pelo dono: um cartão de visita impresso em casa da **Padaria do Zé**, negócio fictício do repositório. No cartão: só o nome, "Pão de fermentação natural" e "Seg a sex, 6h às 19h". **Sem telefone, sem endereço, sem @**, para não cair por acaso no número ou perfil de alguém.
- Nada de perfil de Instagram montado, print de conversa ou conversa encenada de WhatsApp: pareceriam reais. Nenhuma pessoa, mão com anel ou rosto identificável; se aparecer mão, só a do dono.
- O rótulo "Exemplo encenado · negócio fictício" fica na tela durante todo o "antes".

**Gancho nos primeiros 1,5 s:**
- Imagem: tela dividida em cima e embaixo. Em cima, o cartão sobre um balcão, rótulo "Antes". Embaixo, o site da Padaria do Zé no celular, rótulo "Depois".
- Fala: "5 passos e seu site pronto." [P01]
- Texto na tela: "Do cartão ao / site no celular" [P07, RÓTULO]

| Tempo (s) | Imagem exata | Fala | Texto na tela | Legenda queimada | Áudio | Provas |
|---|---|---|---|---|---|---|
| 0,0 a 1,5 | Tela dividida: em cima, foto do cartão (feita pelo dono), leve zoom; embaixo, plano A a página de celular gerada, parada no topo; plano B o desktop "Do seu jeito" de `padaria-do-ze.jpg` (x 163 a 464, y 110 a 811). Rótulos "Antes", "Depois" e "Exemplo encenado · negócio fictício" | 5 passos e seu site pronto. | Do cartão ao / site no celular | 5 passos e seu site pronto. | Voz; trilha baixa | P01, P07, [RÓTULO] |
| 1,5 a 5,0 | Cartão em tela cheia, pan lento da esquerda para a direita. Rótulo fixo "Exemplo encenado · negócio fictício" | Este é um exemplo: a Padaria do Zé não existe. | Exemplo: negócio / fictício | Este é um exemplo: a Padaria do Zé não existe. | Voz; som ambiente baixo | [RÓTULO] |
| 5,0 a 11,0 | Plano A: página de celular gerada, rolando; anel no botão do WhatsApp. Plano B: `home-full.png` y 8250 a 9750 (Passo 5, zoom em "Aberto agora"), depois y 12050 a 14100 ("O que todo site tem"), com rótulo "Ilustração da página do BrotaSites" | No site, o cliente vê se você está aberto agora e chama no WhatsApp com um toque. | Aberto agora / WhatsApp a um toque | No site, o cliente vê se você está aberto agora e chama no WhatsApp com um toque. | Voz; toque | P19, P07, P22 (pendente), [RÓTULO] |
| 11,0 a 15,0 | Os 5 passos em corte seco, 0,8 s cada (mesmos recortes do roteiro 1). Rótulo "Ilustração da página do BrotaSites" | Para ter o seu, você responde 5 passos. | Responda 5 passos, / um por tela | Para ter o seu, você responde 5 passos. | Voz; toque por corte | P04, P11, P21 (pendente), [RÓTULO] |
| 15,0 a 20,0 | `padaria-do-ze.jpg`, linha "Foto boa", pan pelas 3 direções, nomes sobrepostos, rótulo "Exemplo: negócio fictício. Fotos de teste." | Depois, escolhe entre 3 visuais. | Escolha entre / 3 visuais | Depois, escolhe entre 3 visuais. | Voz; "tic" por direção | P02, P05, P22 (pendente), [RÓTULO] |
| 20,0 a 25,0 | `home-top.png`, zoom de 110% para 100% | Criar é grátis. Você só paga para publicar. | Criar é grátis. / Você só paga para publicar. | Criar é grátis. Você só paga para publicar. | Voz | P03 |
| 25,0 a 30,0 | `home-top.png`, botão "Criar meu site" ampliado, marca no topo | Crie o seu grátis. Link na bio. | Crie o seu grátis. / Link na bio. | Crie o seu grátis. Link na bio. | Voz; trilha fecha | P03 |

### Plano de captura ideal

1. Imprimir o cartão da Padaria do Zé (texto acima, sem contatos). Fotografar no celular sobre uma superfície simples, luz de janela, em 9:16. Fazer também 3 s de vídeo com o celular parado sobre o cartão.
2. Com a conta de teste do roteiro 1, abrir "Ver o site pronto" da Padaria do Zé e gravar a tela: 2 s parado no topo, rolagem lenta até "Serviços", parada no botão do WhatsApp.
3. Se o site mostrar "Aberto agora" no horário da gravação, gravar entre 6h e 19h de segunda a sexta para o selo aparecer como "aberto". Não forçar nem editar o selo.
4. Gravar os 5 passos como no roteiro 1, itens 4 a 8.
5. Gravar a tela "Escolha uma das 3" rolando pelos 3 cartões.

### Plano com o material disponível hoje

Só falta o cartão: é a única imagem que precisa ser feita (foto do dono). Todo o resto sai dos recortes de `home-full.png`, `home-top.png` e `padaria-do-ze.jpg`, e da página de celular gerada, se houver. Sem o cartão, este roteiro não funciona: o "antes" não pode ser substituído por mockup.

---

## Roteiro 3 · Bastidor do fundador (32 s)

**Ideia:** o dono conta por que o BrotaSites existe, enquanto a tela mostra o produto real. Texto escrito para o dono falar. As frases `[OPINIÃO DO DONO]` são rascunho: ele troca pelas palavras dele e confirma que é o que pensa. Nenhuma história pessoal foi inventada aqui (nada de parente, cliente ou episódio).

**Duas versões de imagem:**
- **Sem rosto (padrão, `perguntas-ao-dono.md`, pergunta 1):** voz em off do dono sobre as telas reais. Sem voz, a legenda conta tudo.
- **Com rosto (se o dono topar):** os primeiros 4 s e os últimos 4 s com o dono falando para a câmera do celular, segurando outro celular com a home aberta. O meio continua nas telas.

**Gancho nos primeiros 1,5 s:**
- Imagem: sem rosto, `home-top.png` com o broto e o título; com rosto, o dono olhando para a câmera.
- Fala: "Eu fiz o BrotaSites por um motivo simples." [OPINIÃO DO DONO]
- Texto na tela: "Por que eu fiz / o BrotaSites" [RÓTULO]

| Tempo (s) | Imagem exata | Fala | Texto na tela | Legenda queimada | Áudio | Provas |
|---|---|---|---|---|---|---|
| 0,0 a 1,5 | Sem rosto: `home-top.png`, recorte y 0 a 760 (marca e "5 passos e seu site pronto."), zoom lento. Com rosto: dono em plano médio | Eu fiz o BrotaSites por um motivo simples. | Por que eu fiz / o BrotaSites | Eu fiz o BrotaSites por um motivo simples. | Voz do dono; sem trilha nos 2 primeiros s | [OPINIÃO DO DONO], [RÓTULO] |
| 1,5 a 7,0 | `home-full.png` y 3000 a 4100 (Passo 1), zoom no chip "Padaria". Rótulo "Ilustração da página do BrotaSites" | Eu queria que fazer um site fosse responder sobre o seu negócio. | Responder sobre / o seu negócio | Eu queria que fazer um site fosse responder sobre o seu negócio. | Voz; trilha entra baixa | [OPINIÃO DO DONO], P02, P21 (pendente), [RÓTULO] |
| 7,0 a 12,0 | Passos 2 a 5 em corte seco, 1,25 s cada | Então são 5 passos, um por tela. | 5 passos, / um por tela | Então são 5 passos, um por tela. | Voz; toque por corte | P11, P04, P21 (pendente) |
| 12,0 a 17,0 | `padaria-do-ze.jpg`, pan pelas 3 direções, nomes sobrepostos, rótulo "Exemplo: Padaria do Zé, negócio fictício. Fotos de teste." | Depois, você escolhe entre 3 visuais. | Escolha entre / 3 visuais | Depois, você escolhe entre 3 visuais. | Voz | P02, P05, P22 (pendente), [RÓTULO] |
| 17,0 a 23,0 | `home-full.png` y 7150 a 8100 (Passo 4, o campo "Pão de fermentação natural, todo dia às 6h"), depois y 8250 a 9750 (Passo 5, horários) | Preços, horários, endereço e contatos vêm só das suas respostas. | Vem só das / suas respostas | Preços, horários, endereço e contatos vêm só das suas respostas. | Voz | P14, P21 (pendente) |
| 23,0 a 28,0 | Sem rosto: `home-top.png` inteira. Com rosto: o dono de volta | Achei justo que começar não custe nada. Criar é grátis. Você só paga para publicar. | Criar é grátis. / Você só paga para publicar. | Achei justo que começar não custe nada. Criar é grátis. Você só paga para publicar. | Voz | [OPINIÃO DO DONO], P03 |
| 28,0 a 32,0 | `home-top.png`, botão "Criar meu site" ampliado, marca no topo | Crie o seu grátis. Link na bio. | Crie o seu grátis. / Link na bio. | Crie o seu grátis. Link na bio. | Voz; trilha fecha | P03 |

### Plano de captura ideal

1. Voz: o dono grava no celular, num cômodo pequeno com cortina ou roupas (menos eco), a 20 cm do microfone, lendo a coluna "Fala" depois de trocar as frases `[OPINIÃO DO DONO]` pelas dele. Três tomadas inteiras; o editor escolhe.
2. Rosto (só se topar): celular na vertical, na altura dos olhos, luz de janela de frente, fundo simples. Gravar a primeira frase e a penúltima, olhando para a lente.
3. Telas: as mesmas tomadas do roteiro 1 (itens 4 a 10) substituem as ilustrações.

### Plano com o material disponível hoje

Telas: os mesmos recortes do roteiro 1. Voz: não existe hoje. Sem a voz do dono o roteiro perde o motivo de existir (um bastidor sem a pessoa vira uma demonstração mais lenta). Por isso ele fica para quando o dono gravar a voz ou o rosto.

---

## A escolha: roteiro 1, Demonstração real

**Por quê (3 linhas):**
1. `01-tendencias.md` (padrões 1 e 3, formato A): o primeiro quadro já é o produto, o conteúdo é original e o formato "um fluxo só, do começo ao resultado, com legenda" é o que se recomenda para software.
2. `02-estrategia.md` (ângulo A com B como prova, post 1 da grade): o vídeo mostra o "respondendo" no gancho e põe as 3 direções cedo como pico visual, que é a forma combinada para atender à objeção de Hormozi.
3. É o único dos três que fica inteiro só com o material de hoje: o 2 depende da foto do cartão, e o 3 depende da voz do dono, que não está confirmada.

### Copy-editing (Sete Varreduras, aplicado ao roteiro 1)

Diagnóstico: situação B. O rascunho já usa as frases do produto; o trabalho é tirar excesso e deixar uma ideia por cena.

| Varredura | O que mudou |
|---|---|
| 1. Clareza | Os nomes das direções saíram da fala: "Do seu jeito, um passo além ou outro caminho" falado soa como frase, e "um passo além" se confunde com os passos do formulário. Ficam só escritos sobre cada coluna. |
| 2. Voz | "Escolha" (imperativo) na fala virou "escolhe", para seguir o "você responde" da cena anterior. O texto na tela manteve "Escolha entre 3 visuais", que é a frase da página [P02]. |
| 3. E daí? | "Seu cliente chama no WhatsApp com um toque" diz o que o dono ganha; ficou. "Feito para o celular" foi para o texto, não para a fala. |
| 4. Prove | "Suas cores ficam nas 3" ganhou "exatas" no texto, que é a palavra de P06. Cada cena tem ID; os textos dentro das imagens apontam para P21 e P22, pendentes. |
| 5. Especificidade | Mantidos "5", "3", "um passo por tela", "WhatsApp". Nenhum número sem prova. |
| 6. Emoção | O ponto de maior emoção é ver as 3 direções com as mesmas cores; ganhou 6 s e o "tic" em cada direção. Nada de exagero. |
| 7. Risco zero | "Criar é grátis. Você só paga para publicar." fica inteira logo antes do CTA. A repetição de "grátis" no CTA foi mantida porque as duas frases são fixas [P03]. Garantia fora do vídeo, como manda `perguntas-ao-dono.md`, pergunta 9. |
| Vícios de IA | Procurados e não encontrados: "não é X, é Y", "sem X, sem Y", pilha de vírgulas no fim, pergunta que se responde, ponto de exclamação, travessão, emoji, isca de engajamento. A única lista é a dos 5 passos, escrita na tela, um nome por vez. |

**O que foi cortado do rascunho:**
1. Fala "Do seu jeito, um passo além ou outro caminho." (cena 9 a 15 s): virou só texto sobre as colunas.
2. Fala e texto "Tudo fica salvo. Feche e volte quando quiser." [P12] (cena 1,5 a 6,5 s): terceira ideia em 5 s. Vai para a legenda do post e para o carrossel 3.
3. Fala "Seu negócio, marca, páginas, conteúdo e contato." (lista dos 5 nomes): a lista falada virava pilha de vírgulas. Os nomes ficam na linha 2 do texto, um por corte.
4. Texto "Pronto. Seu site no ar." (fim da seção "Como funciona" da home): não tem ID e pode dar a entender que sai pronto sem aprovar.
5. Recorte da chamada final da home ("Seu site começa com 5 passos."): sem ID; trocado pelo hero.
6. Cena de `cadastro-full.png`: a captura saiu no estado "Verificando..." e não acrescenta nada ao gancho. Fica fora.
7. "Pronto para o Google": cortado do vídeo. Só cabe como item de lista no carrossel, com a linha de P19.

### Versão final do roteiro 1 (30 s)

| Cena | Tempo (s) | Imagem | Texto na tela | Fala (= legenda queimada) | Provas |
|---|---|---|---|---|---|
| 1 · Gancho | 0,0 a 1,5 | Passo 1 (`home-full.png` y 3000 a 4100), zoom 100% para 108% no chip "Padaria"; rótulo "Ilustração da página do BrotaSites" | 5 passos e / seu site pronto. | 5 passos e seu site pronto. | P01, P21 (pendente), [RÓTULO] |
| 2 · Os 5 passos | 1,5 a 6,5 | Passos 1 a 5 em corte seco, 1 s cada | Um passo por tela. / Passo N · {nome} | Você responde um passo por tela. | P11, P04, P21 (pendente) |
| 3 · Escolha | 6,5 a 9,0 | "Escolha entre 3 visuais" (y 9800 a 10950), zoom nos 3 cartões | Escolha entre / 3 visuais | Depois, escolhe entre 3 visuais. | P02, P21 (pendente) |
| 4 · As 3 direções | 9,0 a 15,0 | `padaria-do-ze.jpg`, linha "Foto boa", pan de 2 s por direção, nomes sobre as colunas; rótulo "Exemplo: Padaria do Zé, negócio fictício. Fotos de teste." | Suas cores ficam / exatas nas 3 | As cores que você escolheu ficam nas 3. | P05, P06, P22 (pendente), [RÓTULO] |
| 5 · No celular | 15,0 a 21,0 | A: página de celular gerada, rolando, anel no WhatsApp. B: "O que todo site tem" (y 12050 a 14100) | WhatsApp a um toque / Feito para o celular | No celular, seu cliente chama no WhatsApp com um toque. | P07, P19, P22 (pendente), [RÓTULO] |
| 6 · Preço | 21,0 a 26,0 | `home-top.png`, zoom 110% para 100% | Criar é grátis. / Você só paga para publicar. | Criar é grátis. Você só paga para publicar. | P03 |
| 7 · CTA | 26,0 a 30,0 | `home-top.png`, botão "Criar meu site" ampliado, pulso leve, marca no topo | Crie o seu grátis. / Link na bio. | Crie o seu grátis. Link na bio. | P03 |

Fala completa (49 palavras, ritmo calmo): "5 passos e seu site pronto. Você responde um passo por tela. Depois, escolhe entre 3 visuais. As cores que você escolheu ficam nas 3. No celular, seu cliente chama no WhatsApp com um toque. Criar é grátis. Você só paga para publicar. Crie o seu grátis. Link na bio."

---

## Os 3 cortes de 8 a 15 s (derivados do roteiro 1)

Todos com o mesmo rótulo e o mesmo CTA. Servem para Stories e, quando a conta for elegível, para Trial Reels (`01-tendencias.md`, padrão 7).

### Corte A · O gancho sozinho (9 s)

| Tempo (s) | Imagem | Texto na tela | Fala (= legenda) | Provas |
|---|---|---|---|---|
| 0,0 a 1,5 | Passo 1, zoom no chip "Padaria"; rótulo "Ilustração da página do BrotaSites" | 5 passos e / seu site pronto. | 5 passos e seu site pronto. | P01, P21 (pendente), [RÓTULO] |
| 1,5 a 4,5 | Passos 2 a 5, 0,75 s cada | Responda, escolha entre / 3 visuais e publique. | Responda, escolha entre 3 visuais e publique. | P02 |
| 4,5 a 6,5 | `padaria-do-ze.jpg`, as 3 direções de uma vez; rótulo "Exemplo: negócio fictício. Fotos de teste." | Do seu jeito · Um passo além · Outro caminho (sobre as colunas) | (sem fala nova) | P05, P22 (pendente), [RÓTULO] |
| 6,5 a 9,0 | `home-top.png`, botão "Criar meu site" | Crie o seu grátis. / Link na bio. | Crie o seu grátis. Link na bio. | P03 |

Texto falado: "5 passos e seu site pronto. Responda, escolha entre 3 visuais e publique. Crie o seu grátis. Link na bio."

### Corte B · Um passo isolado: Passo 5, Contato (12 s)

| Tempo (s) | Imagem | Texto na tela | Fala (= legenda) | Provas |
|---|---|---|---|---|
| 0,0 a 1,5 | `home-full.png` y 8250 a 9750, zoom nos dias "Seg Ter Qua Qui Sex"; rótulo "Ilustração da página do BrotaSites" | Passo 5 de 5 · / Contato | No passo 5, você informa o seu horário. | P04, P21 (pendente), [RÓTULO] |
| 1,5 a 7,0 | Desce para "06:00 às 19:00" e para em "Aberto agora" | O site mostra se / você está aberto agora. | O site mostra se você está aberto agora. | P19 |
| 7,0 a 9,5 | `home-full.png` y 12050 a 14100, destaque em "Aberto ou fechado, na hora" | Aberto ou fechado, / na hora | (sem fala nova) | P07 |
| 9,5 a 12,0 | `home-top.png`, botão "Criar meu site" | Crie o seu grátis. / Link na bio. | Crie o seu grátis. Link na bio. | P03 |

Texto falado: "No passo 5, você informa o seu horário. O site mostra se você está aberto agora. Crie o seu grátis. Link na bio."

### Corte C · Antes e depois: das respostas aos 3 visuais (12 s)

Aqui o "antes" são as respostas e o "depois" é o visual. Nada encenado.

| Tempo (s) | Imagem | Texto na tela | Fala (= legenda) | Provas |
|---|---|---|---|---|
| 0,0 a 1,5 | Tela dividida: em cima, Passo 2 (as 3 cores, y 4200 a 5600), rótulo "Antes" e "Ilustração da página do BrotaSites"; embaixo, desktop "Do seu jeito" de `padaria-do-ze.jpg`, rótulo "Depois" e "Exemplo: negócio fictício" | Antes: suas respostas. / Depois: 3 visuais. | Você responde. Depois, escolhe entre 3 visuais. | P02, P21 (pendente), P22 (pendente), [RÓTULO] |
| 1,5 a 4,0 | Passo 4 em tela cheia (y 7150 a 8100), campo "Pão de fermentação natural, todo dia às 6h" | Antes: / suas respostas | (continua a fala anterior) | P04, P21 (pendente) |
| 4,0 a 9,5 | `padaria-do-ze.jpg`, pan pelas 3 direções, nomes sobre as colunas; rótulo "Fotos de teste" | Suas cores ficam / exatas nas 3 | As cores que você escolheu ficam nas 3. | P05, P06, P22 (pendente), [RÓTULO] |
| 9,5 a 12,0 | `home-top.png`, botão "Criar meu site" | Crie o seu grátis. / Link na bio. | Crie o seu grátis. Link na bio. | P03 |

Texto falado: "Você responde. Depois, escolhe entre 3 visuais. As cores que você escolheu ficam nas 3. Crie o seu grátis. Link na bio."

---

## Pendências para o revisor e o dono

1. Acrescentar a `provas.md` as linhas P21 (textos das telas ilustrativas da home) e P22 (origem das folhas de contato: motor real, negócios fictícios, IA simulada, fotos de teste). Sem elas, as cenas que as citam não vão ao ar.
2. Página de celular da Padaria do Zé: se o agente de produção não gerar, a cena 5 usa o plano B, mais fraca. A gravação do dono (plano de captura) resolve.
3. Antes de publicar, o dono faz o teste de 2 minutos com conta nova (`provas.md`).
4. Roteiro 2: precisa da foto do cartão impresso. Roteiro 3: precisa da voz (e, se quiser, do rosto) do dono e da troca das frases `[OPINIÃO DO DONO]`.
5. Trilha: escolher na Coleção de Sons da Meta e conferir no app se a conta comercial pode usá-la.
