# 01. Tendências de Reels para o lançamento do BrotaSites

Agente A1 (pesquisa de tendências). Data da pesquisa: 2026-12-15. Contexto do produto: `.agents/product-marketing.md`.

## Limites da pesquisa

- **Instagram e TikTok bloqueados nesta sessão.** Teste feito uma vez em 2026-12-15: `curl https://www.instagram.com/` e `curl https://www.tiktok.com/` devolveram `CONNECT tunnel failed, response 403` (o proxy da sessão não permite esses hosts).
- **Nenhum Reel foi assistido.** A skill `watch` precisa baixar o vídeo e não consegue com esses hosts bloqueados. Nada neste arquivo descreve um Reel como "visto". Por isso nenhum padrão abaixo leva o rótulo "visto em N referências".
- **Páginas oficiais também bloqueadas para leitura direta.** Tentei abrir `creators.instagram.com` e `meioemensagem.com.br` e os dois falharam (host fora da rede permitida). O que está como "posição oficial do Instagram" foi encontrado por busca: o título e o link da página oficial apareceram, e o conteúdo veio do resumo da busca e da imprensa que cobriu o anúncio. Antes de citar qualquer frase literal, o dono deve abrir o link oficial.
- **O que foi possível:** busca na web (WebSearch) por artigos, relatórios de ferramentas (Buffer, Socialinsider, Fanpage Karma, mLabs), cobertura de imprensa dos anúncios do Instagram e páginas da Central de Ajuda que apareceram nos resultados.
- **Viés das fontes:** a maioria dos estudos de duração, formato e horário é de empresas que vendem ferramentas de agendamento ou vídeo, com dados próprios e métodos diferentes. Os números não se comparam entre si.
- **Pedido original não cumprido:** assistir 10 Reels de construtores de site e 5 de negócios brasileiros que viralizaram. No lugar, a tabela no fim lista candidatos com link para o dono assistir, com os campos de observação em branco.

## Padrões que se repetem

### 1. Os primeiros segundos decidem, e agora o Instagram mede isso

- **O que dizem:** o Instagram adicionou aos Insights de cada Reel um gráfico de retenção e a "taxa de pulo" (skip rate), a parcela de quem passa o vídeo nos primeiros segundos. Fontes descrevem a janela como os primeiros 3 segundos e dizem que a taxa de pulo substituiu a antiga taxa de visualização.
- **Fontes:**
  - Social Media Today, "Instagram adds retention insights for Reels", ago. 2025: https://www.socialmediatoday.com/news/instagram-adds-retention-insights-reels/758464/
  - Sprout Social (definição de 3 s), central de suporte, 2025: https://support.sproutsocial.com/hc/en-us/articles/44454470746253
  - Inman, 2025-03-07, relato de conselho de Adam Mosseri sobre o gancho nos primeiros segundos: https://www.inman.com/2025/03/07/head-of-instagram-reveals-secrets-to-social-media-success/
- **Confiança:** a métrica existe nos Insights: posição oficial do Instagram (relatada pela imprensa; página oficial não aberta). "3 segundos" como regra: relato de artigo.
- **Para o BrotaSites:** o primeiro quadro precisa já mostrar o produto ou o resultado (o site no celular), sem logo de abertura.

### 2. Tempo assistido, envios por alcance e curtidas por alcance são os sinais que o próprio Mosseri cita

- **O que dizem:** em jan. 2025 Mosseri apontou tempo assistido, curtidas e envios (compartilhar por mensagem) como os três sinais mais importantes. Coberturas dizem que envios pesam um pouco mais para alcançar quem não segue a conta, e curtidas um pouco mais para quem já segue. O próprio Mosseri usa "um pouco mais importante", sem pesos.
- **Fontes:**
  - Social Media Today, jan. 2025: https://www.socialmediatoday.com/news/instagram-shares-algorithm-insights-2025/738034/
  - Buffer, guia do algoritmo, atualizado em 2026: https://buffer.com/resources/instagram-algorithms/
