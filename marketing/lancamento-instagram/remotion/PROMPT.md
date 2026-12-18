# Prompt: Reel "BrotaSites em ação" no Remotion

Prompt gerado em 2026-12-18 a pedido do dono. Projeto: `marketing/lancamento-instagram/remotion/`, criado com `create-video@latest --yes --blank --skills` (Remotion 4.0.550, versões fixadas). Trabalhe em pt-BR, não altere o código da plataforma e não faça commit (o orquestrador faz). Nada é publicado, enviado ou comprado.

## Skills obrigatórias

Use cada uma ANTES da etapa em que ela vale e cite no relatório final o que aplicou de cada uma. Pular qualquer uma é falha.

**Skills do ambiente (ferramenta Skill), nesta ordem:**

1. `marketing-skills:video`: estrutura do vídeo curto, ritmo e gancho.
2. `marketing-skills:social`: Reels, legenda queimada, áreas seguras.
3. `marketing-skills:marketing-psychology`: o que cada gatilho de 3 s faz pela atenção, sem manipulação.
4. `marketing-skills:copywriting` e depois `marketing-skills:copy-editing`: texto na tela e legendas.
5. `impeccable:impeccable`, `design-taste-frontend:design-taste-frontend` e `emil-design-eng:emil-design-eng`: direção visual e movimento (curvas, molas, contenção).
6. `superpowers:verification-before-completion`: antes de dizer que está pronto.

**Skills do Remotion instaladas no projeto (invoque cada uma pela ferramenta Skill, pelo nome, e leia os arquivos de apoio citados em `.agents/skills/<nome>/`):**

7. `remotion-best-practices`: o roteador. Siga a regra de preservar mudanças do usuário.
8. `remotion-create`, com `video-layout.md`.
9. `remotion-studio`: abrir o Studio antes de editar a composição e manter aberto.
10. `remotion-markup`: `compositions.md`, `multi-scene-video.md`, `sequencing.md`, `timing.md`, `transitions.md`, `effects.md`, `motion-blur.md`, `text-highlights.md`, `images.md`, `local-fonts.md` e `measuring-text.md`.
11. `remotion-interactivity`: deixe a marcação editável no Studio.
12. `remotion-captions`: `import-srt-captions.md` e `display-captions.md`.
13. `remotion-render`.
14. `remotion-license`: só para registrar a regra de licença. Não compre nada e não use o MCP nem o painel do Remotion.

## O vídeo

Uma composição `BrotaReelAcao`, 1080x1920, 30 fps, de 30 a 35 s, vertical para Reels. O estilo é dinâmico, de "action effects": cortes secos, zooms de impacto com mola, texto cinético que entra batendo, rastro de movimento (motion blur), linhas de velocidade, sacudida curta de câmera e partículas de folhas. Tudo nas cores e formas da marca BrotaSites, nunca em cores aleatórias.

### Conteúdo

Só o que o produto sustenta. A base é o roteiro 1 de `../04-roteiros.md` e as frases de `../legenda.srt`, todas com prova em `../provas.md` (P01 a P28). Nenhuma frase nova sem ID de prova. Nenhum número, tempo de uso, preço ou depoimento além do que está lá. A ordem:

| Tempo (aprox.) | Cena | Frase (legenda) | Prova |
|---|---|---|---|
| 0 a 3 s | Gancho | 5 passos e seu site pronto. | P01 |
| 3 a 15 s | Os 5 passos, um a cada ~2,4 s, um broto crescendo junto | Você responde um passo por tela. (e o nome de cada passo: Seu negócio, Marca e sensação, Páginas, Conteúdo, Contato) | P11, P04, P21 |
| 15 a 18 s | Escolha | Depois, escolhe entre 3 visuais. | P02 |
| 18 a 21 s | As 3 direções | As cores que você escolheu ficam exatas nas 3. | P06, P22 |
| 21 a 24 s | Site no celular | No celular, seu cliente chama no WhatsApp com um toque. | P07, P19 |
| 24 a 27 s | Preço | Criar é grátis. Você só paga para publicar. | P03 |
| 27 a 30+ s | Chamada | Crie o seu grátis. Link na bio. | P03 |

### Gatilhos a cada 3 s (obrigatório)

Em cada múltiplo de 3 s (0, 3, 6, 9, 12, 15, 18, 21, 24, 27 e 30) precisa acontecer uma quebra de padrão visível, cada uma diferente da anterior: zoom de impacto, corte em chicote com rastro, explosão de folhas, palavra que entra batendo, contador "Passo N de 5" girando, broto que brota, flash curto em verde-folha ou papel, mudança de enquadramento.

- Registre os 11 gatilhos numa tabela em `REVIEW-remotion.md`: o tempo, o efeito e o quadro de prova.
- Segurança: nenhum flash de tela cheia acima de 3 por segundo (WCAG 2.3.1), sem vermelho saturado e sem efeito estroboscópico.

### Identidade visual (obrigatório)

