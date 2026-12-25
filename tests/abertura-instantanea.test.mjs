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
  assert.match(sw, /request\.mode === 'navigate'[\s\S]*fetch\(request\)/);
  assert.doesNotMatch(sw, /cache\.put\(request, copy\)[\s\S]*mode === 'navigate'[\s\S]*cache\.put/);
});
