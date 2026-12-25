import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { carregarDashboardDoUsuario } from '@/lib/dashboard/carregar-dashboard-servidor.js';

function falso() {
  const chamadas = [];
  const sb = {
    from(tabela) {
      chamadas.push(tabela);
      const b = new Proxy({}, {
        get(_, k) {
          if (k === 'then') return (ok, ko) => Promise.resolve({ data: [], error: null, count: 0 }).then(ok, ko);
          return () => b;
        },
      });
      return b;
    },
  };
  return { sb, chamadas };
}

test('abertura fria: as consultas começam antes de o Auth responder (uma ida a menos)', async () => {
  const { sb, chamadas } = falso();
  let liberar;
  const auth = new Promise((r) => { liberar = r; });
  const pronto = carregarDashboardDoUsuario({ cliente: async () => sb, usuario: () => auth });
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(chamadas.length >= 8, 'consultas disparadas enquanto o Auth ainda não respondeu');
  liberar({ sb, user: { id: 'u-9' } });
  const r = await pronto;
  assert.equal(r.ownerId, 'u-9');
});

test('abertura fria: sem usuário confirmado pelo Auth, nada da leitura é entregue', async () => {
  const { sb } = falso();
  assert.equal(await carregarDashboardDoUsuario({ cliente: async () => sb, usuario: async () => ({ sb, user: null }) }), null);
  assert.equal(await carregarDashboardDoUsuario({ cliente: async () => sb, usuario: async () => { throw new Error('auth fora'); } }), null);
  assert.equal(await carregarDashboardDoUsuario({ cliente: async () => null, usuario: async () => ({ user: { id: 'x' } }) }), null);
});

test('abertura fria: a página da Hoje usa a leitura em paralelo e segue dinâmica', () => {
  const pagina = readFileSync('app/(admin)/dashboard/page.js', 'utf8');
  assert.match(pagina, /carregarDashboardDoUsuario\(\)/);
  assert.match(pagina, /force-dynamic/);
});

test('abertura fria: o que o servidor envia primeiro na Hoje é o palco do Instrumento, não o esqueleto claro', () => {
  const carregando = readFileSync('app/(admin)/dashboard/loading.js', 'utf8');
  assert.match(carregando, /<DashboardLoading \/>/);
  assert.doesNotMatch(carregando, /AdminContentSkeleton/);
});

test('abertura pelo ícone: uma imagem de abertura do iOS por tela, todas existentes', () => {
  const layout = readFileSync('app/layout.tsx', 'utf8');
  const urls = [...layout.matchAll(/url: "(\/abertura\/[^"]+\.png)"/g)].map((m) => m[1]);
  assert.ok(urls.length >= 12);
  for (const u of urls) assert.ok(existsSync(`public${u}`), u);
  assert.match(layout, /startupImage: APPLE_STARTUP_IMAGES/);
  const manifesto = JSON.parse(readFileSync('public/site.webmanifest', 'utf8'));
  assert.equal(manifesto.background_color, '#0a070a');
});

test('service worker: segue sem guardar HTML, /api ou dados (nada privado em cache)', () => {
  const sw = readFileSync('public/sw.js', 'utf8');
  assert.match(sw, /request\.mode === 'navigate'[\s\S]*navegar\(event, request, url\)/);
  assert.match(sw, /async function navegar[\s\S]*return await fetch\(request\)/);
  assert.doesNotMatch(sw, /cache\.put\(request, copy\)[\s\S]*mode === 'navigate'[\s\S]*cache\.put/);
});

test('abertura animada: vai no layout do segmento da Hoje, sem ler sessão', () => {
  const layout = readFileSync('app/(admin)/dashboard/layout.js', 'utf8');
  assert.match(layout, /<Abertura \/>/);
  assert.doesNotMatch(layout, /cookies\(|headers\(|usuarioDoServidor|'use client'/);
});

test('abertura animada: só na abertura fria do documento, nunca em troca de aba', () => {
  const c = readFileSync('components/hoje/Abertura.jsx', 'utf8');
  // no servidor (e na hidratação) mostra; montada no cliente sem a camada vinda do servidor, devolve nada
  assert.match(c, /useSyncExternalStore\(assinar, noCliente, \(\) => true\)/);
  assert.match(c, /document\.querySelector\('\[data-hxab\]'\)/);
  assert.match(c, /if \(!mostrar\) return null;/);
  assert.match(c, /aria-hidden="true"/);
});

test('abertura animada: sai quando a Hoje real entra no DOM, sem tempo mínimo, com trava de 12 s', () => {
  const c = readFileSync('components/hoje/Abertura.jsx', 'utf8');
  const css = readFileSync('app/(admin)/dashboard/abertura.css', 'utf8');
  const seletor = '.hxi[data-instrumento]:not([role=status])';
  assert.ok(css.includes(`html:has(${seletor}) .hxab`), 'saída por CSS antes da hidratação');
  assert.match(c, /if \(document\.querySelector\(HOJE_PRONTA\)\) sair\(\);/, 'pronta na hidratação: sai na hora');
  assert.match(c, /TRAVA_MS = 12000/);
  assert.match(css, /hxab-desiste \.3s ease 12s forwards/);
  // o seletor depende destas duas marcações: o palco de espera é role=status, a Hoje real não
  const cliente = readFileSync('app/(admin)/dashboard/DashboardClient.js', 'utf8');
  assert.match(cliente, /className="hxi nv" data-instrumento="" role="status"/);
  const hoje = readFileSync('components/hoje/Hoje.jsx', 'utf8');
  assert.match(hoje, /className=\{`hxi\$\{nv \? ' nv' : ''\}`\} data-instrumento=""/);
  assert.doesNotMatch(hoje.match(/<div ref=\{raiz\}[^>]*>/)[0], /role=/);
});

test('abertura animada: 1º quadro igual à imagem do iOS, movimento reduzido e classes com prefixo próprio', () => {
  const css = readFileSync('app/(admin)/dashboard/abertura.css', 'utf8');
  assert.match(css, /--hxab-fundo:#0a070a/);
  assert.match(css, /--hxab-m:min\(42vw,190px,46vh\)/);
  assert.match(css, /\.hxab-o\{[^}]*opacity:0/);
  assert.match(css, /\.hxab-g\{[^}]*opacity:0/);
  assert.match(css, /\.hxab-l\{[^}]*opacity:0/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)\{[\s\S]*\.hxab-o\{animation:none/);
  const semComentarios = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const classes = [...semComentarios.matchAll(/\.([a-z][a-z0-9-]*)[\s{,:.>\[]/g)].map((m) => m[1]).filter((k) => !['hxi'].includes(k));
  assert.ok(classes.every((k) => k === 'hxab' || k.startsWith('hxab-')), `classe fora do prefixo: ${classes.filter((k) => k !== 'hxab' && !k.startsWith('hxab-'))}`);
  for (const global of ['app/globals.css', 'app/(admin)/instrumento.css', 'app/(admin)/hoje-instrumento.css', 'app/(admin)/hoje-integracao.css']) {
    assert.doesNotMatch(readFileSync(global, 'utf8'), /hxab/);
  }
  assert.match(readFileSync('public/sw.js', 'utf8'), /'\/icon-512\.png'/);
});
