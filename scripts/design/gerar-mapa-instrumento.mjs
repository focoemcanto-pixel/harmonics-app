// Gera app/(admin)/instrumento-mapa.css: liga cada classe de cor já usada nas telas do Admin
// aos materiais do tema Instrumento. As telas não mudam; só o que a classe significa dentro de
// .hx-admin. Rodar: node scripts/design/gerar-mapa-instrumento.mjs [--check]
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const SAIDA = join(RAIZ, 'app/(admin)/instrumento-mapa.css');
const FORA = new Set(['membro', 'landing', 'public', 'cliente', 'node_modules']);

function arquivos(dir) {
  return readdirSync(dir).sort().flatMap((nome) => {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) return FORA.has(nome) ? [] : arquivos(caminho);
    return /\.(jsx?|tsx?|mjs)$/.test(nome) ? [caminho] : [];
  });
}

const NEUTRAS = ['slate', 'gray', 'zinc', 'neutral', 'stone'];
// famílias de cor → material do tema
const FAMILIA = {
  violet: 'vio', purple: 'vio', fuchsia: 'vio', indigo: 'vio',
  emerald: 'ver', green: 'ver', teal: 'ver', lime: 'ver',
  amber: 'amb', yellow: 'amb', orange: 'amb',
  red: 'cor', rose: 'cor', pink: 'cor',
  sky: 'azu', blue: 'azu', cyan: 'azu',
};
const COR = /^(bg|text|border(?:-[trblxy])?|from|via|to|ring|divide|placeholder|fill|stroke)-(?:(white|black)|([a-z]+)-(\d{2,3})|\[(#[0-9a-fA-F]{3,8})\])(?:\/(\d{1,3}|\[[\d.]+\]))?$/;

function hsl(hex) {
  let h = hex.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const l = (max + min) / 2; const d = max - min;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  const m = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { m: m * 60, s, l, d };
}

// tom 50..950 + família ('neutra' ou material)
export function classificar(nome, tom, hex) {
  if (hex) {
    const { m, d, l } = hsl(hex);
    const tomHex = Math.round((1 - l) * 1000);
    // cinzas quentes/frios das telas antigas contam como neutros
    if (d < 0.17 && !(m > 250 && m < 300 && d > 0.05)) return { familia: 'neutra', tom: tomHex };
    const familia = m < 20 || m > 335 ? 'cor' : m < 65 ? 'amb' : m < 175 ? 'ver' : m < 232 ? (d < 0.2 ? 'neutra' : 'azu') : 'vio';
    return { familia, tom: tomHex };
  }
  if (NEUTRAS.includes(nome)) return { familia: 'neutra', tom };
  return FAMILIA[nome] ? { familia: FAMILIA[nome], tom } : null;
}

const alfa = (valor, op) => (op ? `color-mix(in srgb,${valor} ${String(op).startsWith('[') ? Number(op.slice(1, -1)) * 100 : op}%,transparent)` : valor);

function declarar(tipo, alvo, op) {
  const { familia, tom, puro } = alvo;
  const neutra = familia === 'neutra';
  if (tipo === 'bg') {
    if (puro === 'white') return op && Number(op) <= 30 ? `background-color:${alfa('#fff6e6', op)}` : 'SUP folha';
    if (puro === 'black') return null;
    if (neutra) {
      if (op && tom >= 700) return `background-color:${alfa('#04050e', Math.max(Number(op) || 60, 60))}`;
      if (tom >= 700) return 'SUP escuro';
      if (tom >= 400) return 'background-color:var(--t3)';
      if (tom >= 200) return 'background-color:var(--fio)';
      return tom >= 100 && !op ? 'SUP fundo2' : 'SUP fundo';
    }
    if (tom >= 800) return `SUP escuro`;
    if (tom >= 400) return op ? `background-color:${alfa(`var(--${familia}-s)`, op)}` : `SUP cheio-${familia}`;
    return tom >= 200 ? `background-color:var(--${familia}-b)` : `SUP leve-${familia}`;
  }
  if (tipo === 'text' || tipo === 'fill' || tipo === 'stroke' || tipo === 'placeholder') {
    if (tipo === 'fill' || tipo === 'stroke') return null;
    if (puro) return null;
    const v = neutra ? (tom >= 700 ? '--t1' : tom >= 450 ? '--t2' : '--t3') : tom >= 400 ? `--${familia}-t` : null;
    return v ? `color:var(${v})` : null;
  }
  if (tipo.startsWith('border') || tipo === 'divide') {
    const lado = { 'border-t': 'border-top-color', 'border-b': 'border-bottom-color', 'border-l': 'border-left-color', 'border-r': 'border-right-color' }[tipo] || 'border-color';
    if (puro === 'white') return op ? null : `${lado}:var(--folha)`;
    if (puro) return null;
    if (neutra) return `${lado}:var(${tom >= 700 ? '--t1' : '--fio'})`;
    return `${lado}:var(--${familia}-${tom >= 400 ? 's' : 'b'})`;
  }
  if (tipo === 'ring') return puro ? null : `--tw-ring-color:${neutra ? 'var(--fio)' : `var(--${familia}-b)`}`;
  if (tipo === 'from' || tipo === 'via' || tipo === 'to') {
    if (puro === 'white') return `--tw-gradient-${tipo}:var(--folha)`;
    if (puro) return null;
    const v = neutra ? (tom >= 700 ? '#1b1530' : 'var(--fundo)') : tom >= 400 ? `var(--${familia}-s)` : `var(--${familia}-l)`;
    return `--tw-gradient-${tipo}:${v}`;
  }
  return null;
}

const ESTADO = {
  hover: ':hover', focus: ':focus', active: ':active', disabled: ':disabled', 'focus-visible': ':focus-visible',
  'focus-within': ':focus-within', placeholder: '::placeholder', first: ':first-child', last: ':last-child', checked: ':checked',
};
const LARGURA = { sm: '40rem', md: '48rem', lg: '64rem', xl: '80rem', '2xl': '96rem' };
const escapar = (c) => c.replace(/[^a-zA-Z0-9_-]/g, '\\$&');

export function gerar(textos) {
  const classes = new Set();
  for (const texto of textos) for (const m of texto.matchAll(/(?<![\w-])((?:[a-z0-9-]+:)*)((?:bg|text|border(?:-[trblxy])?|from|via|to|ring|divide|placeholder)-(?:white|black|[a-z]+-\d{2,3}|\[#[0-9a-fA-F]{3,8}\])(?:\/(?:\d{1,3}|\[[\d.]+\]))?)(?![\w-])/g)) classes.add(m[1] + m[2]);
  const base = new Map(); const estado = new Map(); const midia = new Map(); const semMapa = [];
  for (const classe of [...classes].sort()) {
    const partes = classe.split(':'); const util = partes.pop();
    const c = util.match(COR); if (!c) continue;
    const [, tipo, puro, nome, tom, hex, op] = c;
    const alvo = puro ? { puro, familia: 'pura', tom: 0 } : classificar(nome, Number(tom), hex);
    if (!alvo) { semMapa.push(classe); continue; }
    const decl = declarar(tipo, alvo, op);
    if (!decl) continue;
    let prefixo = '.hx-admin '; let sufixo = ''; let largura = null; let ok = true;
    for (const p of partes) {
      if (LARGURA[p]) largura = p;
      else if (ESTADO[p]) sufixo += ESTADO[p];
      else if (p.startsWith('group-') && ESTADO[p.slice(6)]) prefixo += `.group${ESTADO[p.slice(6)]} `;
      else ok = false;
    }
    if (!ok) { semMapa.push(classe); continue; }
    if (tipo === 'divide') sufixo += '>:not(:last-child)';
    if (tipo === 'placeholder') sufixo += '::placeholder';
    const seletor = `${prefixo}.${escapar(classe)}${sufixo}`;
    const alvoMapa = largura ? midia.get(largura) || midia.set(largura, new Map()).get(largura) : partes.length ? estado : base;
    (alvoMapa.get(decl) || alvoMapa.set(decl, []).get(decl)).push(seletor);
  }
  const corpo = (d) => (d.startsWith('SUP ') ? SUPERFICIE[d.slice(4)] : d);
  const bloco = (mapa) => [...mapa].sort(([a], [b]) => (a.startsWith('SUP') ? 0 : 1) - (b.startsWith('SUP') ? 0 : 1) || a.localeCompare(b)).map(([d, s]) => `${s.join(',\n')}{${corpo(d)}}`).join('\n');
  const css = `/* Gerado por scripts/design/gerar-mapa-instrumento.mjs. Não editar à mão. */\n${bloco(base)}\n${bloco(estado)}\n${Object.keys(LARGURA).filter((k) => midia.has(k)).map((k) => `@media(min-width:${LARGURA[k]}){\n${bloco(midia.get(k))}\n}`).join('\n')}\n`;
  return { css, semMapa, total: classes.size };
}

// Superfícies: além do fundo, redefinem a tinta de tudo o que está dentro delas.
const tinta = (n) => `--t1:var(--${n}1);--t2:var(--${n}2);--t3:var(--${n}3);--hx-text:var(--${n}1);--hx-text-2:var(--${n}2);--hx-text-3:var(--${n}3)`;
const papel = `color:var(--f1);${tinta('f')};--fio:var(--f-fio);--hx-border:var(--f-fio);--vio-t:var(--f-vio);--ver-t:var(--f-ver);--amb-t:var(--f-amb);--cor-t:var(--f-cor);--azu-t:var(--f-azu)`;
const SUPERFICIE = {
  folha: `background-color:var(--folha);${papel}`,
  fundo: `background-color:var(--fundo);${papel}`,
  fundo2: `background-color:var(--fundo2);${papel}`,
  escuro: 'background-color:#241946;--t1:#f6efe1;--t2:#d3c9ea;--t3:#b9addb;--fio:rgba(190,170,255,.3);--hx-text:#f6efe1;--hx-text-2:#d3c9ea',
};
for (const f of ['vio', 'ver', 'amb', 'cor', 'azu']) {
  SUPERFICIE[`leve-${f}`] = `background-color:var(--${f}-l);${papel}`;
  SUPERFICIE[`cheio-${f}`] = `background-color:var(--${f}-s)`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const textos = ['app/(admin)', 'components'].flatMap((d) => arquivos(join(RAIZ, d))).map((f) => readFileSync(f, 'utf8'));
  const { css, semMapa, total } = gerar(textos);
  if (process.argv.includes('--check')) {
    const atual = readFileSync(SAIDA, 'utf8');
    if (atual !== css) { console.error('instrumento-mapa.css desatualizado: rode node scripts/design/gerar-mapa-instrumento.mjs'); process.exit(1); }
  } else writeFileSync(SAIDA, css);
  console.log(`${total} classes de cor, ${css.length} bytes${semMapa.length ? `, sem mapa: ${semMapa.join(' ')}` : ''}`);
}
