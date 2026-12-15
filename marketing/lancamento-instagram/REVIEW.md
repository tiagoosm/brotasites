# REVIEW · Reel de lançamento (agente A5, 2026-12-15)

Projeto: `project/` (Hyperframes 0.10.45). Entregas: `video-principal.mp4` (30 s), `cortes/corte-a-gancho.mp4` (9 s), `cortes/corte-b-passo.mp4` (12 s), `cortes/corte-c-visuais.mp4` (12 s), `capa-9x16.png`, `capa-4x5.png`, `legenda.txt`, `legenda.srt`.

## Decisões de criação

- Roteiro 1 de `04-roteiros.md` (versão final), sem mudar texto de produto. Uma frase por cena: quando o roteiro pedia "texto na tela" e "legenda" diferentes para a mesma ideia, ficou só a frase da legenda (placa branca embaixo, palavra-chave em verde), para não empilhar texto sobre a imagem. Os nomes dos passos já aparecem dentro das próprias ilustrações ("Passo N de 5 · nome"), então não foram repetidos por cima. Na cena 4 a legenda virou "As cores que você escolheu / ficam exatas nas 3." (junta a fala e o texto do roteiro; P06).
- Gancho: a cena 1 usa a mesma janela da cena 2, e o título fica onde as legendas aparecem depois. Assim o corte para os passos não pula (na primeira versão a imagem do passo 1 saltava de lugar).
- Cena 5, plano A: página de celular da Padaria do Zé gerada com o gerador do repositório (job real de direções, IA simulada), rolando do topo até "Serviços", com anel verde no botão fixo do WhatsApp aos 17 s. Sem moldura de aparelho.
- Cena 4: em vez da folha de contato borrada (coluna de celular de 97 px), as 3 direções da mesma geração capturadas nítidas a 390 px x 2,77. Mesma origem (P22), sem ids internos nem "Padaria de bairro" (a descrição do negócio fictício foi reescrita antes de gerar; registrado em `provas.md`).
- Marca: Paper, Ink e Leaf; Young Serif nos títulos e Hanken Grotesk (a fonte de texto da plataforma) nas legendas. Um raio só (28 px). Movimento: cortes secos, zooms lentos (até 116%), um pan nas direções, um pulso no botão; nada de transição de efeito.
- Áudio: opção (a), sem trilha. O dono escolhe um som da Coleção de Sons da Meta no app.
- Não construídos: roteiros 2 (precisa da foto do cartão) e 3 (precisa da voz do dono), como `04-roteiros.md` já decidiu.

## O que foi medido e o que foi só olhado

- `npx hyperframes check --json` (todas as zonas e depois `--safe-zone reels`): 0 erros. Avisos no fim desta nota.
- `npx hyperframes snapshot --review` (folhas de cenas, cortes e celular) na primeira montagem; depois quadros-chave dos MP4 finais extraídos com ffmpeg e olhados um a um (12 do principal, 15 dos cortes).
- `ffprobe`: os 4 vídeos em H.264, yuv420p, 1080x1920, 30 fps, sem faixa de áudio. `npx hyperframes audio`: "no audio stream", como planejado.
- Ninguém ouviu nada (não há som) e ninguém viu o vídeo no app do Instagram com a interface por cima.

## Plano de cena mais fraco

- Cena 6 (preço): a home aparece pequena e o rodapé "Criar é grátis / Paga só para publicar." encosta na borda de baixo da janela. Com mais tempo: recortar só a faixa de baixo da home (y 1300 a 1900) em vez da tela inteira.
- Corte C, primeiro 1,5 s: quatro textos curtos em tela (rótulo, "Antes", "Depois", rótulo de exemplo). Legível, mas cheio.

## Avisos mantidos de propósito

- `outside_safe_zone` (Instagram Reels, borda de baixo) nas 4 legendas: a ferramenta usa a zona de anúncios do Reels (texto só até 65% da altura, y 1248). As legendas terminam em y 1500, 420 px acima da borda, dentro do que `04-roteiros.md` (400 px) e o pedido (320 px) definem. Subir até 1248 encolheria as telas do produto para cerca de 700 px de altura. Se o Reel for impulsionado como anúncio, subir as legendas (`assets/brand.css`, `.caption { bottom }`) e os quadros.
- `line_unread` no título do gancho (1,5 s para 6 palavras): o roteiro fixa 1,5 s; a mesma frase volta na capa e dentro da home nas cenas 6 e 7.
- `film_silent`: sem trilha por decisão (opção a).
- `timeline_track_too_dense` em `s2-passos.html` e `a-passos.html`: são os passos em corte seco, um arquivo por cena de propósito.
- `composition_unmounted` (com `--include-unmounted`): os arquivos dos cortes ficam em `compositions/` e são renderizados com `-c`, então o `index.html` não os monta.

