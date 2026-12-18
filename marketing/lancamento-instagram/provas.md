# Provas

Toda afirmação pública do lançamento (vídeo, capa, legenda, Stories, carrosséis, respostas) tem uma linha aqui. Se não está aqui, não vai ao ar.

## Verificações do produto (2026-12-15)

| ID | Afirmação | Fonte | Como foi verificado | Data |
|---|---|---|---|---|
| P01 | "5 passos e seu site pronto." | `docs/platform-copy.md` (slogan); home em produção | Leitura do arquivo e do HTML de https://brotasites.com.br | 2026-12-15 |
| P02 | "Responda, escolha entre 3 visuais e publique." | `docs/platform-copy.md`; home | Idem | 2026-12-15 |
| P03 | "Criar é grátis. Você só paga para publicar." | `docs/platform-copy.md`, chamada final da home | Idem | 2026-12-15 |
| P04 | O formulário tem 5 passos: Seu negócio, Marca e sensação, Páginas, Conteúdo, Contato | `packages/schema/src/v1.2/form.ts` (`formSteps12`); home em produção | Leitura do código e do HTML. Divergência: `docs/platform-copy.md` ainda chama o passo 3 de "Seções"; o código e o site dizem "Páginas". Vale o código. | 2026-12-15 |
| P05 | 3 direções: "Do seu jeito", "Um passo além", "Outro caminho" | `docs/platform-copy.md`; home; FAQ | Leitura | 2026-12-15 |
| P06 | As cores que você escolheu ficam exatas nas 3 direções | `docs/product.md` (E57); FAQ "O que são as 3 direções?" | Leitura | 2026-12-15 |
| P07 | Todo site tem: WhatsApp a um toque; Aberto ou fechado, na hora; Como chegar; Feito para o celular; Pronto para o Google | Home, seção "O que todo site tem" | Leitura do HTML de produção | 2026-12-15 |
| P08 | Preços: Essencial R$ 197, Completo R$ 297, Premium R$ 497, pagamento único, 12 meses de hospedagem | `apps/platform/src/config/pricing.ts`; home | Leitura | 2026-12-15 |
| P09 | Sem preço de lançamento | `pricing.ts`: `launchPrice: null` nos 3 planos | Leitura | 2026-12-15 |
| P10 | "7 dias para desistir com devolução" (texto exato do card de plano; o site marca "pendente de revisão jurídica") | Home; `pricing.ts` (`guaranteeDays: 7`, `legalReviewed: false`) | Leitura | 2026-12-15 |
| P11 | "Não. Se você usa WhatsApp, consegue. 5 passos, um por tela." | `apps/platform/src/content/faq.ts` | Leitura | 2026-12-15 |
| P12 | "Tudo fica salvo. Feche e volte quando quiser." | Home, "Como funciona" | Leitura | 2026-12-15 |
| P13 | "O site fica bonito sem fotos, e você envia depois." | FAQ | Leitura | 2026-12-15 |
| P14 | "Preços, horários, endereço, contatos e depoimentos vêm só das suas respostas." | FAQ | Leitura | 2026-12-15 |
| P15 | Sem logo, o site ganha um monograma | `form.ts` (descrição do passo 2); home | Leitura | 2026-12-15 |
| P16 | Ajustes pelo painel: 7 dias, 30 dias ou 12 meses conforme o plano | `pricing.ts` | Leitura | 2026-12-15 |
| P17 | Renovação opcional por ano: R$ 79, R$ 149, R$ 249 | `pricing.ts` (`renewalPerYear`) | Leitura | 2026-12-15 |
| P18 | O rascunho fica num endereço particular, fora do Google | FAQ "Quem vê o meu rascunho?" | Leitura | 2026-12-15 |
| P19 | Linhas de apoio de "O que todo site tem": "Botão fixo que abre a conversa com você." / "O site mostra se você está aberto agora." / "Um toque abre a rota até você no mapa." / "Rápido e bonito na tela do seu cliente." / "Título, descrição e dados do negócio já configurados." | Home em produção, seção "O que todo site tem" | Leitura do HTML de https://brotasites.com.br | 2026-12-15 |
| P20 | O formulário fica salvo na conta; o rascunho só você vê até publicar | Home ("5 passos · Salvos na sua conta."); FAQ | Leitura | 2026-12-15 |

