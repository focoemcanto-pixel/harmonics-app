import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { POST } from '../app/api/internal/harmonics-mcp/route.js';

const workspace = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const actor = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const event = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const contract = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const precontract = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const nonce = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const owner = 'ab'.repeat(32);
const secret = 'test-key-only-not-a-production-secret';
const endpoint = 'https://harmonics.example.invalid/api/internal/harmonics-mcp';
const updated = '2033-03-01T12:00:00.000Z';

function signedRequest(overrides = {}, signingKey = secret) {
  const body = JSON.stringify({
    identity: owner, operation: 'consultar_conexao', scope: 'status:read', args: {},
    nonce, issuedAt: Date.now(), ...overrides,
  });
  const signature = createHmac('sha256', signingKey).update(body).digest('hex');
  return new Request(endpoint, { method: 'POST', body, headers: { 'x-harmonics-mcp-signature': signature } });
}

function setup(t) {
  const env = {
    HARMONICS_MCP_OPERATION_SECRET: secret,
    HARMONICS_MCP_OWNER_SUB_SHA256: owner,
    HARMONICS_MCP_WORKSPACE_ID: workspace,
    HARMONICS_MCP_ACTOR_ID: actor,
    NEXT_PUBLIC_SUPABASE_URL: 'https://supabase.example.invalid',
    SUPABASE_SERVICE_ROLE_KEY: 'test-key',
  };
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => previous === undefined ? delete process.env[key] : process.env[key] = previous);
  }

  const queries = [];
  const audit = [];
  const initial = {
    id: precontract, workspace_id: workspace, event_id: event, event_date: '2033-11-12',
    event_time: '14:00', client_name: 'Casal Exemplo Sintético', agreed_amount: 1873,
    signal_amount: 400, payment_method: 'pix', formation: 'Duo', instruments: 'Voz, Piano',
  };
  const existing = {
    id: contract, precontract_id: precontract, workspace_id: workspace, event_id: event,
    status: 'signed', signed_at: updated, updated_at: updated, pdf_url: 'stored-file',
    raw_payload: { contract_source_html: '<p>Serviços: {{services_text}}</p><p>{{VALOR_ACORDADO}}</p>' },
  };
  const paymentRows = [
    { id: 'confirmed', event_id: event, contract_id: contract, amount: '427.19', status: 'quitado' },
    { id: 'pending', event_id: event, contract_id: contract, amount: '811.22', status: 'pendente' },
    { id: 'other', event_id: event, contract_id: actor, amount: '117.23', status: 'paid' },
  ];
  let active = true;
  let canonicalOwner = null;
  let auditFailure = false;
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    assert.equal(url.origin, 'https://supabase.example.invalid');
    const table = url.pathname.split('/').at(-1);
    queries.push({ table, method: request.method, params: url.searchParams });
    if (request.method !== 'GET') {
      assert.equal(request.method, 'POST');
      assert.equal(table, 'workspace_activity_events');
      audit.push(await request.json());
      return auditFailure ? Response.json({ message: 'Audit unavailable' }, { status: 500 }) : new Response(null, { status: 201 });
    }
    assert.equal(url.searchParams.get(table === 'workspaces' ? 'id' : 'workspace_id'), 'eq.' + workspace);
    const fixtures = {
      workspaces: [{ id: workspace, owner_user_id: canonicalOwner }],
      workspace_members: active ? [{ id: actor }] : [],
      contracts: [existing],
      precontracts: [initial],
      payments: paymentRows,
      contract_revisions: [],
      automation_logs: [],
    };
    assert(Object.hasOwn(fixtures, table));
    const rows = fixtures[table];
    return Response.json(request.headers.get('accept')?.includes('object+json') ? rows[0] : rows);
  });
  return {
    queries, audit,
    setCanonicalOwner: (id) => { canonicalOwner = id; },
    disableOwner: () => { active = false; },
    disableAudit: () => { auditFailure = true; },
  };
}

