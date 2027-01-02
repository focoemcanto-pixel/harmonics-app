import { revisionContext, prepareRevision } from '@/lib/contracts/revisions';
import { getServiceSpecs } from '@/lib/contracts/service-specs.mjs';
import { calculateEventFinance } from '@/lib/finance/event-finance';
import { nativeChanges } from './contract-input.mjs';

const money = (value) => Math.round(Number(value ?? 0) * 100);
const sourceFields = 'id,event_id,precontract_id,client_name,event_date,status,signed_at';
const revisionFields = 'id,version,base_version,status,created_at,signed_at,financial_review_required';
const paymentFields = 'id,event_id,contract_id,precontract_id,amount,status,payment_method,payment_date,due_date,updated_at';
const maxMatches = 20;

function records(result) {
  if (result.error) throw result.error;
  return result.data ?? [];
}

export async function findContracts(db, workspaceId, { client_name, event_date, event_id }) {
  let query = db.from('contracts').select(sourceFields).eq('workspace_id', workspaceId);
  if (client_name) query = query.ilike('client_name', `%${client_name.trim().replace(/[\\%_]/g, '\\$&')}%`);
  if (event_date) query = query.eq('event_date', event_date);
  if (event_id) query = query.eq('event_id', event_id);
  const contracts = records(await query.order('event_date').order('id').limit(maxMatches + 1));
  return { ok: true, contracts: contracts.slice(0, maxMatches), refine_search: contracts.length > maxMatches };
}

async function readContext(db, contractId, workspaceId) {
  try {
    return await revisionContext(db, contractId, workspaceId);
  } catch (error) {
    if (error.code === 'PGRST116') return null;
    throw error;
  }
}

async function readPayments(db, workspaceId, { contract, precontract }) {
  const links = [`contract_id.eq.${contract.id}`, `precontract_id.eq.${precontract.id}`];
  const eventId = contract.event_id ?? precontract.event_id;
  if (eventId) links.push(`event_id.eq.${eventId}`);
  const rows = [];
  for (let start = 0; ; start += 250) {
    const page = records(await db.from('payments').select(paymentFields)
      .eq('workspace_id', workspaceId).or(links.join(',')).order('id').range(start, start + 249));
    // A shared event may have payments explicitly allocated to another contract.
    rows.push(...page.filter((entry) => (!entry.contract_id || entry.contract_id === contract.id)
      && (!entry.precontract_id || entry.precontract_id === precontract.id)));
    if (page.length < 250) return rows;
  }
}

function projection(precontract, payments) {
  const summary = calculateEventFinance({
    agreedAmount: Number(precontract.agreed_amount),
    payments: payments.map((p) => ({ amount: Number(p.amount), status: p.status })),
  });
  return {
    event_date: precontract.event_date,
    event_time: precontract.event_time,
    location_name: precontract.location_name,
    location_address: precontract.location_address,
    services: getServiceSpecs(precontract).map(({ price_amount, ...service }) =>
      price_amount == null ? service : { ...service, price_cents: money(price_amount) }),
    has_sound: precontract.has_sound,
    has_transport: precontract.has_transport,
    total_cents: money(summary.agreedAmount),
    confirmed_payments_cents: money(summary.paidAmount),
    balance_cents: money(summary.openAmount),
    excess_payment_cents: Math.max(0, money(summary.paidAmount) - money(summary.agreedAmount)),
    payment_conditions: {
      method: precontract.payment_method,
      signal_cents: money(precontract.signal_amount),
      signal_due_date: precontract.signal_due_date,
      balance_due_date: precontract.balance_due_date,
      card_due_date: precontract.card_due_date,
      card_payment: precontract.payment_card,
    },
  };
}

export async function getContract(db, workspaceId, { contract_id }) {
  const context = await readContext(db, contract_id, workspaceId);
  if (!context) return { ok: false, code: 'CONTRACT_NOT_FOUND' };
  const { contract, precontract } = context;
  const [history, payments] = await Promise.all([
    db.from('contract_revisions').select(revisionFields).eq('workspace_id', workspaceId)
      .eq('contract_id', contract.id).order('version', { ascending: false }),
    readPayments(db, workspaceId, context),
  ]);
  const revisions = records(history);
  const current = revisions.find((row) => row.status === 'signed');
  return {
    ok: true,
    contract: {
      id: contract.id,
      event_id: contract.event_id,
      client_name: precontract.client_name ?? contract.client_name,
      status: contract.status,
      signed_at: contract.signed_at,
      updated_at: contract.updated_at,
      current_signed_version: current?.version ?? (contract.status === 'signed' ? 1 : null),
      signed_document_available: Boolean(contract.pdf_url || contract.signed_html),
      ...projection(precontract, payments),
    },
    payments: payments.map(({ id, amount, status, payment_method, payment_date, due_date }) =>
      ({ id, amount_cents: money(amount), status, payment_method, payment_date, due_date })),
    revisions,
  };
}

export async function previewContract(db, workspaceId, { contract_id, changes }) {
  const context = await readContext(db, contract_id, workspaceId);
  if (!context) return { ok: false, code: 'CONTRACT_NOT_FOUND' };
  const { contract, precontract } = context;
  if (contract.status !== 'signed') return { ok: false, code: 'UNSIGNED_USE_PRECONTRACT_FLOW' };

  let prepared;
  try {
    prepared = await prepareRevision({
      supabase: db, contract, precontract, changes: nativeChanges(changes),
    });
  } catch (error) {
    if (typeof error?.code === 'string') throw error;
    return { ok: false, code: 'CONTRACT_PREVIEW_UNAVAILABLE' };
  }

  const payments = await readPayments(db, workspaceId, context);
  const before = projection(precontract, payments);
  const after = projection(prepared.snapshot, payments);
  return {
    ok: true,
    state: 'preview_only',
    contract_id: contract.id,
    base_updated_at: contract.updated_at,
    before,
    after,
    difference_cents: after.total_cents - before.total_cents,
    changes: prepared.changes,
    preview_html: prepared.html,
    review_legacy_clauses: prepared.sourceMode === 'legacy_rendered',
    finance_review_required: after.total_cents !== before.total_cents || after.excess_payment_cents > 0,
  };
}

export async function getRevisionStatus(db, workspaceId, { contract_id, revision_id }) {
  const response = await db.from('contract_revisions').select(revisionFields).eq('workspace_id', workspaceId)
    .eq('contract_id', contract_id).eq('id', revision_id).maybeSingle();
  if (response.error) throw response.error;
  if (!response.data) return { ok: false, code: 'REVISION_NOT_FOUND' };
  return { ok: true, revision: response.data };
}
