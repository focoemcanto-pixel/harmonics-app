import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { carregarDashboardServidor } from '@/lib/dashboard/carregar-dashboard-servidor.js';

// Cliente falso: grava cada consulta e responde com o que a tabela mandar.
function falso(respostas = {}) {
  const chamadas = [];
  const sb = {
    from(tabela) {
      const q = { tabela, passos: [] };
      chamadas.push(q);
      const b = new Proxy({}, {
        get(_, k) {
          if (k === 'then') {
            const r = typeof respostas[tabela] === 'function' ? respostas[tabela](q) : respostas[tabela] ?? { data: [], error: null };
            return (ok, ko) => Promise.resolve(r).then(ok, ko);
          }
          return (...a) => { q.passos.push([k, ...a]); return b; };
        },
      });
      return b;
    },
  };
  return { sb, chamadas };
}

test('SSR da Hoje: mesmas 8 consultas da Hoje no cliente, todas pelo cliente do usuário', async () => {
  const { sb, chamadas } = falso();
  const r = await carregarDashboardServidor(sb, 'u-1');
  assert.ok(r);
  assert.deepEqual(chamadas.map((c) => c.tabela).sort(),
    ['contract_adjustment_requests', 'contracts', 'event_musicians', 'events', 'events', 'payments', 'precontracts', 'repertoire_config']);
  assert.equal(r.ownerId, 'u-1');
  assert.ok(r.summary);
});

test('SSR da Hoje: falha num bloco principal devolve null (o cliente carrega sozinho)', async () => {
  const { sb } = falso({ payments: { data: null, error: { message: 'rls' } } });
  assert.equal(await carregarDashboardServidor(sb, 'u-1'), null);
});

test('SSR da Hoje: o resultado não carrega token nem sessão', async () => {
  const { sb } = falso({ events: { data: [{ id: 1, event_date: '2026-12-24', client_name: 'Ana' }], error: null } });
  const r = await carregarDashboardServidor(sb, 'u-1');
  const txt = JSON.stringify(r);
  assert.doesNotMatch(txt, /access_token|refresh_token|provider_token|"session"/);
});

test('SSR da Hoje: rota dinâmica, layout só passa o id, cliente lê só leitura do cookie', () => {
  const page = readFileSync(new URL('../app/(admin)/dashboard/page.js', import.meta.url), 'utf8');
  const layout = readFileSync(new URL('../app/(admin)/layout.js', import.meta.url), 'utf8');
  const loader = readFileSync(new URL('../lib/dashboard/carregar-dashboard-servidor.js', import.meta.url), 'utf8');
  assert.match(page, /export const dynamic = 'force-dynamic'/);
  // O layout NÃO lê sessão: ler cookie no layout torna dinâmicas todas as rotas do admin
  // (sem cache do roteador, esqueleto a cada troca de aba). Só a página da Hoje é dinâmica.
  assert.doesNotMatch(layout, /usuarioDoServidor|cookies\(|headers\(/);
  assert.doesNotMatch(layout, /async function AdminLayout/);
  const auth = readFileSync(new URL('../contexts/AuthContext.js', import.meta.url), 'utf8');
  assert.match(auth, /ROTAS_COM_SERVIDOR/);
  assert.match(loader, /auth\.getUser\(\)/); // valida no Auth, não confia só no cookie
  assert.match(loader, /setAll: \(\) => \{\}/);
  assert.doesNotMatch(loader, /SERVICE_ROLE|supabase-admin/);
});

test('Hoje: o cliente Supabase não entra no caminho de hidratação (carga sob demanda)', () => {
  const auth = readFileSync(new URL('../contexts/AuthContext.js', import.meta.url), 'utf8');
  const dash = readFileSync(new URL('../app/(admin)/dashboard/DashboardClient.js', import.meta.url), 'utf8');
  const lazy = readFileSync(new URL('../lib/supabase-sob-demanda.js', import.meta.url), 'utf8');
  for (const s of [auth, dash]) {
    assert.doesNotMatch(s, /^\s*import[^;]*from\s+['"]@\/lib\/supabase['"]/m);
    assert.match(s, /carregarSupabase\(\)/);
  }
  assert.match(lazy, /import\(['"]@\/lib\/supabase['"]\)/);
});
