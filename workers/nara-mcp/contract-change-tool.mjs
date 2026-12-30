import { ContractChangeError } from '../../lib/ai/commercial/contract-changes.mjs';

const textProperty = { type: 'string', minLength: 1, maxLength: 100 };
const musician = { musician: textProperty, role: textProperty };
const inclusions = {
  type: 'array', maxItems: 20, items: {
    type: 'object', properties: musician, required: ['musician', 'role'], additionalProperties: false,
  },
};
const substitutions = {
  type: 'array', maxItems: 20, items: {
    type: 'object', properties: { ...musician, slot: textProperty },
    required: ['slot', 'musician', 'role'], additionalProperties: false,
  },
};

export const contractChangeTool = {
  name: 'request_contract_change',
  description: 'Prepare owner review for a change to the signed contract linked to this inbound turn. '
    + 'This only creates a pending request. Confirm the requested musicians, services and duration first.',
  inputSchema: {
    type: 'object', required: ['message_ref', 'reason'], additionalProperties: false,
    properties: {
      message_ref: { type: 'string', pattern: '^[a-f0-9]{32}$' },
      reason: { type: 'string', minLength: 1, maxLength: 1200 },
      includeSound: { type: 'boolean' },
      reception: {
        type: 'object', required: ['hours', 'substitutions', 'inclusions'], additionalProperties: false,
        properties: { hours: { type: 'integer', enum: [1, 2] }, substitutions, inclusions },
      },
    },
  },
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
};

export async function handleContractChangeTool({ authorizedPrincipal, args, intake }) {
  // The active MCP dispatch passes its OAuth principal and inbound turn receipts.
  // No owner approval, document or delivery tool is exposed to the Nara model.
  const { message_ref: messageRef, reason, includeSound, reception } = args ?? {};
  let value, isError = false;
  try {
    if (!authorizedPrincipal || !/^[a-f0-9]{32}$/.test(messageRef ?? '') || !intake) {
      throw new ContractChangeError('contract_link_unverified');
    }
    value = await intake({ messageRef, request: { reason, includeSound, reception }, principal: authorizedPrincipal });
  } catch {
    isError = true;
    value = { status: 'human_review_required' };
  }
  return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value, isError };
}