- **Confiança:** posição oficial do Instagram (fala de Mosseri relatada por artigo; vídeo original não assistido).
- **Para o BrotaSites:** um Reel que alguém manda para um amigo dono de negócio ("olha isso para a sua loja") vale mais que um Reel bonito. O roteiro deve dar um motivo para enviar.

### 3. Conteúdo original é condição para ser recomendado; repost e marca d'água de outra plataforma derrubam o alcance

- **O que dizem:**
  - Em 2026-04-30 o Instagram anunciou que contas que publicam principalmente conteúdo de outros deixam de ser recomendadas a quem não as segue, agora também em fotos e carrosséis, e não só em Reels. Marca d'água, borda ou legenda nova sobre conteúdo alheio não tornam o post original. Quando há duas cópias iguais, só a original é recomendada.
  - Desde fev. 2021 o Instagram reduz a distribuição de Reels com marca d'água de outro app (o caso do logo do TikTok). Mosseri esclareceu depois que o logo da própria marca é aceito.
  - A Central de Ajuda diz que o Instagram tenta mostrar menos Reels sem som, borrados ou de baixa resolução, com bordas, logos ou marcas d'água, ou com a maior parte da imagem coberta por texto.
- **Fontes:**
  - Instagram Creators, "Rewarding original creators on Instagram" (link oficial encontrado, não aberto): https://creators.instagram.com/blog/rewarding-original-creators-on-instagram
  - TechCrunch, 2026-04-30: https://techcrunch.com/2026/04/30/instagram-restricts-reach-of-content-aggregators-in-new-crackdown/
  - Tubefilter, 2026-04-30: https://tubefilter.com/2026/04/30/instagram-removes-algorithm-recommendations-repost-content-aggregator
  - The Next Web, 2021-02-10: https://thenextweb.com/news/instagram-wont-recommend-reels-with-a-tiktok-logo-and-its-unfair
  - Social Media Today, esclarecimento sobre o logo próprio (data não verificada): https://www.socialmediatoday.com/news/instagram-clarifies-including-your-own-logo-on-a-reel-is-ok/730852/
  - Central de Ajuda do Instagram (Reels e recomendações): https://help.instagram.com/1525585517644948
  - Central de Ajuda, Diretrizes de Recomendação: https://help.instagram.com/313829416281232
- **Confiança:** posição oficial do Instagram.
- **Para o BrotaSites:** gravar e editar direto para o Instagram. Se o mesmo vídeo for também para o TikTok, exportar o arquivo limpo do editor, nunca baixar do TikTok com a marca d'água.

### 4. Legenda queimada ajuda quem assiste sem som, mas não pode cobrir a tela

- **O que dizem:** artigos de ferramentas de vídeo dizem que legenda na tela segura a atenção de quem assiste sem som. A Central de Ajuda, porém, lista "maior parte da imagem coberta por texto" entre os motivos para mostrar menos um Reel. A RNID lembra que a legenda automática do Instagram se sobrepõe à legenda gravada no vídeo e recomenda desligar uma delas.
- **Fontes:**
  - Central de Ajuda do Instagram: https://help.instagram.com/1525585517644948
  - RNID, "How to use video captions on Instagram" (data não verificada): https://rnid.org.uk/?p=15164
  - Opus, "Instagram Reels caption and subtitle best practices", 2026: https://www.opus.pro/blog/instagram-reels-caption-subtitle-best-practices
- **Confiança:** limite de texto na tela: posição oficial do Instagram. Ganho de retenção com legenda: relato de artigo (sem fonte oficial; números de ganho não verificados).
- **Para o BrotaSites:** legenda curta, 2 linhas no máximo, fora da área dos botões do app, e a tela do produto visível atrás.

### 5. Não existe duração ideal oficial; os estudos discordam

