# Projeto editável do Reel de lançamento (Hyperframes)

Renderizar de novo o vídeo principal e os 3 cortes (dentro desta pasta, com Node e FFmpeg):

```bash
npx --yes hyperframes@0.10.45 render -q delivery -o ../video-principal.mp4 && for c in a:gancho b:passo c:visuais; do npx --yes hyperframes@0.10.45 render -c compositions/corte-${c%%:*}.html -q delivery -o ../cortes/corte-${c%%:*}-${c##*:}.mp4; done
```

Capas: `NODE_PATH=$(npm root -g) node capa/render-capas.cjs` (Playwright) grava `../capa-9x16.png` e `../capa-4x5.png`.

## O que está onde

- `index.html`: o vídeo principal (roteiro 1 de `../04-roteiros.md`, 30 s, 1080x1920, 30 fps). Só monta as cenas.
- `compositions/s1-gancho.html` a `s7-cta.html`: as 7 cenas. `legendas.html`: legendas queimadas. `rotulos.html`: rótulos de honestidade.
- `compositions/corte-a.html`, `corte-b.html`, `corte-c.html`: os 3 cortes (ficam em `compositions/` porque o projeto só pode ter um `index.html` na raiz). As cenas próprias de cada corte começam com `a-`, `b-` e `c-`; os cortes reaproveitam `s1-gancho`, `s4-direcoes` e `s7-cta`.
- `assets/brand.css`: cores e fontes da marca (`docs/platform-design.md`), placa da legenda e rótulo.
- `assets/img/`: recortes de `capturas/home-full.png` e `home-top.png` (produção, 2026-12-15) e as páginas da Padaria do Zé (negócio fictício) geradas pelo gerador do repositório em modo simulado.
- `assets/fonts/`: Young Serif e Hanken Grotesk (OFL, licenças ao lado). `assets/vendor/gsap.min.js`: GSAP 3.15.0 (licença padrão sem custo da GSAP).
- `capturas/`: capturas originais e o script `full.cjs`.

Para trocar um texto, edite a frase na cena ou em `legendas.html` e atualize `../legenda.srt`, `../legenda.txt` e a prova em `../provas.md`. Sem trilha: o som é escolhido no app do Instagram.