## Pendências

1. O dono escolhe o som no app e desliga a legenda automática do Instagram.
2. Quando houver a gravação real do fluxo (plano de captura do roteiro 1), trocar as ilustrações e tirar o rótulo "Ilustração da página do BrotaSites" dessas cenas.
3. Conferir no app o corte da grade (3:4) da capa no dia da publicação.

## Revisão final independente (2026-12-15)

Revisor que não participou da produção. Skills: `superpowers:verification-before-completion` e `marketing-skills:copy-editing`. Nada foi publicado, agendado, enviado ou re-renderizado; nenhum código da plataforma mudou; nenhum commit.

### Os 7 itens

| # | Item | Resultado | Evidência |
|---|---|---|---|
| 1 | Afirmações com prova e iguais ao produto | **Passou com ressalvas** (corrigidas no texto) | Quadros a cada 0,5 s (`ffmpeg -i <vídeo> -vf fps=2`: 60 do principal, 18/24/24 dos cortes) lidos um a um em folhas de contato; capas lidas. Home de produção (`curl -sS -L https://brotasites.com.br/` → 200, texto extraído): P01 a P07, P10 a P15, P19, P20 e P21 batem palavra por palavra; preços e renovação batem com `pricing.ts`; P18, P25, P27 e P28 batem com `faq.ts`; `limits.ts` `freeDirectionRounds: 3`. Nenhum minuto, número de cliente ou depoimento no vídeo, capas, cortes, legendas, Stories, respostas ou mensagens. Achados: (a) "Depois de publicar, são 7 dias para desistir" contradiz o produto, que conta "7 dias do pagamento" (home e `faq.ts`); (b) resposta 9 dava `seunegocio.brotasites.com` como endereço fixo, sem "escolhido na hora de publicar" (P28); (c) resposta 4 dizia "a qualquer momento" sem a ressalva do FAQ; (d) mensagem de abordagem do 07 dizia "A gente faz o site ... pelo celular": "a gente faz" sugere serviço feito por pessoa e "pelo celular" não tem prova; (e) a cena 6 mostra textos da home que `legenda.txt` não listava; (f) P21 não listava os textos de horário e de conteúdo das ilustrações. Ressalva sem correção: no corte C, "Depois: 3 visuais." aparece sobre uma página só (a direção "Do seu jeito" no desktop), e as respostas de "Antes" são da ilustração da home, não as respostas que geraram a Padaria do Zé. Os rótulos estão na tela, mas a relação de causa fica sugerida |
| 2 | Vícios de IA e regras de voz | **Passou** | `grep -n -E '!\|—\|–\|pequeno negócio\|de bairro\|[Ee]tapa\|Você não vai acreditar\|Deixa eu te contar\|Concorda\?\|Comenta aí\|Qual você escolheria'` nos arquivos públicos e em `project/compositions/*.html`: só ocorrências em regras internas. Busca de emoji por faixa Unicode: nenhuma. Leitura: nenhum "não é X, é Y", nenhuma lista "sem X, sem Y" em texto público (as de 07, linhas 63 e 141, são regras internas), nenhuma pergunta que se responde sozinha (as perguntas do roteiro de respostas são do FAQ), nenhuma isca |
| 3 | Sem som, áreas seguras e formato | **Ressalva** | `ffprobe`: os 4 vídeos em h264 High, yuv420p, 1080x1920, 30/1 fps, sem faixa de áudio; duração 30,0 s (principal), 9,0 / 12,0 / 12,0 s (cortes). Caixa do conteúdo medida nos 126 quadros (diferença com o fundo): y de 274 a 1521 em todos, ou seja, fora dos 220 px de cima e dos 320 px de baixo (sobram 399 px). Legendas com no máximo 2 linhas; gancho visível no quadro 0 dos 4 vídeos; uma só chamada ("Crie o seu grátis. Link na bio.", com o botão "Criar meu site" da home). Falhas: **corte A, 4,5 a 6,5 s**: a fileira das 3 direções vai de x 50 a 1028, e o título "Outro caminho" chega a x ~1002, dentro da faixa dos botões do Instagram; **cena 4 do principal e corte C, 4,0 a 9,5 s**: o pan das direções leva texto das telas vizinhas até x 1079 (imagem de produto em movimento, não legenda; aceitável, mas some sob os botões). Cena 6: "Paga só para publicar." cortada na borda da janela |
| 4 | Direitos (fontes, animação, imagens, áudio) | **Ressalva** | Young Serif e Hanken Grotesk: OFL 1.1, textos em `project/assets/fonts/OFL-*.txt`, únicas fontes em `@font-face` de `assets/brand.css`. GSAP: `cmp` mostra que `assets/vendor/gsap.min.js` é idêntico ao `dist/gsap.min.js` do pacote npm `gsap@3.15.0`; cabeçalho "Subject to the terms at https://gsap.com/standard-license"; README do pacote: "100% FREE ... even for commercial use". O texto da licença em gsap.com não abriu (`curl` → 403 do proxy), então as restrições não foram lidas: a verificar pelo dono, porque o BrotaSites é um criador de sites. A GSAP só anima a renderização e não vai para o produto. Imagens: só capturas da home de produção e páginas geradas pelo motor do repositório (P21, P22). Áudio: nenhuma faixa (`ffprobe`). Tudo registrado em `provas.md`, "Imagens, marca e áudio" (linha da GSAP completada nesta revisão) |
| 5 | Nenhum dado real nem marca de terceiro na tela | **Passou** | Leitura dos quadros e das capas: só "Padaria do Zé" (fictícia, P22), "Centro", "Desde 1998" e horários de exemplo; nenhum telefone, @, nome de pessoa ou logo de terceiro (a rolagem da cena 5 para em "Serviços", antes do contato, `s5-celular.html` `y: -859`). Rótulos presentes: "Ilustração da página do BrotaSites" de 0 a 9 s no principal, de 0 a 4,5 s no A, de 0 a 9,5 s no B, de 0 a 4 s no C e nas capas; "Exemplo: negócio fictício. Fotos de teste." de 9 a 21 s no principal e em toda imagem da Padaria nos cortes. Ressalva fora da tela: a hashtag `#whatsappbusiness` usa marca da Meta |
| 6 | O CTA funciona | **Passou** | `curl -sS -L -o /dev/null -w "%{http_code} %{url_effective}"`: link da bio com UTM → `200` na mesma URL; link de Stories → `200` na mesma URL. `/criar` sem sessão → `307` para `/cadastro?voltar=%2Fcriar`, que responde `200` com o título "Criar conta · BrotaSites" e campos de e-mail e senha. Não testado: cadastro e formulário com conta nova (o revisor não cria contas) |
| 7 | Consistência entre 02, 06 e 07 | **Ressalva** | CTA, links de bio e Stories, `utm_campaign=ig-lancamento-2026-12`, UTMs de DM, @brotasites, data (qua 16/12/2026, 19h00, reserva ter 22/12) e dias da semana iguais nos três. Bio com 143 caracteres e nome com 29 (contados). Contradições: (1) no calendário de reserva do 07, D13 e D14 caíam juntos em 04/01 e o D14 virava "ou ter 05/01", contra a linha 46 e a seção 5, que pedem os dois Reels do teste na segunda (corrigido); D3 e D11 de reserva caíam em dias marcados "sem post" (anotado); (2) 06 usa os cortes para testar legendas (V1, V2, V3) e 07 usa os mesmos cortes para testar ganchos com a legenda fixa: os dois testes não cabem nos 14 dias, o dono escolhe um; (3) 06 proíbe mensagem a quem não escreveu primeiro e 07 propõe abordagem (já registrada no 07); (4) `provas.md` citava um `RESUMO.md` que não existe na pasta; (5) a tela 5 dos Stories pedia a `home-top.png` inteira, o que põe texto nos 400 px de baixo que o próprio 06 proíbe |

