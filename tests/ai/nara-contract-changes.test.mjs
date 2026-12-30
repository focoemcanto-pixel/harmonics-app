import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { decideChange, executeApprovedChange } from '../../lib/ai/commercial/contract-change-approval.mjs';
import { contractChangeStore } from '../../lib/ai/commercial/contract-change-store.mjs';
import { createContractChangeIntake } from '../../lib/ai/commercial/contract-change-intake.mjs';
import { prepareContractChange } from '../../lib/ai/commercial/contract-changes.mjs';
import {
  exampleContract, exampleRequest, newExampleChange, previewChange, simulateApprovedChange,
} from '../../lib/ai/commercial/contract-change-simulation.mjs';
import { naraNativeRevisionChanges } from '../../lib/contracts/nara-revision-changes.mjs';
import { handleContractChangeTool } from '../../workers/nara-mcp/contract-change-tool.mjs';

const owner = { verified: true, role: 'owner', id: 'owner-ficticio' };
const now = 1000;
const decided = (row, action, overrides = {}) => decideChange(row, {
  action, now, revision: row.revision, owner, ...overrides,
});
const start = () => newExampleChange(exampleRequest, now);
const approve = () => decided(start(), 'approve');
const options = (simulation, extras = {}) => ({ ...simulation, clock: () => now, ...extras });
const prices = {
  approved: true, marginVerified: true, lineupVerified: true, formation: 'Trio',
  sameSoundStructureVerified: true, soundCents: 80000, receptionCents: { 1: 73000, 2: 108000 },
};
function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../../workers/nara-mcp/migrations/contract-change-approval.sql', import.meta.url), 'utf8'));
  return {
    prepare(sql) {
      const stmt = db.prepare(sql);
      return {
        bind(...args) {
          return {
            first: async () => stmt.get(...args), all: async () => ({ results: stmt.all(...args) }),
            run: async () => ({ meta: { changes: stmt.run(...args).changes } }),
          };
        },
      };
    },
  };
}

test('preço cumulativo por músico nas duas durações, com sonorização única', () => {
  for (const [hours, expected] of [[1, 213000], [2, 268000]]) {
    const proposal = previewChange({
      ...exampleRequest, includeSound: true,
      reception: { hours, inclusions: exampleRequest.reception.inclusions,
        substitutions: [{ slot: '3', musician: 'Músico E', role: 'Cajón' }] },
    });
    assert.equal(proposal.differenceCents, expected);
    assert.equal(proposal.updatedTotalCents, exampleContract.totalCents + expected);
    assert.equal(proposal.confirmedPaidCents, exampleContract.confirmedPaidCents);
    assert.equal(proposal.reception.lineup.length, 4);
  }
});

test('ampliação para 2h cobra somente o acréscimo da tabela, mantendo o valor contratado', () => {
  const before = { ...exampleRequest.reception, breakdownVerified: true };
  const proposal = prepareContractChange({ ...exampleContract, reception: before },
    { ...exampleRequest, reception: { ...exampleRequest.reception, hours: 2 } }, prices);
  assert.equal(proposal.differenceCents, 50000);
});

test('identidade ambígua, músico em duplicidade, margem desconhecida e duração fora da faixa exigem revisão', () => {
  assert.throws(() => prepareContractChange({ ...exampleContract, verifiedClient: false }, exampleRequest, prices),
    { code: 'contract_link_unverified' });
  assert.throws(() => previewChange({ ...exampleRequest, reception: { ...exampleRequest.reception,
    substitutions: [{ slot: '3', musician: 'Músico D', role: 'Saxofone' }] } }),
  { code: 'duplicate_or_ambiguous_musician' });
  assert.throws(() => prepareContractChange(exampleContract, exampleRequest, { ...prices, marginVerified: false }),
    { code: 'manual_review' });
  assert.throws(() => previewChange({ ...exampleRequest, reception: { ...exampleRequest.reception, hours: 3 } }),
    { code: 'manual_review' });
});

test('cliente, administrador comum, solicitação pendente e recusa não liberam execução', async () => {
  assert.throws(() => decided(start(), 'approve', { owner: { ...owner, role: 'admin' } }), { code: 'owner_required' });
  assert.throws(() => decided(start(), 'approve', { owner: { ...owner, verified: false } }), { code: 'owner_required' });
  for (const row of [start(), decided(start(), 'reject')]) {
    const s = simulateApprovedChange(row);
    await assert.rejects(executeApprovedChange(options(s)), { code: 'approval_required' });
    assert.deepEqual(s.calls, []);
  }
});

test('edição invalida aprovação anterior e exige decisão na nova revisão', async () => {
  const edited = decided(approve(), 'edit', { proposal: previewChange({ ...exampleRequest, includeSound: true }) });
  assert.equal(edited.status, 'pending');
  assert.equal(edited.approval, null);
  assert.throws(() => decided(edited, 'approve', { revision: 1 }), { code: 'stale_proposal' });
  const s = simulateApprovedChange(edited);
  await assert.rejects(executeApprovedChange(options(s)), { code: 'approval_required' });
  assert.equal(edited.proposal.differenceCents, 188000);
  assert.equal(decided(edited, 'approve').approval.revision, 2);
});