| P21 | Textos dentro das telas ilustrativas da home usadas no vídeo: "Passo N de 5 · Seu negócio / Marca e sensação / Páginas / Conteúdo / Contato", "Qual é o seu negócio?", "Como você quer que o seu negócio pareça?", "Quais páginas o seu site vai ter?", "O que você oferece?", "Como os clientes falam com você?", "Escolha entre 3 visuais", "Receba 3 propostas feitas com as suas respostas e escolha uma. Depois, confira, aprove e publique.", "Aberto agora", "Fecha às 19:00", "06:00 às 19:00", "Agora o site mostraria:", "Pão de fermentação natural, todo dia às 6h", "Criar meu site". São ilustrações da própria home que reproduzem o formulário (não são gravação do formulário com conta) | Home em produção; `project/capturas/home-full.png` | Captura com Playwright, celular 390 px a 2,77x | 2026-12-15 |
| P22 | As imagens das 3 direções da "Padaria do Zé" vêm do motor e dos templates reais do BrotaSites, para um negócio fictício do repositório, com a IA em modo simulado (sem chamada ao modelo) e fotos de teste. Rótulo obrigatório na tela: "Exemplo: negócio fictício. Fotos de teste." | `docs/ai-evals/baseline-2026-12-13/` e `docs/ai-evals/README.md` ("Made in simulated mode") | Leitura | 2026-12-15 |
| P23 | Alguns temas a plataforma não publica; o formulário avisa e nada é cobrado | `docs/categories.md`, "Blocked (the form refuses, explains kindly and charges nothing)"; `docs/platform-copy.md` ("Esse tipo de negócio a gente não atende." ... "Nada foi cobrado.") | Leitura | 2026-12-15 |
| P24 | Os sites não têm carrinho de compras nem formulário de contato; o contato é por WhatsApp, telefone e e-mail | CLAUDE.md, "Product rules" | Leitura | 2026-12-15 |
| P25 | "Pode, a qualquer momento." (mudar uma resposta); depois de escolher o visual, o estilo fica fixo (o FAQ diz "só cores e estilo ficam fixos"; o CLAUDE.md trava a identidade depois da aprovação; os dois concordam sobre o estilo, a parte das cores segue em aberto); 3 rodadas de direções grátis (a primeira e 2 refazeres), depois 1 por hora | `faq.ts` ("Posso voltar e mudar uma resposta?", "O que são as 3 direções?"); `config/limits.ts` (`freeDirectionRounds: 3`) | Leitura | 2026-12-15 |
| P26 | "Depois, à parte, com o valor informado antes." (mudanças depois do prazo do plano) | `faq.ts` ("Posso mudar o site depois de publicar?") | Leitura | 2026-12-15 |
| P27 | "Depende de você. Tudo fica salvo: continue de onde parou." | `faq.ts` ("Quanto tempo leva?") | Leitura | 2026-12-15 |
| P28 | Endereço `seu-negocio.brotasites.com`, escolhido na hora de publicar; nos planos Completo e Premium, conexão do seu próprio domínio incluída, com registro e renovação por sua conta no registrador (registro automático desligado, `DOMAINS_REGISTRAR_MODE=off`) | `faq.ts` ("Qual vai ser o endereço do meu site?"); Vercel Production (nome e valor `off` da variável, comentário de 2026-12-08); home ("Use o seu próprio domínio (conexão incluída)") | Leitura | 2026-12-15 |
| P29 | "Depois escolha entre 3 direções." e "Gere seu site agora, link na bio." (legendas e textos de `video-acao.mp4`, versão de 2026-12-18) | Texto pedido pelo dono em 2026-12-18. Base: as 3 direções por rodada (CLAUDE.md, "Directions"; P02) e a criação grátis aberta em produção (P03, seção abaixo). "Gere" quer dizer criar e ver as direções, que é grátis; publicar é pago (P03) | Leitura | 2026-12-18 |

**Contradição a decidir pelo dono (não use cores em respostas até decidir):** o FAQ diz "Depois de escolher o visual, só cores e estilo ficam fixos." e o CLAUDE.md diz que, depois da aprovação, as cores ainda podem mudar ("colors (with AA contrast) can change").

## A criação de sites está aberta em produção?

Sim, com o que esta sessão consegue ver sem criar conta (2026-12-15):

