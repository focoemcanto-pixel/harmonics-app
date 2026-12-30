import { decideChange, executeApprovedChange } from './contract-change-approval.mjs';
import { ContractChangeError, prepareContractChange } from './contract-changes.mjs';

export function contractChangeOwnerService({
  identifyOwner, policyActive, storeFor, nativeFor, deliveryFor, officialPricingFor, clock = Date.now,
}) {
  async function context(request) {
    const owner = await identifyOwner(request);
    if (owner?.role !== 'owner' || owner.verified !== true || !owner.id || !owner.workspaceId) {
      throw new ContractChangeError('owner_required');
    }
    if (!(await policyActive('contract_update_owner_approval_v1'))) throw new ContractChangeError('policy_unavailable');
    return { owner, store: storeFor(owner.workspaceId) };
  }
  return {
    async list(request) {
      return (await context(request)).store.list();
    },
    async decide(request, { id, revision, action, edit }) {
      const { owner, store } = await context(request);
      const row = await store.get(id);
      if (!row) throw new ContractChangeError('request_unavailable');
      let proposal;
      if (action === 'edit') {
        const current = await nativeFor(owner.workspaceId).readVerified(row.proposal.contractId, row.proposal.recipientRef);
        if (current?.id !== row.proposal.contractId || current.eventId !== row.proposal.eventId
          || current.recipientRef !== row.proposal.recipientRef) throw new ContractChangeError('contract_link_unverified');
        proposal = prepareContractChange(current, edit, await officialPricingFor(owner.workspaceId)(current, edit));
      }
      const now = clock();
      const next = decideChange(row, { action, owner, revision, now, proposal });
      const saved = await store.replace(row, next, now);
      if (!saved) throw new ContractChangeError('stale_proposal');
      return saved;
    },
    async execute(request, { id, revision }) {
      const { owner, store } = await context(request);
      return executeApprovedChange({
        store, native: nativeFor(owner.workspaceId), delivery: deliveryFor(owner.workspaceId), id, revision, clock,
      });
    },
  };
}
