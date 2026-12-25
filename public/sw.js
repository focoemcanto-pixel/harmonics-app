/* Harmonics service worker — conservador por desenho.
 * - Cacheia apenas assets imutáveis com hash (/_next/static/*) e ícones: carregamento rápido
 *   em visitas seguintes e app instalável.
 * - NUNCA cacheia HTML do servidor, /api ou dados de workspace (sem risco de mostrar dados de outra conta).
 *   As únicas páginas guardadas são estáticas e sem dados: a página offline e a casca da abertura.
 * - Atualização: cada versão nova assume imediatamente e apaga caches antigos.
 */
const CACHE = 'harmonics-static-v1';
const OFFLINE_URL = '/offline.html';
// Casca estática da abertura (sem dados, igual para qualquer conta), gerada por scripts/abertura-casca.mjs.
// A revisão muda quando a casca muda: o SW novo guarda a versão nova e apaga a antiga.
const CASCA = '/abertura/casca.html?v=8ff0456b3362';

// O servidor de arquivos redireciona *.html para o caminho sem extensão; uma resposta redirecionada não pode
// responder a uma navegação. Guarda o corpo numa resposta nova, sem redirecionamento.
async function guardarPagina(cache, url) {
  const resposta = await fetch(url, { cache: 'reload' });
  if (!resposta.ok) throw new Error(`precache ${url}: ${resposta.status}`);
  const corpo = await resposta.blob();
  await cache.put(url, new Response(corpo, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => Promise.all([
        cache.addAll(['/icon-192.png', '/icon-512.png']),
        guardarPagina(cache, OFFLINE_URL),
        guardarPagina(cache, CASCA),
      ]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const atual = new URL(CASCA, self.location.origin).href;
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => caches.open(CACHE))
      .then((cache) => cache.keys().then((pedidos) => Promise.all(pedidos
        .filter((pedido) => new URL(pedido.url).pathname === '/abertura/casca.html' && pedido.url !== atual)
        .map((pedido) => cache.delete(pedido)))))
      .then(() => self.clients.claim())
  );
});

// Abertura fria do app: nenhuma janela deste site aberta e o pedido é a Hoje. Responde na hora com a casca
// estática (pinta a identidade sem esperar a rede) e, ao mesmo tempo, já pede a Hoje real. A casca continua viva e
// animada e só troca de documento quando a resposta real começou a chegar (no WebKit, a casca para de pintar enquanto
// uma troca de documento está pendente). A resposta real fica só em memória, é entregue UMA vez à navegação da própria
// casca (marcador hxab=<id> aleatório) e nunca vai para o Cache Storage.
const emTransito = new Map(); // id -> { resposta: Promise<Response|null>, pronta, cliente }

function iniciarHoje(event, url) {
  const id = self.crypto.randomUUID();
  const destino = new URL(url.href);
  destino.searchParams.set('hxab', id);
  const item = { pronta: false, cliente: null };
  item.resposta = fetch(destino.href, { credentials: 'include', redirect: 'manual', headers: { Accept: 'text/html' } })
    .catch(() => null)
    .finally(() => {
      item.pronta = true;
      if (item.cliente) item.cliente.postMessage({ hxab: id });
    });
  emTransito.set(id, item);
  event.waitUntil(item.resposta.then(() => new Promise((ok) => setTimeout(ok, 30000))).then(() => { emTransito.delete(id); }));
  return id;
}

self.addEventListener('message', (event) => {
  const id = event.data && event.data.hxab;
  if (typeof id !== 'string' || !event.source) return;
  const item = emTransito.get(id);
  if (!item || item.pronta) { event.source.postMessage({ hxab: id }); return; } // pronta, ou nada em trânsito: pode ir
  item.cliente = event.source;
});

async function navegar(event, request, url) {
  if (url.pathname === '/dashboard') {
    const id = url.searchParams.get('hxab');
    if (id) {
      const item = emTransito.get(id);
      emTransito.delete(id);
      const resposta = item ? await item.resposta : null;
      if (resposta) return resposta;
    } else {
      const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const casca = janelas.length === 0 ? await caches.match(CASCA) : null;
      if (casca) {
        const marcador = iniciarHoje(event, url);
        const html = (await casca.text()).replace('<head>', `<head><meta name="hxab" content="${marcador}">`);
        return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    }
  }
  try {
    return await fetch(request);
  } catch {
    return (await caches.match(OFFLINE_URL)) || Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // PDF downloads need the browser's native attachment handling, not a synthetic navigation response.
  if (url.pathname.startsWith('/api/cliente/repertorio/pdf/')) return;

  if (url.pathname.startsWith('/_next/static/') || /\.(png|svg|ico|woff2?)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      }))
    );
    return;
  }

  // Navegação: rede (nunca guardada); na abertura fria da Hoje, a casca estática primeiro; offline, página simples (sem dados).
  if (request.mode === 'navigate') {
    event.respondWith(navegar(event, request, url));
  }
});
