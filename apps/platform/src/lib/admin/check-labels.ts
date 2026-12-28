// E57 PR 6: the review's checks (packages/reviewer, `check` of each finding) by the name the
// team reads on "IA e gosto". The code stays beside the name, so a check added later without a
// name here still shows (as its code alone).

const LABELS: Record<string, string> = {
  "brand-color": "Cor da marca alterada",
  "brand-rule": "Cores fora da regra da direção",
  "logo-header": "Logo com contraste ruim",
  contrast: "Contraste abaixo de AA",
  schema: "Configuração inválida",
  build: "Falha no build",
  "blocked-topic": "Tema bloqueado",
  promise: "Promessa proibida",
  "food-claim": "Alegação proibida (alimentos)",
  "invented-fact": "Dado inventado",
  "psychology-testimonials": "Depoimentos (psicologia)",
  "registration-footer": "Registro profissional",
  "minor-photo": "Foto de menor",
  overflow: "Conteúdo vazando da tela",
  "touch-target": "Alvo de toque pequeno",
  "hero-first-screen": "Abertura fora da primeira tela",
  "hero-extra-text": "Topo com mais que nome, linha e botão",
  "hero-scrim-contrast": "Texto do topo sem contraste sobre a foto",
  "footer-font": "Rodapé com fonte diferente do site",
  "hero-text": "Texto da abertura",
  "hero-text-area": "Área do texto da abertura",
  "broken-link": "Link quebrado",
  "broken-anchor": "Âncora quebrada",
  "broken-resource": "Arquivo quebrado",
  "broken-request": "Pedido com erro",
  "external-request": "Pedido externo",
  "unsafe-link": "Link inseguro",
  "inline-script": "Script no HTML",
  "inline-style": "Estilo no HTML",
  "event-handler": "Evento no HTML",
  "forbidden-tag": "Tag proibida",
  "image-alt": "Imagem sem descrição",
  "heavy-image": "Imagem pesada",
  "page-weight": "Página pesada",
  "script-weight": "Script pesado",
  "reduced-motion": "Movimento reduzido",
  "broken-word": "Palavra quebrada",
  "cut-off-text": "Texto cortado",
  "empty-section": "Seção vazia",
  outro: "Sem verificação registrada",
};

export function checkLabel(code: string): string | undefined {
  return Object.hasOwn(LABELS, code) ? LABELS[code] : undefined;
}

/** What a stored report says of the build, in the team's words. */
export const reportLabels: Record<string, string> = {
  passed: "Sem problemas",
  changesNeeded: "Ajustes sugeridos",
  needsAttention: "Precisa de uma pessoa",
  // E64: the drawing engine's own stages (time and cost), not a verdict.
  samples: "3 amostras desenhadas",
  "inner-pages": "Páginas internas desenhadas",
};
