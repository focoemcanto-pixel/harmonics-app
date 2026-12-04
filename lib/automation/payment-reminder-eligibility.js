import { isConfirmedPayment } from '../finance/event-finance.js';

// Database numeric values are in BRL (not localized display strings).
function cents(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.round(n * 100)) : 0;
}

export function paymentReminderPending(event, payments = [], sheets = [], ledger = []) {
  const belongs = row => row.event_id === event.id && row.workspace_id === event.workspace_id;
  const sheet = sheets.find(belongs);
  const contract = Number(sheet?.contract_cents) > 0
    ? Number(sheet.contract_cents)
    : cents(event.agreed_amount);
  // Unknown contract amounts require review, not an automated payment demand.
  if (contract <= 0) return false;
  const confirmed = payments.filter(belongs).reduce((sum, p) =>
    sum + (isConfirmedPayment(p.status) ? cents(p.amount) : 0), 0);
  const entries = ledger.filter(belongs);
  const reversed = new Set(entries.filter(l => l.kind === 'reversal').map(l => l.reverses_id));
  const received = entries.reduce((sum, l) =>
    sum + (l.kind === 'receipt' && !reversed.has(l.id) ? Math.max(0, Number(l.amount_cents) || 0) : 0), 0);
  // Portal payments can also be mirrored in the operational ledger. Never add
  // the two totals blindly (that could incorrectly mark a partial payment paid).
  return Math.max(confirmed, received) < contract;
}
