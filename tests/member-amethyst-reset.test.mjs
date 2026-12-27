import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PREFLIGHT_UNIVERSAL, PREFLIGHT_ELEMENTOS, amethystResetCss } from '../lib/membro/amethyst-reset.mjs';

const regras = (css) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .map((m) => [m[1].replace(/\s+/g, ' ').trim(), m[2].split(';').map((d) => d.split(':')[0].trim()).filter((p) => p && !p.startsWith('--'))]);
const cobertas = (el) => new Set(PREFLIGHT_ELEMENTOS.filter(([els]) => els.split(', ').includes(el)).flatMap(([, props]) => props));

test('o reset do portal cobre cada propriedade que o preflight do Tailwind instalado altera em elementos', () => {
  const preflight = fs.readFileSync(new URL('../node_modules/tailwindcss/preflight.css', import.meta.url), 'utf8');
  const faltas = []; let conferidas = 0;
  for (const [seletor, props] of regras(preflight)) {
    for (const s of seletor.split(/,(?![^()]*\))/).map((x) => x.trim())) {
      if (s === '*') { for (const p of props) { conferidas++; if (!PREFLIGHT_UNIVERSAL.includes(p)) faltas.push(`* { ${p} }`); } continue; }
      // pseudo-elementos, html/:host e [hidden] valem igual com ou sem o reset (o portal nunca os desfez); svg fica de fora de propósito
      if (/^(::|:-moz|:host|html$|\[hidden\])/.test(s) || s === 'svg') continue;
      let nu = s; while (/\([^()]*\)/.test(nu)) nu = nu.replace(/\([^()]*\)/g, ''); // tira :where(...) e :is(...)
      const el = (nu.trim().split(' ').pop().match(/^[a-z][a-z0-9]*/) || [])[0];
      assert.ok(el, `seletor do preflight não reconhecido: ${s}`);
      const tem = cobertas(el);
      for (const p of props) { conferidas++; if (!tem.has(p)) faltas.push(`${el} { ${p} }`); }
    }
  }
  assert.ok(conferidas > 40, 'preflight lido');
  assert.deepEqual(faltas, [], 'propriedades do preflight sem revert no portal');
});