- As variáveis que a plataforma exige para abrir a criação (`TRIGGER_SECRET_KEY`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_KV_NAMESPACE_ID`, `CLOUDFLARE_KV_API_TOKEN`, `NEXT_PUBLIC_PREVIEW_ORIGIN`, `EXPORT_SECRET`, `NEXT_PUBLIC_BASE_DOMAIN`) existem na Vercel, ambiente Production. Lidos só os nomes, nunca os valores.
- Consulta somente leitura no Supabase: 2 sites, ambos em `awaiting_approval` (passaram por direções e montagem), última mudança em 2026-12-14. Nenhum site no ar ainda.
- `/criar` sem sessão leva a `/cadastro?voltar=%2Fcriar` (HTTP 200). A home não mostra "Estamos preparando a criação de sites".
- Não verificado: o fluxo completo de cadastro e formulário com uma conta nova (esta sessão não cria contas). Antes de publicar o vídeo, o dono faz o teste com conta nova descrito no `RESUMO.md` (cadastro, confirmação do e-mail, os 5 passos e o envio).

## Medições de tempo

Nenhuma. O tempo do fluxo só pode ser medido com uma conta, e esta sessão não cria contas. Por isso nenhum texto público cita minutos. Quando o dono gravar a jornada, anotar aqui: data, aparelho, rede, início (clique em "Criar meu site") e fim (clique em "Enviar e ver as direções"), e repetir 3 vezes. O vídeo só cita tempo se as 3 medições ficarem próximas.

| Data | Quem | Aparelho | Do clique em "Criar meu site" a "Enviar e ver as direções" | Observação |
|---|---|---|---|---|
| | | | | |

## Imagens, marca e áudio

(preenchido pelos agentes de produção e revisão)

| Recurso | Onde aparece | Origem | Licença | Data |
|---|---|---|---|---|
| Recortes de `project/capturas/home-full.png` (passos 1 a 5, "Escolha entre 3 visuais", "O que todo site tem") em `project/assets/img/passo-1.png` a `passo-5.png`, `escolha.png`, `todo-site.png` | Vídeo (cenas 1 a 3), cortes A, B e C, capas | Home em produção (https://brotasites.com.br), captura Playwright 390 px a 2,77x; recorte com ffmpeg. Ilustrações da própria home, com rótulo "Ilustração da página do BrotaSites" (P21) | Material próprio do BrotaSites | 2026-12-15 |
| `project/capturas/home-top.png` e o recorte `botao-criar.png` (botão "Criar meu site") | Vídeo (cenas 6 e 7), fim dos cortes | Home em produção, mesma captura | Material próprio do BrotaSites | 2026-12-15 |
| Páginas da Padaria do Zé nas 3 direções (`padaria-do-seu-jeito.png`, `padaria-um-passo-alem.png`, `padaria-outro-caminho.png`, `padaria-do-seu-jeito-desktop.png`, `padaria-celular-pagina.png`, `padaria-celular-topo.png`, `padaria-celular-whatsapp.png`) | Vídeo (cenas 4 e 5), cortes A e C | Gerador do repositório: o job real de direções (`apps/jobs`, pipeline e templates de produção) com `AI_MODE=simulated` (sem chamada ao modelo), negócio fictício "Padaria do Zé" de `@brotasites/ai/evals`, fotos de teste de `packages/templates/e2e/fixture-v12/assets`; capturado com Playwright a 390 px x 2,77 (e 1280 x 800 para o desktop). Única mudança nos dados de entrada: a descrição do negócio fictício foi trocada por "Pães de fermentação natural, bolos por encomenda e café da manhã desde 1998." para tirar "Padaria de bairro". Direções geradas: fiel-a-marca (acolhedor), evolucao (acolhedor), contraste (moderno). Rótulo na tela: "Exemplo: negócio fictício. Fotos de teste." (P22) | Material próprio do BrotaSites; fotos de teste do repositório | 2026-12-15 |
| Broto (SVG) e palavra "BrotaSites" | Vídeo (cena 7), capas | `apps/platform/src/components/brand.tsx` (3 paths, viewBox 24); verde Leaf `#2F7A4A` | Marca própria | 2026-12-15 |
| Fonte Young Serif 400 | Títulos do vídeo e das capas | `packages/catalog/fonts/young-serif/` (cópia em `project/assets/fonts/`) | SIL Open Font License 1.1 (`project/assets/fonts/OFL-young-serif.txt`) | 2026-12-15 |
| Fonte Hanken Grotesk 400 a 700 (a fonte de texto da plataforma, `docs/platform-design.md`) | Legendas, rótulos | Pacote npm `@fontsource/hanken-grotesk` 5.3.1 (registry.npmjs.org) | SIL Open Font License 1.1 (`project/assets/fonts/OFL-hanken-grotesk.txt`) | 2026-12-15 |
| GSAP 3.15.0 (`project/assets/vendor/gsap.min.js`) | Só no projeto (anima o vídeo; não aparece) | Pacote npm `gsap` 3.15.0 | "Standard no-charge license" da GSAP (https://gsap.com/standard-license), conforme `package.json` do pacote. Revisão final (2026-12-15): o arquivo é idêntico ao `dist/gsap.min.js` do pacote npm 3.15.0, cujo README diz "100% FREE ... even for commercial use"; o texto da licença em gsap.com não abriu (host bloqueado nesta sessão). **A verificar pelo dono:** ler as restrições da licença, porque o BrotaSites é um criador de sites; aqui a GSAP só anima a renderização do vídeo e não vai para o produto | 2026-12-15 |
| Áudio | Nenhum | O vídeo e os cortes saem sem trilha (opção a). O dono escolhe no app um som da Coleção de Sons da Meta / biblioteca de sons para empresas e confere no dia se a conta comercial pode usá-lo | Não se aplica | 2026-12-15 |
| Remotion 4.0.550 (`remotion`, `@remotion/cli` e os pacotes oficiais `@remotion/captions`, `@remotion/transitions`, `@remotion/motion-blur`, `@remotion/layout-utils`, `@remotion/paths`, `@remotion/fonts`, todos 4.0.550 fixados) | Só no projeto `remotion/` (monta e renderiza `video-acao.mp4`; não aparece no vídeo) | Pacotes npm (registry.npmjs.org) | Licença do Remotion: grátis para pessoas e empresas de até 3 pessoas, com uso comercial ("Free License", https://www.remotion.dev/docs/license/pricing.md, lida em 2026-12-18); acima disso exige licença de empresa paga. **Confirmado pelo dono em 2026-12-18:** o BrotaSites tem até 3 pessoas, então cabe na licença grátis. Renders finais daqui em diante com `--license-key=free-license` (skill `remotion-render`); o `video-acao.mp4` de 2026-12-18 saiu antes da confirmação, com `--is-production=false` e sem chave. Nada foi comprado. Se a equipe passar de 3 pessoas, é preciso comprar a licença de empresa antes do próximo render | 2026-12-18 |
| Navegador do render do Remotion | Só no projeto | O download do Chrome Headless Shell do Remotion (remotion.media) é bloqueado nesta sessão; os renders usaram `--browser-executable` com o Chromium headless shell 158 do Playwright em `/opt/pw-browsers/` | Não se aplica | 2026-12-18 |
| Imagens reais em `remotion/public/img/`, versão de 2026-12-18 (pedido do dono): só `doce-lar-do-seu-jeito.png`, `doce-lar-um-passo-alem.png`, `doce-lar-outro-caminho.png` e `doce-lar-celular-pagina.png`; as capturas da home (passos, escolha, preço, botão "Criar meu site") e as da Padaria do Zé saíram do vídeo; fontes em `remotion/public/fonts/` | `video-acao.mp4` | Doce Lar Confeitaria é um negócio fictício do conjunto de avaliação (`packages/ai/src/evals/businesses.ts`). As 3 direções saíram do job real de direções (`apps/jobs`, `runJob`, pipeline e templates de produção) em modo simulado, sem chamada de IA, com as fotos de teste de `packages/templates/e2e/fixture-v12/assets`, como nas folhas de `docs/ai-evals/`; captura Playwright 390 px a 2,77x, recorte 1080x1920 com ffmpeg, sem edição. Trocada a Padaria do Zé porque as 3 direções dela saem quase iguais; as da Doce Lar mudam cor e tipografia. Rótulo "Exemplo: negócio fictício. Fotos de teste." (P22) | Imagens do próprio produto | 2026-12-18 |
| Broto animado (o broto grande dos passos, com uma folha por passo e o broto da marca na ponta), folhas, linhas de velocidade | `video-acao.mp4` | Desenhados no código a partir do SVG de `apps/platform/src/components/brand.tsx` e das cores de `docs/platform-design.md` | Marca própria | 2026-12-18 |
| Áudio de `video-acao.mp4` | Nenhum | Sem trilha e sem efeito sonoro (sem licença verificada); o dono escolhe o som no app | Não se aplica | 2026-12-18 |
