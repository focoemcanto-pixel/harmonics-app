import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import vm from 'node:vm';
import { ALINHAR, CONTINUAR, ENTREGAR, MARCACAO } from '../components/hoje/abertura-scripts.mjs';

const ORIGEM = 'https://app.exemplo.test';
const SW = readFileSync('public/sw.js', 'utf8');
const CASCA_URL = SW.match(/const CASCA = '([^']+)'/)[1];

// Service worker real, rodando num ambiente simulado (caches, clients, fetch).
function ambiente({ janelas = 0, rede = true, redirecionaHtml = true, semLogin = false, falhaHoje = false } = {}) {
  const guardado = new Map(); // url absoluta -> Response
  const puts = [];
  const buscas = [];
  const opcoes = [];
  const ouvintes = {};
  const chave = (r) => new URL(typeof r === 'string' ? r : r.url, ORIGEM).href;
  const cache = {
    async put(req, res) { puts.push(chave(req)); guardado.set(chave(req), res); },
    async addAll(urls) { for (const u of urls) guardado.set(chave(u), new Response('img', { headers: { 'Content-Type': 'image/png' } })); },
    async keys() { return [...guardado.keys()].map((url) => ({ url })); },
    async delete(req) { return guardado.delete(chave(req)); },
  };
  const self = {
    location: new URL(ORIGEM),
    addEventListener: (tipo, f) => { ouvintes[tipo] = f; },
    skipWaiting: async () => {},
    clients: { claim: async () => {}, matchAll: async () => Array.from({ length: janelas }, () => ({ type: 'window' })) },
  };
  const caches = {
    async open() { return cache; },
    async keys() { return ['harmonics-static-v1']; },
    async delete() { return true; },
    async match(req) { const r = guardado.get(chave(req)); return r ? r.clone() : undefined; },
  };
  async function fetchFalso(req, init = {}) {
    const url = chave(req);
    buscas.push(url);
    opcoes.push({ url, credentials: init.credentials, redirect: init.redirect });
    if (!rede) throw new TypeError('sem rede');
    if (url.includes('hxab=id-') && falhaHoje) throw new TypeError('queda');
    if (url.includes('hxab=id-') && semLogin) { const r = new Response(null, { status: 200 }); Object.defineProperty(r, 'type', { value: 'opaqueredirect' }); return r; }
    const corpo = new URL(url).pathname.startsWith('/abertura/casca') ? readFileSync('public/abertura/casca.html', 'utf8') : `rede:${url}`;
    const r = new Response(corpo, { headers: { 'Content-Type': 'text/html' } });
    if (redirecionaHtml && url.includes('.html')) Object.defineProperty(r, 'redirected', { value: true });
    return r;
  }
  let seq = 0;
  self.crypto = { randomUUID: () => `id-${++seq}` };
  const timer = (f, ms) => { const t = setTimeout(f, ms); t.unref?.(); return t; };
  vm.runInNewContext(SW, { self, caches, fetch: fetchFalso, Response, URL, Promise, Error, TypeError, console, setTimeout: timer });
  const evento = (tipo, extra = {}) => {
    let espera = Promise.resolve();
    let resposta = null;
    ouvintes[tipo]({ ...extra, waitUntil: (p) => { if (tipo !== 'fetch') espera = p; }, respondWith: (p) => { resposta = p; } });
    return { espera, resposta };
  };
  return {
    guardado, puts, buscas, opcoes,
    async instalar() { await evento('install').espera; await evento('activate').espera; },
    mensagem(id) {
      const recebidas = [];
      ouvintes.message({ data: { hxab: id }, source: { postMessage: (m) => recebidas.push(JSON.parse(JSON.stringify(m))) } });
      return recebidas;
    },
    navegar(caminho) {
      const request = { url: ORIGEM + caminho, method: 'GET', mode: 'navigate' };
      return evento('fetch', { request }).resposta;
    },
  };
}

test('casca: abertura fria da Hoje responde com a casca guardada e já pede a Hoje real em paralelo', async () => {
  const sw = ambiente({ janelas: 0 });
  await sw.instalar();
  sw.buscas.length = 0;
  const r = await sw.navegar('/dashboard?source=pwa');
  const html = await r.text();
  assert.match(html, /data-hxab/);
  assert.match(html, /<head><meta name="hxab" content="id-1">/);
  assert.equal(r.redirected, false);
  // a única ida à rede é a Hoje real, com o marcador da casca (nunca a casca esperando a rede)
  assert.deepEqual(sw.buscas, [`${ORIGEM}/dashboard?source=pwa&hxab=id-1`]);
});