test('o reset não tem especificidade, não usa all, não toca no desenho do SVG e evita seletor caro', () => {
  const css = amethystResetCss();
  assert.ok(!/\ball\s*:/.test(css));
  assert.doesNotMatch(css, /:not\(/); assert.deepEqual(PREFLIGHT_UNIVERSAL, ['box-sizing', 'margin', 'padding', 'border']); assert.doesNotMatch(css, /fill|stroke/);
  for (const [seletor] of regras(css)) for (const s of seletor.split(/,(?![^()]*\))/)) assert.match(s.trim(), /^:where\(#app, #aviso\)( \*| :where\(.+\)| ::before| ::after)?$/);
});

test('nenhuma classe do artefato tem nome de utilitário do Tailwind (a camada utilities voltaria a valer dentro do portal)', () => {
  const dir = new URL('../public/membro/cortejo/', import.meta.url); const classes = new Set();
  for (const f of ['base7.css', 'amethyst.css', 'amethyst-reforma.css']) for (const m of fs.readFileSync(new URL(f, dir), 'utf8').replace(/\/\*[\s\S]*?\*\/|\{[^{}]*\}/g, ' ').matchAll(/\.([A-Za-z_][\w-]*)/g)) classes.add(m[1]);
  for (const f of ['casca.js', 'amethyst.js', 'amethyst-abas.js', 'comum3.js', 'amethyst-reforma.js']) for (const m of fs.readFileSync(new URL(f, dir), 'utf8').matchAll(/class\s*=\s*\\?["']([^"'`]*)/g)) for (const c of m[1].replace(/\$\{[^}]*\}/g, ' ').match(/[A-Za-z_][\w-]*/g) || []) classes.add(c);
  assert.ok(classes.size > 150, 'classes do artefato lidas');
  const utilitarios = ['flex', 'grid', 'block', 'inline', 'hidden', 'contents', 'table', 'relative', 'absolute', 'fixed', 'sticky', 'static', 'visible', 'invisible', 'collapse', 'isolate', 'truncate', 'container', 'underline', 'italic', 'uppercase', 'lowercase', 'capitalize', 'antialiased', 'border', 'rounded', 'shadow', 'ring', 'outline', 'filter', 'blur', 'transition', 'transform', 'resize', 'grow', 'shrink', 'sr-only', 'prose', 'peer', 'group', 'grayscale', 'invert', 'overline', 'ordinal', 'italic', 'list-item', 'flow-root', 'inline-block', 'inline-flex', 'inline-grid'];
  assert.deepEqual(utilitarios.filter((u) => classes.has(u)), []);
});

test('o CSS do primeiro porte só vale dentro de .am-root e da abertura (nunca no portal literal, que usa as mesmas classes am-*)', () => {
  const css = fs.readFileSync(new URL('../components/membro/cortejo/cortejo.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const fora = []; let n = 0;
  const anda = (txt) => { let i = 0; while (i < txt.length) { const j = txt.indexOf('{', i); if (j < 0) break; const cab = txt.slice(i, j).trim(); let d = 0, k = j; for (; k < txt.length; k++) { if (txt[k] === '{') d++; else if (txt[k] === '}' && --d === 0) break; }
    if (/^@(keyframes|font-face|property)/.test(cab)) { /* sem seletor */ } else if (cab.startsWith('@')) anda(txt.slice(j + 1, k));
    else for (const s of cab.split(/,(?![^()]*\))/).map((x) => x.trim())) { n++; if (!/^(:where\(\.am-root,\.am-ab\) |\.am-root|#app\.am-root|\.am-ab(?![\w-]))/.test(s)) fora.push(s); }
    i = k + 1; } };
  anda(css);
  assert.ok(n > 400, 'regras lidas');
  assert.deepEqual(fora, []);
  const painel = fs.readFileSync(new URL('../app/membro/MemberDashboard.js', import.meta.url), 'utf8');
  // o portal literal (e o recorte da foto, que é dele) vêm antes e fora do .am-root
  assert.match(painel, /\{amethystLiteral \? <AmethystPortal dados=\{amDados\} acoes=\{amAcoes\} extra=\{amExtra\} player=\{amPlayer\} \/> : null\}\n    \{amethystLiteral && amFoto\.arquivo \? <AvatarCropEditor [^\n]*\n    <div className=\{amethystLiteral \? 'am-root text-white'/, 'portal literal fora de .am-root');
});

test('a sincronização de dados usa a entrada que mantém a cena montada', () => {
  const portal = fs.readFileSync(new URL('../components/membro/amethyst/AmethystPortal.js', import.meta.url), 'utf8');
  assert.ok(portal.includes('window.LAB.L.sincroniza()'));
  const casca = fs.readFileSync(new URL('../public/membro/cortejo/casca.js', import.meta.url), 'utf8');
  assert.ok(casca.includes('function sincroniza()') && casca.includes("fonte[t] === html || (D0().mantem && D0().mantem(L, t, s, fonte[t], html))"));
  const motor = fs.readFileSync(new URL('../public/membro/cortejo/amethyst.js', import.meta.url), 'utf8');
  assert.ok(motor.includes('mantem(L, t, s, ant, html)'));
  // o motor de quadros continua o do artefato com os ajustes de memória já validados (teto de 48 MB)
  assert.ok(motor.includes('const JAN = 6;') && motor.includes('resizeWidth: 616, resizeHeight: 924'));
});

test('a versão dos scripts do portal acompanha o conteúdo (cache de 7 dias no aparelho)', async () => {
  const { createHash } = await import('node:crypto'); const { AMETHYST_VERSAO } = await import('../lib/membro/amethyst-versao.mjs'); const sha = (b) => createHash('sha256').update(b).digest('hex');
  const dir = new URL('../public/membro/cortejo/', import.meta.url); const m = JSON.parse(fs.readFileSync(new URL('amethyst-manifest.json', dir), 'utf8'));
  const reais = m.arquivos.map((a) => { const h = sha(fs.readFileSync(new URL(a.para, dir))); assert.equal(h, a.sha256_final, a.para + ' foi editado à mão: rode scripts/amethyst-sync.mjs'); return h; });
  assert.equal(AMETHYST_VERSAO, sha(Buffer.from(reais.join(''))).slice(0, 12));
});
