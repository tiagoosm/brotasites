# Resumo: lançamento do Instagram do BrotaSites (M01)

2026-12-15. Branch `claude/nifty-dijkstra-70n1gg`, sem merge em `main` e sem pull request. Nada foi publicado, agendado, enviado ou criado em nenhuma conta. Nenhum código da plataforma mudou.

## O que foi feito

- **Produto conferido antes de escrever.** Toda frase pública tem uma linha em `provas.md` (P01 a P28), com fonte e data.
- **Criação de sites aberta em produção.** A home não mostra "Estamos preparando a criação de sites". As variáveis de geração estão na Vercel (só os nomes foram lidos). 2 sites já passaram por direções e montagem. `/criar` leva ao cadastro. Falta testar com uma conta nova (item 1 de "O que depende de você").
- **Vídeo principal** (`video-principal.mp4`): 30 s, 1080x1920, 30 fps, sem trilha.
  - É a demonstração com as telas reais da home de produção (rotuladas "Ilustração da página do BrotaSites") e as 3 direções de um negócio fictício geradas pelo motor real (rotuladas "Exemplo: negócio fictício. Fotos de teste.").
  - Legenda queimada, gancho no quadro 0 e uma só chamada: "Crie o seu grátis. Link na bio."
- **Peças em volta do vídeo:**
  - 3 cortes em `cortes/` (9, 12 e 12 s);
  - capas `capa-9x16.png` e `capa-4x5.png`;
  - `legenda.txt` e `legenda.srt`, com o texto alternativo da capa;
  - projeto editável em `project/`, com a linha para renderizar de novo no `project/README.md`.
- **Documentos de apoio:**
  - `01-tendencias.md`: pesquisa de tendências.
  - `02-estrategia.md`: estratégia, bio e grade dos 9 posts.
  - `03-concorrencia.md`: concorrência (interno).
  - `04-roteiros.md`: os 3 roteiros, com o 1 escolhido.
  - `06-publicacao.md`: legenda, variações, hashtags, Stories, comentário fixado, respostas e horário.
  - `07-plano-14-dias.md`: plano de 14 dias e medição.
- **Revisão final por um agente independente** (`REVIEW.md`, última seção). Ele corrigiu textos em 06, 07, `legenda.txt` e `provas.md`. O único problema de vídeo que achou foi "Outro caminho" entrando na faixa dos botões no corte A. O orquestrador corrigiu e renderizou de novo: as 3 colunas agora ocupam x 108 a 972 (conferido no quadro de 5,5 s).

## Limites desta sessão (ditos sem rodeio)

- **Reels de referência:** nenhum foi assistido, porque a rede bloqueia instagram.com. As tendências vêm de artigos e de posições oficiais do Instagram, sempre marcadas assim. A tabela de Reels para você assistir está em `01-tendencias.md`.
- **Jornada do formulário:** não foi gravada nem cronometrada, porque esta sessão não cria contas. Por isso nenhum texto cita minutos. O vídeo usa as telas da home que reproduzem o formulário.
- **Logo:** os arquivos `brotasites-logo.svg` e `brotasites-icone-512.png` não estão no repositório. A marca foi feita com o broto do código (`components/brand.tsx`) e a Young Serif do repositório.
- **Chrome DevTools:** o MCP não existe nesta sessão. As capturas foram feitas com Playwright.

## O que depende de você

1. **Teste com conta nova antes de publicar:** em uma janela anônima, abra o link da bio, crie uma conta de teste, confirme o e-mail, responda os 5 passos com um negócio fictício e clique em "Enviar e ver as direções". Nenhuma tela pode mostrar "Estamos preparando a criação de sites". Se quiser, cronometre e anote em `provas.md`.
2. **Licença da GSAP:** a biblioteca só anima o render do vídeo e não entra no produto. Leia as restrições da licença sem custo em gsap.com: ela restringe o uso em ferramentas que concorrem com o construtor visual da Webflow. Se tiver dúvida, troque as animações por CSS e renderize de novo.
3. **Cores depois de escolher o visual:** o FAQ diz que as cores ficam fixas e o CLAUDE.md diz que podem mudar. Até você decidir, nenhuma resposta fala de cores.
4. **Abordagem por WhatsApp:** o plano de 14 dias propõe uma mensagem que pede permissão a negócios com contato comercial público. O kit de publicação só responde a quem escreveu primeiro. Até você decidir, a abordagem fica só pessoalmente e por DM.
5. **Teste A/B:** `06` usa os cortes para testar legendas e `07` usa os mesmos cortes para testar ganchos. Escolha um dos dois para os 14 dias.
6. **Hashtag #whatsappbusiness:** usa uma marca da Meta. Mantenha ou troque.
7. **Itens de `perguntas-ao-dono.md`:**
   - rosto na câmera;
   - voz própria;
   - data de lançamento;
   - nome @brotasites livre;
   - usar ou não os 2 sites de teste;
   - gravar a jornada real com uma conta de teste.

   Sem resposta, vale a sugestão padrão de cada um.