- **O que dizem:**
  - Desde jan. 2025 Reels podem ter até 3 minutos (antes, 90 s). Coberturas relatam Mosseri dizendo que a duração depende da história, sem número ideal.
  - Socialinsider (9,8 milhões de Reels, jan. a jun. 2026): 45 a 60 s teve o maior engajamento e a maior mediana de visualizações.
  - Buffer (2,7 milhões de Reels, jan. a ago. 2026): Reels de 90 a 179 s tiveram mais alcance em relação à média da conta.
  - Guias mais antigos (2024) ainda falam em 15 a 30 s.
- **Fontes:**
  - Social Media Today, jan. 2025 (3 minutos): https://www.socialmediatoday.com/news/instagram-officially-expands-reels-length-3-minutes/737766/
  - Socialinsider, "What is the ideal Instagram Reels length", 2026: https://socialinsider.io/blog/instagram-reels-length/
  - Buffer, "How long should Instagram Reels be", 2026: https://buffer.com/library/instagram-reels-length
- **Confiança:** limite de 3 min: posição oficial do Instagram. Duração com melhor desempenho: relato de artigo, com resultados contraditórios.
- **Para o BrotaSites:** o pedido de 20 a 35 s está abaixo das faixas que os estudos de 2026 premiam. Não há fonte que diga que é ruim. Vale publicar a versão curta e, depois, uma versão de 45 a 60 s como Trial Reel quando a conta for elegível, e comparar retenção.

### 6. Reel para alcance, carrossel para engajamento

- **O que dizem:** Buffer encontrou Reels com cerca de 36% mais alcance que carrosséis, e carrosséis com cerca de 12% mais engajamento. Socialinsider põe carrosséis em 0,55% de engajamento médio em 2025 contra 0,52% de Reels. Fanpage Karma (cerca de 700 mil posts, jan. a mai. 2025) achou Reels com mais alcance mediano em contas pequenas. Uppbeat relata Mosseri citando carrosséis e envios como o que funciona.
- **Fontes:**
  - Buffer, "Data shows Instagram Reels are best for reach, but not engagement" (data não verificada): https://buffer.com/resources/instagram-reach-engagement-analysis/
  - Socialinsider, "2026 Instagram organic benchmarks": https://www.socialinsider.io/instagram-benchmarks
  - Fanpage Karma, "Reel, carousel, or image post", 2025: https://www.fanpagekarma.com/insights/instagram-format-reach/
  - Uppbeat (data da entrevista não informada): https://uppbeat.io/blog/creator-news/whats-working-on-instagram-right-now-carousels-and-sends-says-adam-mosseri
- **Confiança:** relato de artigo.
- **Para o BrotaSites:** o vídeo principal traz gente nova. Um carrossel de apoio (os 5 passos, as 3 direções) segura quem chegou e é fácil de salvar.

### 7. Ferramentas para conta nova chegar a quem não segue: Trial Reels e Collab

- **O que dizem:**
  - Trial Reels (lançados em 2024-12-10): o Reel vai primeiro só para quem não segue a conta. Depois de 24 h aparecem as métricas e dá para publicar no perfil ou arquivar. Há opção de publicar sozinho se for bem em 72 h. A elegibilidade diverge entre fontes: 1.000 seguidores e conta pública em uma, 200 seguidores em conta profissional em outra.
  - Post em colaboração (Collab): o mesmo post aparece no perfil e no público de cada conta. O anúncio da Meta de 2023 falava em até 3 coautores. Guias de 2026 falam em até 5 convidados. O número "2,5x mais alcance" que circula não tem fonte verificável.
  - Contas pequenas: em 2024-04-30 o Instagram disse que mudaria o ranking para dar mais distribuição a criadores menores e originais.
- **Fontes:**
  - Instagram Creators, Trial Reels (link oficial encontrado, não aberto): https://creators.instagram.com/blog/instagram-trial-reels
  - Meta Newsroom, 2024-12: https://about.fb.com/news/2024/12/trial-reels-try-content-non-followers/
  - Social Media Today, ampliação do acesso a Trial Reels (data não verificada): https://socialmediatoday.com/news/instagram-expands-access-trial-reels/752895/
  - Meta Newsroom, Collab, 2023-08: https://about.fb.com/news/2023/08/music-and-collabs-on-instagram/
  - Sked Social, guia de Collab, 2026: https://skedsocial.com/blog/instagram-collaboration-feature
  - TechCrunch, 2024-04-30: https://techcrunch.com/2024/04/30/instagram-is-updating-its-ranking-systems-to-surface-more-content-from-smaller-original-creators