test('casca: a resposta em trânsito é entregue uma única vez à navegação da casca, e o aviso chega à casca', async () => {
  const sw = ambiente({ janelas: 0 });
  await sw.instalar();
  await (await sw.navegar('/dashboard?source=pwa')).text();
  await new Promise((ok) => setTimeout(ok, 5));
  assert.deepEqual(sw.mensagem('id-1'), [{ hxab: 'id-1' }]); // já chegou: pode trocar
  const buscasAntes = sw.buscas.length;
  const real = await sw.navegar('/dashboard?source=pwa&hxab=id-1');
  assert.equal(await real.text(), `rede:${ORIGEM}/dashboard?source=pwa&hxab=id-1`);
  assert.equal(sw.buscas.length, buscasAntes); // sem nova ida à rede
  const deNovo = await sw.navegar('/dashboard?source=pwa&hxab=id-1');
  assert.match(await deNovo.text(), /^rede:/);
  assert.equal(sw.buscas.length, buscasAntes + 1); // segunda vez: rede, nada guardado
  assert.deepEqual(sw.mensagem('desconhecido'), [{ hxab: 'desconhecido' }]); // nada em trânsito: a casca pode ir à rede
});

test('casca: com o app já aberto, na volta da casca (hxab=1) e em outras rotas, vai à rede', async () => {
  const aberto = ambiente({ janelas: 1 });
  await aberto.instalar();
  assert.match(await (await aberto.navegar('/dashboard')).text(), /^rede:/);
  const frio = ambiente({ janelas: 0 });
  await frio.instalar();
  assert.match(await (await frio.navegar('/dashboard?source=pwa&hxab=1')).text(), /^rede:/);
  assert.match(await (await frio.navegar('/dashboard/agenda')).text(), /^rede:/);
  assert.match(await (await frio.navegar('/login')).text(), /^rede:/);
});

test('casca: a resposta real da navegação nunca é guardada (só páginas estáticas no precache)', async () => {
  const sw = ambiente({ janelas: 1 });
  await sw.instalar();
  const antes = sw.puts.length;
  await (await sw.navegar('/dashboard')).text();
  await (await sw.navegar('/dashboard?source=pwa&hxab=1')).text();
  assert.equal(sw.puts.length, antes);
  const permitidos = new Set([new URL('/offline.html', ORIGEM).href, new URL(CASCA_URL, ORIGEM).href]);
  assert.ok(sw.puts.every((u) => permitidos.has(u)), `guardado fora do permitido: ${sw.puts}`);
});

test('casca: precache sem redirecionamento e limpeza da revisão antiga', async () => {
  const sw = ambiente({ janelas: 0, redirecionaHtml: true });
  sw.guardado.set(new URL('/abertura/casca.html?v=antiga', ORIGEM).href, new Response('velha'));
  await sw.instalar();
  assert.ok(sw.guardado.has(new URL(CASCA_URL, ORIGEM).href));
  assert.ok(!sw.guardado.has(new URL('/abertura/casca.html?v=antiga', ORIGEM).href));
  const r = await sw.navegar('/dashboard');
  assert.equal(r.redirected, false);
});

test('casca: sem rede e sem casca, a navegação cai na página offline', async () => {
  const offline = ambiente({ janelas: 1, rede: false });
  offline.guardado.set(new URL('/offline.html', ORIGEM).href, new Response('offline-estatica'));
  assert.equal(await (await offline.navegar('/dashboard/agenda')).text(), 'offline-estatica');
});

