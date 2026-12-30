import { ContractChangeError } from './contract-changes.mjs';

function requireThat(condition, code) {
  if (!condition) throw new ContractChangeError(code);
}

export function openChange({ id, proposal, now, lifetimeMs }) {
  requireThat(id && Number.isSafeInteger(now) && Number.isSafeInteger(lifetimeMs)
    && lifetimeMs > 0, 'invalid_request');
  return {
    id, revision: 1, proposal: structuredClone(proposal), status: 'pending',
    expiresAt: now + lifetimeMs, approval: null,
    history: [{ type: 'submitted', revision: 1, at: now }],
  };
}

export function decideChange(row, { action, owner, revision, now, proposal }) {
  requireThat(owner?.verified === true && owner?.role === 'owner' && owner?.id, 'owner_required');
  requireThat(row.revision === revision, 'stale_proposal');
  requireThat(row.expiresAt > now && ['pending', 'approved'].includes(row.status), 'request_unavailable');
  if (action === 'edit') {
    requireThat(proposal && proposal.contractId === row.proposal.contractId
      && proposal.eventId === row.proposal.eventId
      && proposal.recipientRef === row.proposal.recipientRef, 'contract_link_unverified');
    return {
      ...row, revision: revision + 1, proposal: structuredClone(proposal), status: 'pending', approval: null,
      history: [...row.history, { type: 'edited', revision: revision + 1, at: now, actor: owner.id }],
    };
  }
  requireThat(['approve', 'reject'].includes(action) && (row.status === 'pending' || action === 'reject'), 'invalid_decision');
  return {
    ...row,
    status: action === 'approve' ? 'approved' : 'rejected',
    approval: action === 'approve' ? { revision, actor: owner.id, at: now } : null,
    history: [...row.history, { type: action === 'approve' ? 'approved' : 'rejected', revision, at: now, actor: owner.id }],
  };
}

// All adapters are server-side. claim atomically compares status/revision/expiry and
// persists the new status; native publish and delivery must also be idempotent.
export async function executeApprovedChange({ store, native, delivery, id, revision, clock = Date.now }) {
  const row = await store.get(id);
  const now = clock();
  requireThat(row?.revision === revision && row.status === 'approved'
    && row.approval?.revision === revision && row.approval.actor && row.expiresAt > now, 'approval_required');
  const operationId = row.id + ':' + revision;
  const claim = await store.claim(row, now);
  requireThat(claim, 'approval_required');

  let phase = 'contract_check';
  try {
    const p = claim.proposal;
    const approvedAt = claim.approval.at;
    requireThat(claim.expiresAt > clock() && approvedAt <= clock(), 'request_unavailable');
    const current = await native.readVerified(p.contractId, p.recipientRef);
    requireThat(current?.verifiedClient === true && current.signed === true
      && current.id === p.contractId && current.version === p.contractVersion
      && current.updatedAt === p.contractUpdatedAt && current.paymentVersion === p.paymentVersion
      && current.eventId === p.eventId && current.recipientRef === p.recipientRef
      && current.totalCents === p.previousTotalCents
      && current.confirmedPaidCents === p.confirmedPaidCents, 'contract_changed');
    requireThat(claim.expiresAt > clock(), 'request_unavailable');

    phase = 'document';
    const receipt = await native.publishRevision({ operationId, proposal: p, approval: claim.approval });
    const verified = await native.verifyRevision({ receipt, operationId, proposal: p });
    requireThat(verified?.link && verified.recipientRef === p.recipientRef, 'invalid_revision_receipt');
    await store.record(claim, { type: 'document_verified', documentRef: verified.documentRef, at: clock() });
    requireThat(claim.expiresAt > clock(), 'request_unavailable');

    phase = 'delivery';
    const sent = await delivery.sendRevision({
      operationId, recipientRef: p.recipientRef, link: verified.link, documentRef: verified.documentRef,
    });
    requireThat(sent?.confirmed === true && sent.reference, 'delivery_unconfirmed');
    await store.finish(claim, { status: 'completed', type: 'delivered', receipt: sent.reference, at: clock() });
    return { status: 'completed' };
  } catch (error) {
    // An ambiguous transport or database failure cannot automatically resend.
    await store.finish(claim, { status: 'review_required', type: 'execution_failed', phase,
      code: error instanceof ContractChangeError ? error.code : 'operation_unconfirmed', at: clock() });
    throw error;
  }
}