- **Confiança:** existência das ferramentas: posição oficial do Instagram. Limites de elegibilidade e de coautores: a verificar no app (fontes divergem).
- **Para o BrotaSites:** a conta começa sem seguidores, então Trial Reels provavelmente não estará disponível no lançamento (a verificar no app). Collab é viável já no primeiro dia com um cliente real que tenha autorizado, e nunca com um caso inventado.

### 8. Capa pensada para a grade 3:4

- **O que dizem:** desde jan. 2025 a grade do perfil mostra miniaturas 3:4 (antes, quadradas). A capa do Reel é cortada no centro.
- **Fontes:**
  - Business Today, 2025-01-21: https://www.businesstoday.in/technology/news/story/instagram-head-announces-big-changes-3-minute-reels-and-new-look-for-profile-grid-461527-2025-01-21
  - Kapwing, guia da grade, 2026: https://www.kapwing.com/resources/instagrams-new-grid-layout-size-and-dimensions-2025/
- **Confiança:** a mudança da grade: posição oficial do Instagram (anúncio de Mosseri, relatado). Medidas exatas: relato de artigo.
- **Para o BrotaSites:** gravar em 1080 x 1920 e manter o texto da capa e o celular no centro.

## Como contas de serviço para negócios apresentam o produto

Nenhum perfil foi visto. Tudo abaixo é relato de artigo.

| O que aparece | Fonte | Confiança |
|---|---|---|
| Bastidores e processo: mostrar como o trabalho é feito, do começo ao fim, evitando cenário bagunçado | Sebrae, e-book "Marketing de Conteúdo" (data não verificada): https://sebrae.com.br/Sebrae/Portal%20Sebrae/Arquivos/07_148%20E-BOOK%20Marketing%20de%20Conte%C3%BAdo.pdf | relato de artigo |
| Contabilidade e serviços: vídeo curto educativo como principal formato | Jornal Contábil (data não verificada): https://www.jornalcontabil.com.br/noticia/como-usar-as-redes-sociais-a-favor-dos-seus-servicos-contabeis/ | relato de artigo |
| Software: gravação de tela de um único fluxo, do problema ao resultado, com legenda, 15 a 45 s, valor antes de recurso | Reap, 2025: https://www.reap.video/blog/saas-founders-shorts-traffic e Supademo: https://supademo.com/blog/demo-video | relato de artigo (blogs de quem vende ferramenta de vídeo) |
| Fundador na câmera deixa o software mais próximo | Webbiquity, 2025: https://webbiquity.com/video-marketing/saas-video-marketing-trends-what-actually-works-in-2025/ | relato de artigo |
| Construtor de site mostrando o cliente, e não a ferramenta (academia, confeitaria, loja de decoração usando Reels) | Wix Blog, fitness reels (data não verificada): https://www.wix.com/blog/fitness/fitness-reels-instagram | relato de artigo |
| Anúncio de construtor com IA: abre no produto e fecha com o botão de publicar | Motion, biblioteca de anúncios da Squarespace: https://motionapp.com/library/squarespace | relato de artigo |
| Negócios locais que viralizaram: produto servido no lugar real, cenário simples, sem produção | Jornal do Comércio sobre a Padaria du Chico, 2026-06: https://www.jornaldocomercio.com/ge2/noticias/2026/06/1251560-conhecida-pela-pizza-de-banana-com-gemada-padaria-de-viamao-chega-a-porto-alegre.html | relato de artigo |

