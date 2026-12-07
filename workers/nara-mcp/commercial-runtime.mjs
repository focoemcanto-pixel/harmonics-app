// Deterministic commercial helpers. No inferred tariffs, discounts, availability or event identity.
const keys = ['base_cents','reception_cents','sound_cents','transport_cents'];
export function calculateQuote(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).sort().join(',') !== keys.slice().sort().join(',') ||
      keys.some(k => !Number.isSafeInteger(input[k]) || input[k] < 0 || input[k] > 10000000) ||
      input.base_cents === 0) throw new Error('invalid_quote_components');
  const total_cents = keys.reduce((sum,k) => sum + input[k],0);
  if(total_cents > 10000000) throw new Error('invalid_quote_total');
  const signal_cents = Math.round(total_cents/2);
  return {total_cents,signal_cents,balance_cents:total_cents-signal_cents,verified_tariff:false,availability_confirmed:false};
}
// Retain every actual reply and current message. Only omit byte-equivalent historical
// message objects with the same explicit stable ID that occur in a later snapshot.
export function compactHistory(history, current) {
  const seen = new Map();
  const mark = message => {
    const id = message?.id ?? message?.message_id;
    if (typeof id !== 'string' || !id || typeof message?.role !== 'string') return false;
    const key = JSON.stringify([message.role,id]);
    const serialized = JSON.stringify(message);
    const prior = seen.get(key);
    if (!prior) seen.set(key,new Set([serialized]));
    else if (prior.has(serialized)) return true;
    else prior.add(serialized);
    return false;
  };
  if (Array.isArray(current)) for (const message of current) mark(message);
  let duplicates_removed=0;
  const compacted=history.slice().reverse().map(turn=>{
    if (!Array.isArray(turn.messages)) return turn;
    const messages=turn.messages.slice().reverse().filter(message=>{
      if (mark(message)) { duplicates_removed++; return false; }
      return true;
    }).reverse();
    return {...turn,messages};
  }).reverse();
  return {history:compacted,duplicates_removed};
}
