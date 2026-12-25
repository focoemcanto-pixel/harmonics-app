// Gera, a partir da abertura da Hoje:
//  - app/(admin)/dashboard/abertura-icone.css: o botão (public/abertura/botao.webp) embutido no CSS, para o 1º quadro
//    de qualquer documento já ter o ícone decodificado (sem esperar um arquivo separado);
//  - public/abertura/casca.html: a casca estática, igual para qualquer conta (sem dados), que o service worker serve na
//    abertura fria de /dashboard, para o 1º quadro do app não esperar a rede (middleware de login + servidor);
//  - a revisão da casca em public/sw.js.
// botao.webp vem de public/icon-512.png: cwebp -q 92 -m 6 (99% dos pixels do botão a até 7/255 do PNG).
// Uso: node scripts/abertura-casca.mjs          (gera)
//      node scripts/abertura-casca.mjs --check  (falha se algo estiver desatualizado; usado no teste)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { ALINHAR, ENTREGAR, MARCACAO } from '../components/hoje/abertura-scripts.mjs';

const raiz = new URL('..', import.meta.url);
const CSS = new URL('app/(admin)/dashboard/abertura.css', raiz);
const CSS_ICONE = new URL('app/(admin)/dashboard/abertura-icone.css', raiz);
const BOTAO = new URL('public/abertura/botao.webp', raiz);
const CASCA = new URL('public/abertura/casca.html', raiz);
const SW = new URL('public/sw.js', raiz);
const FUNDO = '#0a070a';

export function montarIcone(webp) {
  return '/* Gerado por scripts/abertura-casca.mjs a partir de public/abertura/botao.webp. Não editar à mão. */\n'
    + `.hxab-i{background-image:url(data:image/webp;base64,${Buffer.from(webp).toString('base64')})}\n`;
}

export function montarCasca(css) {
  const estilo = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\n\s*/g, '').trim();
  return '<!doctype html>\n'
    + `<html lang="pt-BR" style="background:${FUNDO}"><head><meta charset="utf-8">`
    + '<meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<meta name="robots" content="noindex"><meta name="color-scheme" content="dark"><title>Harmonics</title>'
    + `<style>html,body{margin:0;height:100%;background:${FUNDO}}${estilo}</style></head>`
    + `<body><div class="hxab" data-hxab="" aria-hidden="true"><script>${ALINHAR}</script>${MARCACAO}</div>`
    + `<script>${ENTREGAR}</script></body></html>\n`;
}

export function revisao(html) {
  return createHash('sha256').update(html).digest('hex').slice(0, 12);
}

const LINHA = /const CASCA = '\/abertura\/casca\.html\?v=[0-9a-f]+';/;

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const icone = montarIcone(readFileSync(BOTAO));
  const html = montarCasca(readFileSync(CSS, 'utf8') + '\n' + icone);
  const linha = `const CASCA = '/abertura/casca.html?v=${revisao(html)}';`;
  const sw = readFileSync(SW, 'utf8');
  if (!LINHA.test(sw)) throw new Error('public/sw.js sem a linha const CASCA');
  const ler = (u) => { try { return readFileSync(u, 'utf8'); } catch { return ''; } };
  if (process.argv.includes('--check')) {
    const ok = ler(CASCA) === html && ler(CSS_ICONE) === icone && sw.match(LINHA)[0] === linha;
    if (!ok) { console.error('casca desatualizada: rode node scripts/abertura-casca.mjs'); process.exit(1); }
    console.log('casca em dia', revisao(html));
  } else {
    writeFileSync(CSS_ICONE, icone);
    writeFileSync(CASCA, html);
    writeFileSync(SW, sw.replace(LINHA, linha));
    console.log('casca gerada', revisao(html), `${html.length} bytes; ícone embutido ${icone.length} bytes`);
  }
}