### O que mudou

| Arquivo | Antes | Depois |
|---|---|---|
| `06-publicacao.md`, linha Base | `provas.md` (P01 a P22) | `provas.md` (P01 a P28) |
| `06-publicacao.md`, comentário fixado (tabela e texto) | Depois de publicar, são 7 dias para desistir com devolução (texto pendente de revisão jurídica). | Depois do pagamento, são 7 dias para desistir com devolução (texto pendente de revisão jurídica). |
| `06-publicacao.md`, resposta 7 | Antes de publicar, você não paga nada. Depois de publicar, são 7 dias para desistir com devolução. | Antes de publicar, você não paga nada. Depois do pagamento, são 7 dias para desistir com devolução (texto pendente de revisão jurídica). |
| `06-publicacao.md`, resposta 4 | Pode voltar e mudar uma resposta a qualquer momento. E se não gostar ... | Pode voltar e mudar uma resposta a qualquer momento. Depois de escolher o visual, o estilo fica fixo. E se não gostar ... |
| `06-publicacao.md`, resposta 9 | No plano Essencial, o endereço é seunegocio.brotasites.com. | No plano Essencial, o endereço é seu-negocio.brotasites.com, com o nome escolhido na hora de publicar. |
| `06-publicacao.md`, Stories tela 5 | `home-top.png` inteira | `home-top.png` reduzida para caber entre y 250 e y 1520 e entre x 108 e x 972 |
| `07-plano-14-dias.md`, primeira mensagem da abordagem | A gente faz o site do seu negócio pelo celular, em 5 passos. | No BrotaSites, você faz o site do seu negócio em 5 passos. |
| `07-plano-14-dias.md`, calendário de reserva | D13: "passa para seg 04/01 com o D14 no dia seguinte"; D14: "seg 04/01/2027 (ou ter 05/01)" | D13: "passa para ter 05/01 (depois do D14, para o Reel do teste ficar na segunda, como o D7)"; D14: "seg 04/01/2027"; D5 e D12 de reserva marcados como dias que recebem a peça do D3 e do D11 |
| `legenda.txt` | Sem os textos da home na cena 6 | Linha "21,0 a 26,0 Dentro da imagem (topo da home em produção): ..." com P01, P02, P05, P20, P03 |
| `provas.md`, P21 | Lista sem os textos de horário e conteúdo | Acrescentados "Fecha às 19:00", "06:00 às 19:00", "Agora o site mostraria:", "Pão de fermentação natural, todo dia às 6h" |
| `provas.md`, P25 | Só "Pode, a qualquer momento." | Acrescentado "depois de escolher o visual, o estilo fica fixo", com a fonte nos dois documentos e a parte das cores em aberto |
| `provas.md`, criação aberta | "o teste de 2 minutos do `RESUMO.md`" | Nota de que o `RESUMO.md` não existe e do que o teste cobre |
| `provas.md`, linha da GSAP | Só a licença declarada | Conferência do arquivo com o pacote npm, a frase do README e a leitura da licença a verificar pelo dono |

