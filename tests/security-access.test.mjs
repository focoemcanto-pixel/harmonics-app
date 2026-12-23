import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFakeSupabase } from './helpers/fake-supabase.mjs';

process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'https://supabase.test';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'anon-test-key';
process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'service-role-test-key';

const { requireWorkspaceAccess } = await import('../lib/api/require-workspace-access.js');
const { canUseModule } = await import('../lib/api/role-permissions.js');
const { costFormFromEvent, resolveEventCosts } = await import('../lib/payments/event-costs.js');

const ROLES = ['owner', 'admin', 'administrador', 'financeiro', 'operacional', 'editor', 'viewer', 'inventado'];
const world = () => createFakeSupabase({
  users: Object.fromEntries(ROLES.map((role) => [`tok-${role}`, { id: `u-${role}`, email: `${role}@test` }])),
  tables: {
    profiles: ROLES.map((role) => ({ id: `u-${role}`, role: 'member' })),
    workspaces: [{ id: 'ws', name: 'A', slug: 'a', key: 'a', status: 'active', plan_key: 'free' }],
    workspace_members: ROLES.map((role) => ({ id: `m-${role}`, workspace_id: 'ws', user_id: `u-${role}`, role, status: 'active' })),
    workspace_settings: [{ id: 's', workspace_id: 'ws' }],
  },
});
const ask = async (role, moduleKey, actionKey) => {
  const request = new Request('https://app.test/api/x', { headers: role ? { authorization: `Bearer tok-${role}` } : {} });
  const auth = await requireWorkspaceAccess({ supabase: world(), request, moduleKey, actionKey });
  return auth.ok ? 200 : auth.status;
};

test('visualizador e papel desconhecido não gravam nem excluem em nenhum módulo', async () => {
  for (const moduleKey of ['events', 'contacts', 'contracts', 'convites', 'scales', 'pagamentos', 'repertorios', 'sugestoes']) {
    assert.equal(await ask('viewer', moduleKey, 'write'), 403, moduleKey);
    assert.equal(await ask('inventado', moduleKey, 'write'), 403, moduleKey);
  }
});

test('owner, admin e administrador continuam gravando em todos os módulos', async () => {
  for (const role of ['owner', 'admin', 'administrador']) {
    for (const moduleKey of ['events', 'contacts', 'contracts', 'scales', 'pagamentos', 'sugestoes']) assert.equal(await ask(role, moduleKey, 'write'), 200, `${role}/${moduleKey}`);
  }
});

test('cada papel grava só nos módulos que já enxerga na interface', async () => {
  assert.equal(await ask('operacional', 'events', 'write'), 200);
  assert.equal(await ask('operacional', 'scales', 'write'), 200);
  assert.equal(await ask('operacional', 'pagamentos', 'write'), 403);
  assert.equal(await ask('financeiro', 'pagamentos', 'write'), 200);
  assert.equal(await ask('financeiro', 'events', 'write'), 403);
  assert.equal(await ask('editor', 'sugestoes', 'write'), 200);
  assert.equal(await ask('editor', 'contracts', 'write'), 403);
});

test('leitura segue aberta aos membros, exceto pagamentos', async () => {
  assert.equal(await ask('viewer', 'events', 'read'), 200);
  assert.equal(await ask('viewer', 'scales', 'read'), 200);
  assert.equal(await ask('viewer', 'pagamentos', 'read'), 403);
  assert.equal(await ask('financeiro', 'pagamentos', 'read'), 200);
  assert.equal(canUseModule({ role: 'viewer' }), true, 'rota sem módulo não muda');
});

test('sem sessão: envios, logs, exclusões e teste de automação respondem 401', async () => {
  const id = { params: Promise.resolve({ id: '11111111-1111-4111-8111-111111111111' }) };
  const call = async (path, method, fn = method) => {
    const route = await import(`../app/api/${path}/route.js`);
    const request = new Request(`https://app.test/api/${path}`, { method, ...(method === 'GET' ? {} : { body: '{"ids":["x"]}' }) });
    return (await route[fn](request, id)).status;
  };
  assert.equal(await call('automation/logs', 'GET'), 401);
  assert.equal(await call('automation/logs', 'DELETE'), 401);
  assert.equal(await call('automation/test-dispatch', 'POST'), 401);
  for (const path of ['contacts/delete-many', 'contracts/delete-many', 'events/bulk-delete', 'invites/delete-many', 'scales/delete-many', 'payments/bulk-delete']) {
    assert.equal(await call(path, 'POST'), 401, path);
  }
  for (const path of ['events/[id]', 'payments/[id]', 'contracts/[id]']) assert.equal(await call(path, 'DELETE'), 401, path);
});

test('aviso pós-assinatura exige o token do contrato ou administrador, e não devolve telefone', () => {
  const source = readFileSync(new URL('../app/api/whatsapp/send-contract-signed/route.js', import.meta.url), 'utf8');
  assert.ok(source.indexOf('timingSafeEqualString(String(body?.token') < source.indexOf('executeAutomationEvent({'), 'prova antes do envio');
  assert.match(source, /guardWorkspaceAdmin\(request/);
  assert.doesNotMatch(source.slice(source.lastIndexOf('ok: true')), /phone/);
  const page = readFileSync(new URL('../app/contrato/[token]/page.js', import.meta.url), 'utf8');
  assert.match(page, /token: precontract\.public_token \|\| token/);
});

test('editar custos: abre com os valores salvos e campo vazio não vira zero', () => {
  const event = { musician_cost: 1200, sound_cost: 300, extra_transport_cost: null, other_cost: 0 };
  assert.deepEqual(costFormFromEvent(event), { musician_cost: '1200', sound_cost: '300', extra_transport_cost: '', other_cost: '0' });
  const blank = { musician_cost: '', sound_cost: '', extra_transport_cost: '', other_cost: '' };
  assert.deepEqual(resolveEventCosts(blank, event), { musicianCost: 1200, soundCost: 300, extraTransportCost: 0, otherCost: 0 });
  assert.equal(resolveEventCosts({ ...blank, sound_cost: '0' }, event).soundCost, 0);
});

test('músico com contato inativo permanece na escala carregada', () => {
  const api = readFileSync(new URL('../app/api/events/[id]/scale-data/route.js', import.meta.url), 'utf8');
  const tab = readFileSync(new URL('../components/eventos/EventoEscalaTab.js', import.meta.url), 'utf8');
  assert.match(api, /scaleContacts/);
  assert.match(tab, /bootstrap\?\.scaleContacts/);
});

test('depoimentos são listados só do workspace de quem pede', () => {
  const source = readFileSync(new URL('../app/api/admin/reviews/route.js', import.meta.url), 'utf8');
  assert.match(source, /events!inner\(workspace_id\)/);
  assert.match(source, /\.eq\('events\.workspace_id', workspace\.workspaceId\)/);
});