8. **Medição:** a plataforma não conta visitas nem guarda UTM, e o passo concluído não tem data. Decidir se isso muda está em `07-plano-14-dias.md` e é sua decisão. Nada foi criado no código.
9. **Detalhes que podem esperar:** na cena 6 do vídeo, a linha "Paga só para publicar." da home encosta na borda da janela (é legível pela legenda, que diz a frase inteira). Se o Reel virar anúncio, suba as legendas para a zona de anúncio.

## Ordem de publicação em 8 passos

1. Faça o teste com conta nova (item 1 acima). Se falhar, não publique.
2. Leia a licença da GSAP e decida (item 2).
3. Crie o perfil `@brotasites` no app e preencha nome, bio, categoria, e-mail e o link da bio com UTM, tudo de `02-estrategia.md`.
4. Publique primeiro 2 posts da grade (carrosséis de `02-estrategia.md`), para o perfil não estar vazio quando o Reel chegar. Feito isso, o Reel ainda vai entrar como post 1 da grade.
5. No dia e horário de `06-publicacao.md` (sugestão: quarta, 16/12/2026, 19h, Brasília), suba `video-principal.mp4` como Reel:
   - capa: `capa-9x16.png`, com o corte da grade conferido em `capa-4x5.png`;
   - legenda final e hashtags de `06-publicacao.md`, com o texto alternativo da capa;
   - som: escolha um som da biblioteca para empresas do Instagram, ou deixe sem som;
   - desligue a legenda automática, porque a legenda já está no vídeo.
6. Fixe o comentário de `06-publicacao.md` e o Reel no topo do perfil.
7. Publique a sequência de Stories do dia, com a figurinha de link e o UTM de Stories.
8. Siga o calendário e a rotina diária de `07-plano-14-dias.md` e responda com o roteiro de respostas de `06-publicacao.md`. Não tire conclusão antes das amostras mínimas escritas lá.

## Skills usadas

| Skill | Etapa | Observação |
|---|---|---|
| superpowers:brainstorming | Início | Sem conversa de perguntas: o pedido já tinha os padrões. Segui com eles e as dúvidas foram para `perguntas-ao-dono.md`. |
| find-skills:find-skills | Início | `npx skills find` com "instagram reels", "short form video" e "social media instagram" não achou nada. Não deu para saber se foi a rede ou falta de skill. |
| marketing-skills:product-marketing | A0 | Criou `.agents/product-marketing.md`. |
| marketing-skills:social, content-strategy, reverse-engineer-marketing, customer-research; watch:watch | A1 | A watch não baixou nada: o Instagram está bloqueado. |
| marketing-skills:marketing-plan, marketing-psychology, marketing-council, offers, launch | A2 | |
| marketing-skills:competitor-profiling, competitors | A3 | |
| marketing-skills:video, copywriting, marketing-psychology, social, copy-editing | A4 | |
| hyperframes:hyperframes, marketing-skills:video, chrome-devtools:chrome-devtools, impeccable:impeccable, design-taste-frontend:design-taste-frontend, emil-design-eng:emil-design-eng, marketing-skills:image | A5 | O MCP do Chrome DevTools não existe aqui, então as capturas usaram Playwright. Aviso de uso da HyperFrames: a CLI manda estatísticas pseudônimas. O comando extra de relatório que a skill pede não foi rodado. Para desligar as estatísticas: `npx hyperframes telemetry disable`. |
| marketing-skills:social, copywriting, ad-creative, sms, copy-editing | A6 | `sms` foi consultada só na parte de WhatsApp. Nada foi enviado. |
| marketing-skills:marketing-plan, content-strategy, analytics, attribution, ab-testing, marketing-loops, marketing-ideas, influencer-marketing, community-marketing, directory-submissions, link-building | A7 | As duas últimas só listam o que fazer depois dos 14 dias. |
| superpowers:verification-before-completion, marketing-skills:copy-editing | Revisão final | |

## Não usei (motivo)

| Skill | Motivo |
|---|---|
| anthropic-skills:copywriting | Não existe neste ambiente ("Unknown skill"). A marketing-skills:copywriting ficou no lugar. |
| anthropic-skills:watch, anthropic-skills:chrome-devtools, anthropic-skills:hyperframes, anthropic-skills:impeccable, anthropic-skills:design-taste-frontend, anthropic-skills:emil-design-eng, anthropic-skills:agent-desktop, anthropic-skills:find-skills | Com o prefixo `anthropic-skills:` elas não existem aqui. As equivalentes com outro prefixo foram usadas (tabela acima). |
| agent-desktop:agent-desktop | Nada precisou ser gravado fora do navegador. |
