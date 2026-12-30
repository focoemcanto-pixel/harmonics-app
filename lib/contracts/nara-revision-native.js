import { revisionContext, prepareRevision, lookupRevision } from './revisions';
import { naraNativeRevisionChanges } from './nara-revision-changes.mjs';

export function naraNativeRevisionAdapter({ supabase, workspaceId, readVerified, commitApprovedRevision, publicOrigin }) {
  const origin = new URL(publicOrigin);
  if (origin.protocol !== 'https:' || origin.origin !== publicOrigin) throw new Error('invalid_public_origin');
  return {
    readVerified,
    async publishRevision({ operationId, approval, proposal }) {
      const { contract, precontract } = await revisionContext(supabase, proposal.contractId, workspaceId);
      if (contract.status !== 'signed' || contract.updated_at !== proposal.contractUpdatedAt) {
        throw new Error('contract_changed');
      }
      const prepared = await prepareRevision({
        supabase, contract, precontract, changes: naraNativeRevisionChanges(precontract, proposal),
      });
      if (prepared.sourceMode === 'legacy_rendered' || !prepared.changes.length) {
        throw new Error('contract_document_needs_manual_review');
      }
      // The commit adapter must atomically verify the approved operation and
      // expected contract version and call the native create_contract_revision RPC.
      // A generic admin route or an unguarded RPC fallback is intentionally absent.
      return commitApprovedRevision({ operationId, approval, proposal, prepared, workspaceId });
    },
    async verifyRevision({ receipt, operationId, proposal }) {
      if (receipt?.operationId !== operationId || !/^[a-f0-9]{32}$/i.test(receipt.publicToken ?? '')) return null;
      const revision = await lookupRevision(supabase, receipt.publicToken);
      if (!revision || revision.id !== receipt.revisionId || revision.workspace_id !== workspaceId
        || revision.contract_id !== proposal.contractId || revision.base_version !== proposal.contractVersion
        || revision.status !== 'pending' || !revision.preview_html
        || Math.round(Number(revision.snapshot?.agreed_amount) * 100) !== proposal.updatedTotalCents) return null;
      return {
        link: new URL('/contrato/revisao/' + receipt.publicToken, origin).href,
        documentRef: revision.id, recipientRef: proposal.recipientRef,
      };
    },
  };
}
