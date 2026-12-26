// O artefato Cortejo Amethyst foi desenhado sobre os padrões do navegador; o app carrega o preflight do Tailwind
// (@layer base: margens zeradas, listas sem marcador, bordas 'solid', botões sem fonte própria…). Estas regras devolvem,
// dentro do portal (#app e #aviso), o valor padrão do navegador a CADA propriedade que o preflight altera, e só a elas.
// Sem especificidade (:where) e fora de camada: qualquer regra do artefato continua vencendo.
//
// Antes era uma regra única `all: revert` em todo elemento. Ela custava caro a cada recálculo de estilo (a cena muda uma
// variável CSS por quadro): 413 ms de estilo contra 226 ms do artefato no mesmo roteiro (Chromium, CPU/4, 26/12/2026).
// tests/member-amethyst-reset.test.mjs confere esta lista contra o preflight.css do Tailwind instalado.
// Nenhuma delas é de desenho de SVG (fill/stroke): os ícones ficam como estão.

export const PREFLIGHT_UNIVERSAL = ['box-sizing', 'margin', 'padding', 'border'];

// [elementos, propriedades que o preflight define para eles]
export const PREFLIGHT_ELEMENTOS = [
  ['hr', ['height', 'color', 'border-top-width']],
  ['abbr', ['-webkit-text-decoration', 'text-decoration']],
  ['h1, h2, h3, h4, h5, h6', ['font-size', 'font-weight']],
  ['a', ['color', '-webkit-text-decoration', 'text-decoration']],
  ['b, strong', ['font-weight']],
  ['code, kbd, samp, pre', ['font-family', 'font-feature-settings', 'font-variation-settings', 'font-size']],
  ['small', ['font-size']],
  ['sub, sup', ['font-size', 'line-height', 'position', 'vertical-align', 'bottom', 'top']],
  ['table', ['text-indent', 'border-color', 'border-collapse']],
  ['progress', ['vertical-align']],
  ['summary', ['display']],
  ['ol, ul, menu', ['list-style']],
  ['img, video, canvas, audio, iframe, embed, object', ['display', 'vertical-align']],
  ['img, video', ['max-width', 'height']],
  ['button, input, select, optgroup, textarea', ['font', 'font-feature-settings', 'font-variation-settings', 'letter-spacing', 'color', 'border-radius', 'background-color', 'opacity']],
  ['button, input', ['appearance']],
  ['optgroup', ['font-weight']],
  ['option', ['padding-inline-start']],
  ['textarea', ['resize']],
];

const P = ':where(#app, #aviso)';
const volta = (props) => props.map((p) => p + ':revert').join(';');

// `*` simples de propósito: excluir o SVG com :not(svg, svg *) fazia o navegador subir pelos ancestrais de cada elemento
// (estilo 477/379 ms × 311/271 ms, Chromium CPU/4, 26/12). Estas quatro propriedades não mexem no desenho do SVG:
// largura, preenchimento e traço ficam como estão, e box-sizing já vem de base7.css.
export function amethystResetCss() {
  const universal = `${P}, ${P} *, ${P} ::before, ${P} ::after{${volta(PREFLIGHT_UNIVERSAL)}}`;
  const elementos = PREFLIGHT_ELEMENTOS.map(([els, props]) => `${P} :where(${els}){${volta(props)}}`);
  return [universal, ...elementos].join('\n');
}
