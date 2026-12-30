import { openChange } from './contract-change-approval.mjs';
import { prepareContractChange } from './contract-changes.mjs';

export const exampleContract = Object.freeze({
  id: 'HX-FICTICIO-081', version: 2, updatedAt: 'fictional-2', eventId: 'evento-ficticio',
  clientName: 'Helena Exemplo', eventLabel: 'Casamento de teste · Espaço Horizonte',
  recipientRef: 'destinatario-ficticio', paymentVersion: 'pagamentos-ficticios-1',
  totalCents: 237000, confirmedPaidCents: 91000, hasSound: false,
  signed: true, verifiedClient: true, ceremonyFormation: 'Trio',
  ceremony: [
    { slot: '1', musician: 'Músico A', role: 'Voz' },
    { slot: '2', musician: 'Músico B', role: 'Piano' },
    { slot: '3', musician: 'Músico C', role: 'Violino' },
  ],
});

export const exampleRequest = {
  reason: 'Incluir música na recepção após a cerimônia, com saxofone.',
  reception: {
    hours: 1, substitutions: [],
    inclusions: [{ musician: 'Músico D', role: 'Saxofone' }],
  },
  includeSound: false,
};

const examplePrices = {
  approved: true, marginVerified: true, lineupVerified: true, formation: 'Trio',
  receptionCents: { 1: 73000, 2: 108000 }, sameSoundStructureVerified: true, soundCents: 80000,
};

export function previewChange(request) {
  return prepareContractChange(exampleContract, request, examplePrices);
}

export function newExampleChange(request, now = Date.now()) {
  return openChange({
    id: 'solicitacao-ficticia', proposal: previewChange(request), now,
    lifetimeMs: 24 * 60 * 60 * 1000,
  });
}

// The preview never calls network, production databases or delivery providers.
export function simulateApprovedChange(initial) {
  let row = structuredClone(initial);
  const calls = [];
  let document = null;
  return {
    id: row.id, revision: row.revision, calls,
    get row() { return row; },
    store: {
      get: async () => row,
      async claim(previous, now) {
        if (row !== previous || row.status !== 'approved' || row.expiresAt <= now) return null;
        row = { ...row, status: 'executing', history: [...row.history, { type: 'execution_claimed', at: now }] };
        return row;
      },
      async record(_claim, event) {
        row = { ...row, history: [...row.history, event] };
      },
      async finish(_claim, { status, ...event }) {
        row = { ...row, status, history: [...row.history, event] };
      },
    },
    native: {
      readVerified: async () => exampleContract,
      async publishRevision({ operationId, proposal }) {
        calls.push('document');
        document = { operationId, contractId: proposal.contractId, version: proposal.contractVersion + 1 };
        return document;
      },
      async verifyRevision({ receipt, operationId, proposal }) {
        if (receipt !== document || receipt.operationId !== operationId
          || receipt.contractId !== proposal.contractId) return null;
        return { documentRef: 'revisao-ficticia', link: 'simulation:revisao-ficticia',
          recipientRef: exampleContract.recipientRef };
      },
    },
    delivery: {
      async sendRevision({ operationId, recipientRef, link }) {
        if (operationId !== document?.operationId || recipientRef !== exampleContract.recipientRef
          || link !== 'simulation:revisao-ficticia') throw new Error('simulation_recipient_mismatch');
        calls.push('delivery');
        return { confirmed: true, reference: 'entrega-ficticia' };
      },
    },
  };
}