test('fluxo fictício completo com auditoria e entrega única sob concorrência', async () => {
  const s = simulateApprovedChange(approve());
  const parallel = await Promise.allSettled([
    executeApprovedChange(options(s)), executeApprovedChange(options(s)),
  ]);
  assert.deepEqual(parallel.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
  assert.equal(s.row.status, 'completed');
  assert.deepEqual(s.calls, ['document', 'delivery']);
  assert.deepEqual(s.row.history.map(({ type }) => type),
    ['submitted', 'approved', 'execution_claimed', 'document_verified', 'delivered']);
});

test('expiração, pagamento ou versão alterados bloqueiam antes do documento', async () => {
  const s = simulateApprovedChange(approve());
  await assert.rejects(executeApprovedChange(options(s, { clock: () => s.row.expiresAt })), { code: 'approval_required' });
  for (const change of [{ version: 3 }, { paymentVersion: 'novo-pagamento' }, { recipientRef: 'outro' }]) {
    const t = simulateApprovedChange(approve());
    t.native.readVerified = async () => ({ ...exampleContract, ...change });
    await assert.rejects(executeApprovedChange(options(t)), { code: 'contract_changed' });
    assert.deepEqual(t.calls, []);
    assert.equal(t.row.status, 'review_required');
  }
});

test('recibo inválido de documento bloqueia envio e falha ambígua de entrega não repete envio', async () => {
  const s = simulateApprovedChange(approve());
  s.native.verifyRevision = async () => null;
  await assert.rejects(executeApprovedChange(options(s)), { code: 'invalid_revision_receipt' });
  assert.deepEqual(s.calls, ['document']);

  const t = simulateApprovedChange(approve());
  t.delivery.sendRevision = async () => {
    t.calls.push('delivery');
    throw new Error('timeout');
  };
  await assert.rejects(executeApprovedChange(options(t)), /timeout/);
  assert.equal(t.row.history.at(-1).phase, 'delivery');
  await assert.rejects(executeApprovedChange(options(t)), { code: 'approval_required' });
  assert.deepEqual(t.calls, ['document', 'delivery']);
});

test('persistência SQLite com deduplicação, escopo de workspace e compare-and-swap', async () => {
  const db = d1(), store = contractChangeStore(db, 'workspace-ficticio');
  const row = await store.insert(start(), 'inbound-ficticio-1');
  assert.deepEqual(await store.insert({ ...start(), id: 'outro-id' }, 'inbound-ficticio-1'), row);
  assert.equal(await contractChangeStore(db, 'outro-workspace').get(row.id), null);
  const approved = decided(row, 'approve');
  assert.equal((await store.replace(row, approved, now)).status, 'approved');
  assert.equal(await store.replace(row, decided(row, 'reject'), now), null);
  const claims = await Promise.all([store.claim(approved, now), store.claim(approved, now)]);
  assert.equal(claims.filter(Boolean).length, 1);
});

test('entrada MCP resolve vínculo por chamada autenticada e só retorna valores comerciais', async () => {
  const db = d1(), store = contractChangeStore(db, 'workspace-ficticio');
  const messageRef = 'f'.repeat(32);
  const intake = createContractChangeIntake({
    resolveAuthorizedTurn: async (ref, principal) => ({
      verified: principal === 'oauth-ficticio', workspaceId: 'workspace-ficticio',
      contractId: exampleContract.id, recipientRef: exampleContract.recipientRef,
      eventId: exampleContract.eventId, messageRef: ref,
    }),
    readContract: async () => exampleContract,
    officialPricing: async () => ({ ...prices, internalCostCents: 9900 }),
    policyActive: async (key) => key === 'contract_update_owner_approval_v1',
    storeFor: () => store,
    nextId: () => 'id-ficticio-1', clock: () => now,
  });
  const args = { ...exampleRequest, message_ref: messageRef };
  const unauthorized = await handleContractChangeTool({ authorizedPrincipal: 'outro', args, intake });
  assert.equal(unauthorized.isError, true);
  assert.equal((await store.list()).length, 0);
  const result = await handleContractChangeTool({ authorizedPrincipal: 'oauth-ficticio', args, intake });
  assert.equal(result.structuredContent.status, 'owner_review_pending');
  assert.deepEqual(Object.keys(result.structuredContent), ['status', 'items', 'differenceCents', 'updatedTotalCents']);
  assert.equal((await store.list())[0].status, 'pending');
});

test('projeção nativa altera horas, total e som e conserva demais serviços', () => {
  const precontract = { service_specs: [
    { id: 'ceremony', kind: 'ceremony', label: 'Cerimônia', formation: 'Trio', roles: ['Voz', 'Piano', 'Violino'] },
    { id: 'other', kind: 'other', label: 'Serviço original', notes: 'Condição anterior' },
  ] };
  const original = structuredClone(precontract);
  const proposal = previewChange({ ...exampleRequest, includeSound: true,
    reception: { ...exampleRequest.reception, hours: 2 } });
  const changes = naraNativeRevisionChanges(precontract, proposal);
  assert.equal(changes.agreed_amount, proposal.updatedTotalCents / 100);
  assert.equal(changes.has_sound, true);
  assert.equal(changes.service_specs[1].notes, 'Condição anterior');
  assert.equal(changes.service_specs[2].duration_minutes, 120);
  assert.deepEqual(changes.service_specs[2].roles, ['Voz', 'Piano', 'Violino', 'Saxofone']);
  assert.deepEqual(precontract, original);
});