`legenda.srt` não mudou: bate com os tempos e as frases do vídeo.

### Para o dono ou para re-render

1. **Re-render do corte A (bloqueia o corte A, não o principal):** em `project/compositions/a-tres.html`, `.a-row` vai de x 66 a 1014 e cresce 3% (`scale: 1.03`). Corrigir para `left: 108px`, `.a-col`, `.a-name` e `.a-phone` com `width: 276px`, `.a-phone img` com `width: 272px` e o zoom final em `scale: 1` (ou centralizar a fileira com 828 px de largura e no máximo `scale: 1.02`), para a fileira caber entre x 108 e 972.
2. **Opcional, cena 6 (`project/compositions/s6-preco.html`):** recortar a faixa de baixo da home (y ~1300 a 1900 de `home-top.png`) para "Paga só para publicar." não ficar cortado, como o próprio REVIEW de produção já sugeria. Pan das direções (`s4-direcoes.html`, `c-*`): se possível, manter as telas vizinhas fora de x > 960.
3. **Licença da GSAP:** ler https://gsap.com/standard-license (não abriu nesta sessão) e confirmar que não há restrição que alcance o BrotaSites. Se houver dúvida, trocar a animação por CSS ou WAAPI e re-renderizar.
4. **Teste com conta nova** antes de publicar (cadastro, confirmação do e-mail, 5 passos, envio): continua não verificado.
5. **Decidir:** qual teste roda nos cortes (legendas do 06 ou ganchos do 07); se a hashtag `#whatsappbusiness` fica (marca da Meta); a contradição sobre cores no FAQ; a abordagem por WhatsApp a quem não escreveu.
6. **No app no dia:** disponibilidade de @brotasites, limites de bio e hashtags, corte da capa na grade e o vídeo com a interface do Instagram por cima.
