// The fixed base (E64). The reset can be overridden by the drawing; the guard cannot: the
// drawing's CSS lives in a layer and never keeps an !important, so what is outside wins.

export const RESET_CSS = `
*,::before,::after{margin:0;padding:0}
ul,ol{list-style:none}
h1,h2,h3,h4,strong,b,th{font:inherit}
a{color:inherit;text-decoration:none}
table{border-collapse:collapse}
summary{cursor:pointer}
body{background:var(--background);color:var(--text);font-family:var(--font-body);line-height:1.5}
h1,h2,h3,h4{font-family:var(--font-title);line-height:1.1;text-wrap:balance}
p{text-wrap:pretty}
img{display:block;height:auto}
svg{display:block}
`.trim();

export const GUARD_CSS = `
*,::before,::after{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{min-width:320px;overflow-x:clip}
img,svg{max-width:100%}
:focus-visible{outline:3px solid currentColor;outline-offset:3px}
@media (prefers-reduced-motion:reduce){*,::before,::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
`.trim();