Contexto Brasil: na pesquisa da Meta com 794 empresas brasileiras (nov. a dez. 2024, publicada em ago. 2025), 91% citam a conta comercial do Instagram e 91% o WhatsApp Business como ferramentas que usam. https://about.fb.com/br/news/2025/08/26598-pesquisa-revela-o-impacto-da-meta-nas-mpmes-da-america-latina/ (posição da Meta, pesquisa encomendada por ela).

## Áudio

- **Não verificado:** qual áudio está em alta agora no Brasil. Sem acesso ao Instagram, não há como ver a aba de áudios em alta. Este arquivo não indica "áudio do momento".
- **Conta comercial e música:** a biblioteca de músicas licenciadas do Instagram é para uso pessoal, e algumas contas comerciais e tipos de post não têm acesso a ela. A alternativa citada é a Coleção de Sons da Meta (Meta Sound Collection), com faixas livres para uso comercial. A quantidade de faixas varia entre fontes (cerca de 9 mil a 14 mil). Dar crédito ao artista na legenda não cria licença.
  - Fontes: Lilach Bullock, sobre a biblioteca para contas comerciais (data não verificada): https://www.lilachbullock.com/instagram-music-library-business-accounts/ ; Fox Music, guia de direitos para Reels, 2026: https://www.foximusic.com/blog/pt/guia-legal-de-direitos-autorais-de-musica-para-reels-do-instagram/ ; Central de Ajuda sobre música (página encontrada, não aberta): https://help.instagram.com/402084904469945
  - Confiança: relato de artigo (a maioria são blogs de empresas de música). A regra exata para a conta do BrotaSites deve ser conferida no app, na hora de publicar.
- **Áudio original:** voz própria ou som ambiente gravado na hora é sempre original e evita a questão de licença. Isso decorre do padrão 3 (originalidade). Não achei fonte oficial que diga que áudio original recebe mais alcance.
- **Recomendação prática:** voz do fundador ou som ambiente do produto (toques na tela), com trilha baixa da Coleção de Sons da Meta se precisar. Nunca trocar de tipo de conta só para usar música em alta: o uso continua sendo comercial.

## Horário de postagem

| Fonte | O que diz | Escopo | Data |
|---|---|---|---|
| Opinion Box, "Pesquisa Instagram no Brasil 2026", citada pela mLabs | 20% dos brasileiros acessam mais das 18h às 20h e 27% das 20h à 0h | Brasil, hábito de uso (não engajamento) | 2026: https://www.mlabs.com.br/blog/melhores-horarios-para-postar-no-instagram/ |
| Comscore, citada pela Meio & Mensagem | faixa nobre do Instagram das 18h às 22h, todos os dias | Brasil | data não verificada (página bloqueada): https://www.meioemensagem.com.br/midia/os-melhores-horarios-para-postar-nas-midias-sociais |
| Buffer (9,6 milhões de posts) | melhores: quinta 9h, quarta 12h, quarta 18h; sexta e sábado os piores dias | global | 2026: https://buffer.com/pt/resources/melhor-horario-para-postar-no-instagram |
| Metricool | 19h às 21h com mais atividade | global | 2026: https://metricool.com/pt/melhor-horario-para-postar-instagram/ |

- **Leitura:** as fontes brasileiras convergem na noite, entre 18h e 22h. As globais divergem e não se aplicam direto ao fuso e ao público brasileiro. Relato de artigo em todos os casos.
- **Hipótese para o lançamento:** publicar o vídeo principal entre 18h e 20h de uma terça, quarta ou quinta.
- **Ressalva:** quando a conta tiver algumas semanas de posts, o Insights da própria conta (horários em que os seguidores estão ativos) substitui esta tabela. Até lá, tudo acima é ponto de partida.

## Referências para o dono assistir

Nenhuma foi assistida (Instagram e Facebook bloqueados nesta sessão). Os campos de observação estão vazios de propósito. Links de Biblioteca de Anúncios mostram anúncios, não Reels orgânicos. Mesmo assim servem para ver gancho e estrutura que a marca paga para manter no ar.