- **Cores** (`/home/user/brotasites/docs/platform-design.md`): Paper `#F7F8F3`, Ink `#14241B`, Leaf `#2F7A4A`, Leaf deep `#22603A`, Leaf wash `#E2EFE4`, Stem `#2F5D45`. Pollen `#E2B23C` só para destaque pontual.
- **O broto:** o SVG de `/home/user/brotasites/apps/platform/src/components/brand.tsx` (viewBox 24, um caule e duas folhas).
  - Ele cresce desenhando o caule com `stroke-dashoffset`, depois as folhas se abrem com mola e uma leve torção, e balançam 2,5°.
  - Durante os 5 passos, um caule único sobe pela tela e abre uma folha a cada passo. No passo 5, abre o broto completo. É a mesma ideia do caule da home (`platform-design.md`, "Home page stem").
- **Folhas:** partículas de folhas nas cores Leaf e Leaf wash nas transições.
- **Fontes:** wordmark "BrotaSites" em Young Serif, texto em Hanken Grotesk. Use os arquivos e licenças de `../project/assets/fonts/`, copiados para `public/fonts/` e carregados como fontes locais.
- **Marca:** a logo (broto mais wordmark) aparece no começo e na chamada final.

### Imagens

Só imagens reais, de `../project/assets/img/`, copiadas para `public/img/`: os passos, a escolha, as 3 direções da Padaria do Zé (negócio fictício), o celular, o preço e o botão. Nada de interface desenhada nem gerada por IA. Os rótulos ficam visíveis sempre que as imagens aparecem:

- "Ilustração da página do BrotaSites" (P21);
- "Exemplo: negócio fictício. Fotos de teste." (P22).

Formas, folhas, linhas de velocidade e o broto são elementos gráficos da marca e podem ser desenhados.

### Legendas (obrigatório)

- Monte um JSON no tipo `Caption` de `@remotion/captions` com tempo palavra a palavra. Não há áudio, então os tempos vêm do ritmo das cenas.
- Mostre no estilo TikTok (`createTikTokStyleCaptions`): a palavra atual em destaque (Leaf sobre placa clara ou Paper sobre placa Leaf), no máximo 2 linhas, alto contraste e legível sem som.
- Não mexa em `../legenda.srt`, que é do primeiro vídeo. Grave a legenda deste em `../legenda-acao.srt`.

### Áreas seguras

Todo texto fica dentro de x 108 a 972, abaixo de y 220 e acima de y 1600 (320 px de baixo livres). Nada essencial nos 120 px da direita na altura dos botões do Instagram. Uma única chamada para ação, no fim.

### Áudio

Sem trilha e sem efeito sonoro: não há licença verificada. O som é escolhido no app pelo dono. Não baixe nada de remotion.media nem de bibliotecas de som.

### Regras de texto

Sem ponto de exclamação, sem travessão, "seu negócio" (nunca "pequeno negócio" nem "de bairro"), "passo" (nunca "etapa"), sem vícios de texto de IA, sem concorrentes, sem minutos.

## Execução

1. **Pacotes:** instale só pacotes oficiais do Remotion na mesma versão exata 4.0.550 (por exemplo `@remotion/captions`, `@remotion/transitions`, `@remotion/motion-blur`, `@remotion/layout-utils`, `@remotion/paths`), com `npm i --save-exact`. Nada fora disso sem perguntar.
2. **Studio:** abra com `npx remotion studio --no-open` em segundo plano. Confira com Playwright (`NODE_PATH=$(npm root -g)`) que a página e a composição carregam e tire 1 captura. Anote a URL, que só funciona dentro deste contêiner.
3. **Construção:** escreva as cenas em `src/` (uma pasta por cena, componentes da marca em `src/brand/`) e registre a composição em `src/Root.tsx`. Mantenha a composição de exemplo só se não atrapalhar; o ideal é substituí-la.
4. **Lint:** rode `npm run lint` sem erros.
5. **Renders de teste:**
   - quadros com `npx remotion render BrotaReelAcao out/frames --frames=0,45,90,...` a cada 1,5 s e com `--is-production=false`;
   - olhe cada quadro (Read) e corrija o que sair da área segura, o que ficar ilegível e o que não mostrar o gatilho.
   - Se o download do navegador do Remotion for bloqueado pela rede, use `--browser-executable` com o Chromium de `/opt/pw-browsers/` e registre o motivo.
6. **Render final:** `npx remotion render BrotaReelAcao ../video-acao.mp4 --codec=h264 --is-production=false`. Não passe `--license-key`: o dono ainda não confirmou se cabe na licença grátis (até 3 pessoas). Confira com ffprobe: H.264, 1080x1920, 30 fps, 30 a 35 s, sem áudio.
7. **Arquivos finais:**
   - `../provas.md`, seção "Imagens, marca e áudio": linhas novas para o Remotion (versão, licença e a condição de até 3 pessoas).
   - `REVIEW-remotion.md` neste projeto: a tabela dos gatilhos, as áreas seguras, as provas por frase e os problemas abertos.
   - `README.md` deste projeto: uma linha para abrir o Studio e uma para renderizar.
8. **Repositório:** `git status` só pode mostrar mudanças em `marketing/`. `node_modules/` e `out/` ficam fora do Git (o `.gitignore` já cobre).

## Relatório final

Em até 20 linhas:

- o arquivo e a duração;
- os 11 gatilhos;
- o que cada skill obrigatória mudou;
- a URL do Studio e o processo dele ainda rodando (PID);
- problemas abertos.