test('casca: arquivo em dia com o CSS da abertura, sem dados e com a mesma marcação do componente', () => {
  execFileSync('node', ['scripts/abertura-casca.mjs', '--check']);
  const html = readFileSync('public/abertura/casca.html', 'utf8');
  assert.match(html, /<html lang="pt-BR" style="background:#0a070a">/);
  assert.ok(html.includes(MARCACAO) && html.includes(ALINHAR) && html.includes(ENTREGAR));
  assert.doesNotMatch(html, /supabase|token|workspace|[\w.-]+@[\w-]+\.[a-z]|https?:\/\//i);
  assert.doesNotMatch(html, /<link |<script src=/); // não depende de nada externo para o 1º quadro (o ícone vem do precache)
  const jsx = readFileSync('components/hoje/Abertura.jsx', 'utf8');
  const doJsx = [...jsx.matchAll(/className="(hxab-[^"]+)"/g)].map((m) => m[1]);
  const daCasca = [...MARCACAO.matchAll(/class="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(daCasca, doJsx);
});

test('continuação: o laço da Hoje segue de onde a casca estava, só com início recente', () => {
  const rodar = (t0, agora) => {
    const props = {};
    const armazenado = new Map(t0 == null ? [] : [['hxab:t0', String(t0)]]);
    vm.runInNewContext(CONTINUAR, {
      Date: { now: () => agora },
      sessionStorage: { getItem: (k) => armazenado.get(k) ?? null, removeItem: (k) => armazenado.delete(k) },
      document: { documentElement: { style: { setProperty: (k, v) => { props[k] = v; } } } },
    });
    return { props, sobrou: armazenado.size };
  };
  assert.deepEqual(rodar(1000, 1700), { props: { '--hxab-t': '-700ms' }, sobrou: 0 });
  assert.deepEqual(rodar(null, 1700).props, {});
  assert.deepEqual(rodar(1000, 1000 + 60000).props, {});
  const css = readFileSync('app/(admin)/dashboard/abertura.css', 'utf8');
  for (const anim of ['hxab-vidro', 'hxab-afina', 'hxab-conta', 'var\\(--g\\)']) {
    assert.match(css, new RegExp(`${anim} 3\\.6s cubic-bezier\\([^)]*\\) var\\(--hxab-t,0s\\) infinite`));
  }
});

test('documento: fundo escuro inline antes do CSS externo (fora do tema claro)', () => {
  const layout = readFileSync('app/layout.tsx', 'utf8');
  assert.match(layout, /FUNDO_BOOT_SCRIPT = "try\{if\(document\.documentElement\.getAttribute\('data-hx-tema'\)!=='dia'\)document\.documentElement\.style\.backgroundColor='#050505'\}/);
  assert.match(layout, /<head>[\s\S]*TEMA_BOOT_SCRIPT[\s\S]*FUNDO_BOOT_SCRIPT[\s\S]*<\/head>/);
});

test('casca: a Hoje real é pedida com os cookies da sessão e sem seguir redirecionamento (o navegador segue para o login)', async () => {
  const sw = ambiente({ janelas: 0 });
  await sw.instalar();
  await (await sw.navegar('/dashboard?source=pwa')).text();
  const pedido = sw.opcoes.find((o) => o.url.includes('hxab=id-1'));
  assert.deepEqual(pedido, { url: `${ORIGEM}/dashboard?source=pwa&hxab=id-1`, credentials: 'include', redirect: 'manual' });
});

test('casca: sem login, o redirecionamento do servidor chega intacto à navegação (vai para o login, nada guardado)', async () => {
  const sw = ambiente({ janelas: 0, semLogin: true });
  await sw.instalar();
  const antes = sw.puts.length;
  await (await sw.navegar('/dashboard?source=pwa')).text();
  const r = await sw.navegar('/dashboard?source=pwa&hxab=id-1');
  assert.equal(r.type, 'opaqueredirect');
  assert.equal(sw.puts.length, antes);
});

test('casca: se o pedido antecipado falhar, a navegação da casca vai à rede normalmente', async () => {
  const sw = ambiente({ janelas: 0, falhaHoje: true });
  await sw.instalar();
  await (await sw.navegar('/dashboard?source=pwa')).text();
  await new Promise((ok) => setTimeout(ok, 5));
  assert.deepEqual(sw.mensagem('id-1'), [{ hxab: 'id-1' }]); // avisa mesmo com falha: a casca não fica presa
  const buscasAntes = sw.buscas.length;
  const r = await sw.navegar('/dashboard?source=pwa&hxab=id-1');
  assert.equal(sw.buscas.length, buscasAntes + 1);
  assert.match(await r.text(), /^rede:/);
});

test('ícone: o botão vem embutido no CSS (1º quadro já decodificado), na Hoje real e na casca', () => {
  const icone = readFileSync('app/(admin)/dashboard/abertura-icone.css', 'utf8');
  assert.match(icone, /^\/\* Gerado por scripts\/abertura-casca\.mjs[\s\S]*\.hxab-i\{background-image:url\(data:image\/webp;base64,[A-Za-z0-9+/=]+\)\}/);
  assert.match(readFileSync('components/hoje/Abertura.jsx', 'utf8'), /abertura\.css';\nimport '@\/app\/\(admin\)\/dashboard\/abertura-icone\.css'/);
  assert.match(readFileSync('public/abertura/casca.html', 'utf8'), /\.hxab-i\{background-image:url\(data:image\/webp;base64,/);
});

test('casca: o marcador de uso único sai da URL depois da hidratação', () => {
  const jsx = readFileSync('components/hoje/Abertura.jsx', 'utf8');
  assert.match(jsx, /searchParams\.has\('hxab'\)[\s\S]*searchParams\.delete\('hxab'\)[\s\S]*history\.replaceState\(window\.history\.state/);
});