Para cada uma, observar: gancho nos 3 s (o que aparece e o que se ouve), estrutura, duração, CTA, o que copiar de técnica. Nunca copiar roteiro, imagem, áudio nem marca.

### Construtores de site (10)

| # | Referência | Link | Gancho 3 s | Estrutura | Duração | CTA | Técnica a copiar |
|---|---|---|---|---|---|---|---|
| 1 | Wix, anúncios em vídeo no Brasil | https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&q=Wix&media_type=video | não assistido | não assistido | não assistido | não assistido | não assistido |
| 2 | Hostinger (criador de sites com IA), anúncios no Brasil | https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&q=Hostinger&media_type=video | não assistido | não assistido | não assistido | não assistido | não assistido |
| 3 | Squarespace, análise de anúncio do Blueprint AI | https://motionapp.com/library/squarespace | não assistido (o artigo relata abertura com nome e logo) | não assistido | não assistido | relato: "Publish your site" e "Learn more" | não assistido |
| 4 | Durable (site com IA para negócios) | https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&q=Durable%20website&media_type=video | não assistido | não assistido | não assistido | não assistido | não assistido |
| 5 | Lovable | https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&q=Lovable&media_type=video | não assistido | não assistido | não assistido | não assistido | não assistido |
| 6 | Framer | https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&q=Framer&media_type=video | não assistido | não assistido | não assistido | não assistido | não assistido |
| 7 | Webflow | https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=ALL&q=Webflow&media_type=video | não assistido | não assistido | não assistido | não assistido | não assistido |
| 8 | Locaweb (criador de sites, Brasil) | https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&q=Locaweb&media_type=video | não assistido | não assistido | não assistido | não assistido | não assistido |
| 9 | Nuvemshop (loja virtual, mesmo público de dono de negócio) | https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=BR&q=Nuvemshop&media_type=video | não assistido | não assistido | não assistido | não assistido | não assistido |
| 10 | Wix Blog: clientes que usam Reels (Sweat FXBG e outros), para ver o cliente como protagonista | https://www.wix.com/blog/fitness/fitness-reels-instagram | não assistido | não assistido | não assistido | não assistido | não assistido |

### Negócios locais brasileiros que viralizaram (5)

Os links são das reportagens, porque a busca não devolveu o link do vídeo. Achar o vídeo no perfil do negócio.

| # | Negócio | Relato (fonte e data) | Gancho 3 s | Estrutura | Duração | CTA | Técnica a copiar |
|---|---|---|---|---|---|---|---|
| 1 | Padaria du Chico (Viamão, RS) | vídeo servindo pizza de banana nas mesas, 1,5 milhão de visualizações, "cenário despretensioso". Jornal do Comércio, 2026-06: https://www.jornaldocomercio.com/ge2/noticias/2026/06/1251560-conhecida-pela-pizza-de-banana-com-gemada-padaria-de-viamao-chega-a-porto-alegre.html | não assistido | não assistido | não assistido | não assistido | não assistido |
| 2 | The Paztel (São Bernardo do Campo, SP) | rodízio de pastel montado pelo cliente, 2,7 milhões de visualizações. Correio Braziliense, 2025-11: https://www.correiobraziliense.com.br/webstories/flipar/2025/11/7285137-quem-vai-rodizio-de-pastel-com-caldo-de-cana-a-vontade-viraliza-nas-redes.html | não assistido | não assistido | não assistido | não assistido | não assistido |
| 3 | Flakes (Porto Velho, RO) | ovo de colher filmado pela equipe, republicado por Britney Spears, de 5 a 7 milhões de visualizações conforme a fonte. Caso de 2022. Bloomberg Línea, 2022-03-31: https://www.bloomberglinea.com.br/2022/03/31/ovos-de-rondonia-post-no-perfil-da-britney-spears-poderia-custar-ate-us-130-mil/ | não assistido | não assistido | não assistido | não assistido | não assistido |
| 4 | Confeitaria de Rondônia (leite condensado) | dona relatou vídeo com mais de 1,9 milhão de visualizações, e a marca do produto respondeu. Correio 24 Horas (data não verificada): https://www.correio24horas.com.br/em-alta/empresaria-compra-40-caixas-de-leite-condensado-estragado-e-ganha-presente-inesperado-da-marca-1125 | não assistido | não assistido | não assistido | não assistido | não assistido |
| 5 | Loja de material de construção (ES), vídeo dos funcionários | "Sextou": equipe viraliza com vídeo. A Gazeta (data não verificada): https://www.agazeta.com.br/hz/tv-e-famosos/sextou-funcionarios-de-loja-de-material-de-construcao-no-es-viralizam-com-video-0222 | não assistido | não assistido | não assistido | não assistido | não assistido |

