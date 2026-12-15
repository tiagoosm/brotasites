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