test('only the linked, active owner can bind the native workspace', async (t) => {
  const db = setup(t);
  const forged = await POST(signedRequest({}, secret + '-wrong'));
  assert.equal(forged.status, 403);
  const wrongOwner = await POST(signedRequest({ identity: 'ba'.repeat(32) }));
  assert.equal(wrongOwner.status, 403);
  const stale = await POST(signedRequest({ issuedAt: Date.now() - 65000 }));
  assert.equal(stale.status, 403);
  assert.equal(db.queries.length, 0);

  const result = await POST(signedRequest());
  assert.deepEqual(await result.json(), { ok: true, workspace_id: workspace, role: 'owner' });
  assert.equal(result.headers.get('cache-control'), 'private, no-store');
  assert.equal(db.audit.at(-1).metadata.operation, 'consultar_conexao');

  db.setCanonicalOwner(event);
  assert.equal((await POST(signedRequest())).status, 403);
  db.setCanonicalOwner(actor);
  assert.equal((await POST(signedRequest())).status, 200);
  db.disableOwner();
  assert.equal((await POST(signedRequest())).status, 403);
});

test('native scope is server-selected, search stays in the workspace and audits contain no customer data', async (t) => {
  const db = setup(t);
  const wrong = await POST(signedRequest({ operation: 'pesquisar_contratos', args: { event_id: event } }));
  assert.equal(wrong.status, 422);
  const mutation = await POST(signedRequest({ operation: 'enviar_convite', scope: 'invites:send', args: { invite_id: event } }));
  assert.equal(mutation.status, 422);
  assert.equal(db.audit.length, 0);

  const result = await POST(signedRequest({
    operation: 'pesquisar_contratos', scope: 'contracts:read', args: { client_name: 'Teste_%', event_id: event },
  }));
  assert.equal((await result.json()).ok, true);
  const query = db.queries.find((item) => item.table === 'contracts');
  assert.equal(query.params.get('event_id'), 'eq.' + event);
  assert.equal(query.params.get('client_name'), 'ilike.%Teste\\_\\%%');
  assert(!JSON.stringify(db.audit).includes('Teste'));
});

test('a signed contract preview uses its native document, preserves payments and never mutates contractual state', async (t) => {
  const db = setup(t);
  const changes = {
    total_cents: 253749,
    service_specs: [{ id: 'primary', kind: 'primary', label: 'Cerimônia', formation: 'Trio', roles: ['Voz', 'Piano', 'Violino'] }],
  };
  const preview = await POST(signedRequest({
    operation: 'preparar_revisao_contratual', scope: 'contracts:prepare', args: { contract_id: contract, changes },
  }));
  const first = await preview.json();
  assert.equal(first.ok, true);
  assert.equal(first.state, 'preview_only');
  assert.equal(first.before.total_cents, 187300);
  assert.equal(first.after.total_cents, 253749);
  assert.equal(first.difference_cents, 66449);
  assert.equal(first.after.confirmed_payments_cents, 42719);
  assert.equal(first.after.balance_cents, 211030);
  assert.equal(first.after.payment_conditions.method, 'pix');
  assert.match(first.preview_html, /Violino/);
  assert.equal(first.finance_review_required, true);

  const revised = await POST(signedRequest({
    operation: 'preparar_revisao_contratual', scope: 'contracts:prepare',
    args: { contract_id: contract, changes: { ...changes, total_cents: 260000 } },
  }));
  assert.equal((await revised.json()).after.balance_cents, 217281);
  assert.deepEqual([...new Set(db.queries.filter((q) => q.method !== 'GET').map((q) => q.table))], ['workspace_activity_events']);
});

test('unconfirmed service pricing and failed audit close the request without disclosure', async (t) => {
  const db = setup(t);
  const missingPrice = await POST(signedRequest({
    operation: 'preparar_revisao_contratual', scope: 'contracts:prepare',
    args: { contract_id: contract, changes: { has_sound: true } },
  }));
  assert.equal(missingPrice.status, 422);
  db.disableAudit();
  const result = await POST(signedRequest({
    operation: 'consultar_contrato', scope: 'contracts:read', args: { contract_id: contract },
  }));
  assert.deepEqual(await result.json(), { ok: false, code: 'AUDIT_UNAVAILABLE' });
});