O que nunca copiar de nenhuma delas: o roteiro, as imagens, o áudio, a marca e qualquer número de resultado. As visualizações acima são relatos de reportagem e não podem aparecer em peça do BrotaSites.

## 3 formatos candidatos para o vídeo principal (20 a 35 s)

### A. "Do zero ao site no ar", só a tela do celular

- **Como é:** gravação de tela real do produto, acelerada. Abre no resultado (o site pronto no celular, com o botão do WhatsApp) e volta para mostrar os 5 passos, as 3 direções lado a lado e o toque em publicar. Legenda curta queimada, voz do fundador ou som dos toques.
- **Exemplo de texto na tela:** "5 passos e seu site pronto." / "Você responde. A gente monta 3 visuais." / "Criar é grátis."
- **Por que serve:**
  - Mostra o produto real desde o primeiro quadro (padrão 1).
  - É original por construção, sem nada de terceiros (padrão 3).
  - É o formato de demo de um fluxo só que os artigos de software recomendam.
  - Prova "sem código" sem precisar dizer.
  - Risco: tela de produto pode parecer anúncio. O ritmo precisa ser rápido.

### B. "Mesmas respostas, 3 visuais"

- **Como é:** um negócio de exemplo, rotulado como exemplo na tela (a Padaria do Zé dos dados de amostra), respondendo os 5 passos em poucos segundos. Depois, as 3 direções aparecem uma após a outra em tela cheia: "Do seu jeito", "Um passo além", "Outro caminho". Fecha com a escolha de uma.
- **Exemplo de texto na tela:** "Mesmas respostas." / "Três visuais diferentes." / "Qual você escolheria para o seu negócio?"
- **Por que serve:**
  - O contraste entre as 3 direções prende o olho e dá um motivo para comentar ou mandar para alguém (padrão 2, envios).
  - Mostra o diferencial que o concorrente de arrastar e soltar não tem: escolher em vez de montar.
  - A pergunta final é uma pergunta de verdade, para quem assiste responder.
  - Cuidado: deixar claro que é exemplo. Nada de cliente, número ou depoimento inventado.

### C. "O link na bio que responde o WhatsApp por você"

- **Como é:** abre num perfil de exemplo, rotulado como exemplo, com a bio sem link e uma conversa de WhatsApp perguntando "Que horas vocês abrem?". Corta para o mesmo perfil com o link na bio, que abre o site com horário, "Aberto agora", "Como chegar" e o botão do WhatsApp. Termina na tela do BrotaSites.
- **Exemplo de texto na tela:** "Seu cliente pergunta o horário todo dia." / "Mande o link." / "Seu site pronto em 5 passos."
- **Por que serve:**
  - Parte da dor que o público reconhece em 3 segundos (perguntas repetidas no WhatsApp), antes de mostrar o produto.
  - Usa a estrutura problema e solução, a mais citada para vídeo curto de serviço.
  - Fala com quem hoje só tem Instagram e WhatsApp, o caso de uso principal.
  - Cuidado: a conversa é encenada e precisa parecer encenada, sem nome nem foto de pessoa real.

Sugestão de teste: publicar um formato como Reel principal e os outros dois como Trial Reels assim que a conta for elegível. Comparar taxa de pulo e envios por alcance no Insights.
