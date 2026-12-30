import { ContractChangeError, customerChangeQuote, prepareContractChange } from './contract-changes.mjs';
import { openChange } from './contract-change-approval.mjs';

export function createContractChangeIntake({ resolveAuthorizedTurn, readContract, officialPricing, policyActive, storeFor,
  nextId = () => crypto.randomUUID(), clock = Date.now }) {
  return async function requestContractChange({ messageRef, request, principal }) {
    if (!(await policyActive('contract_update_owner_approval_v1'))) {
      throw new ContractChangeError('policy_unavailable');
    }
    // This lookup must resolve a verified client link issuing from the authorized
    // inbound message. Contract, workspace and recipient are never MCP arguments.
    const turn = await resolveAuthorizedTurn(messageRef, principal);
    if (!turn?.verified || !turn.workspaceId || !turn.eventId || !turn.recipientRef
      || !turn.contractId || !turn.messageRef || turn.messageRef !== messageRef) {
      throw new ContractChangeError('contract_link_unverified');
    }
    const contract = await readContract(turn);
    if (contract?.id !== turn.contractId || contract.eventId !== turn.eventId
      || contract.recipientRef !== turn.recipientRef) throw new ContractChangeError('contract_link_unverified');
    const proposal = prepareContractChange(contract, request, await officialPricing(contract, request));
    const stored = await storeFor(turn.workspaceId).insert(openChange({
      id: nextId(), proposal, now: clock(), lifetimeMs: 24 * 60 * 60 * 1000,
    }), turn.messageRef);
    if (!stored || stored.proposal.contractId !== contract.id || stored.proposal.recipientRef !== turn.recipientRef
      || stored.status !== 'pending' || stored.expiresAt <= clock()) throw new ContractChangeError('request_unavailable');
    return { status: 'owner_review_pending', ...customerChangeQuote(stored.proposal) };
  };
}
