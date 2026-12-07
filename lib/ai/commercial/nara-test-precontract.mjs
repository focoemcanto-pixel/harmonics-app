// Narrow, test-only commercial projection. No workspace, token, URL or personal IDs from the model.
export const TEST_WORKSPACE = 'e794912e-ca98-4a26-8727-e6b8377bef07';
const formations = new Set(['Duo','Trio','Quarteto','Quinteto','Sexteto']);
const keys = ['client_name','event_date','event_time','location_name','formation','instruments','reception_hours','reception_formation','reception_instruments','has_sound','base_amount_cents','reception_amount_cents','sound_amount_cents','transport_amount_cents','total_cents','payment_method'];
export function parseTestFacts(input, today) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).sort().join(',') !== keys.slice().sort().join(',')) throw Error('invalid_facts');
  const str = (v,max=160) => typeof v === 'string' && v.trim() && v.length <= max && !/[\u0000-\u001f<>]/.test(v);
  const iso = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v+'T00:00:00Z').toISOString().slice(0,10) === v;
  if (!iso(input.event_date) || input.event_date < today || !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.event_time) || !str(input.client_name) || !str(input.location_name) || !str(input.instruments) || !formations.has(input.formation)) throw Error('invalid_facts');
  if (!Number.isInteger(input.reception_hours) || input.reception_hours < 0 || input.reception_hours > 3 || (input.reception_hours > 0 ? !formations.has(input.reception_formation) || !str(input.reception_instruments) : input.reception_formation !== null || input.reception_instruments !== null)) throw Error('invalid_reception');
  if (typeof input.has_sound !== 'boolean' || input.payment_method !== 'pix') throw Error('unsupported_test_payment');
  const cents = ['base_amount_cents','reception_amount_cents','sound_amount_cents','transport_amount_cents','total_cents'];
  if (cents.some(k => !Number.isSafeInteger(input[k]) || input[k]<0 || input[k]>10000000) || input.total_cents<=0 || input.base_amount_cents<=0 || input.base_amount_cents+input.reception_amount_cents+input.sound_amount_cents+input.transport_amount_cents!==input.total_cents || (!input.reception_hours && input.reception_amount_cents!==0) || (!input.has_sound && input.sound_amount_cents!==0)) throw Error('invalid_amounts');
  return Object.fromEntries(keys.map(k=>[k,typeof input[k]==='string'?input[k].trim():input[k]]));
}
export function acceptedClosing(messages, earlier = []) {
  // Require affirmative closing in the present turn, or an explicit payment
  // decision following an affirmative closing in this same authorized history.
  const normalize = rows => rows.filter(x=>x?.role==='customer').map(x=>String(x.text||'')).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const explicit = /\b(vamos fechar|vou fechar|quero fechar|decidimos fechar|podemos fechar|vamos contratar|quero contratar|pode (gerar|fazer|mandar|enviar)( o)? (pre[ -]?contrato|contrato|link)|manda( o)? link|fechado)\b/;
  const optout = /\b(nao (vamos|vou|quero|decidimos|podemos) (mais )?(fechar|contratar)|nao (pode|manda|mande|envie|gere|faca)|desisti|desistimos|cancele|cancelar|trocar|mudar|alterar|outra formacao|outro valor)\b/;
  const conditional = /\b(se (tiver|conseguir|der|puder)|talvez|vou pensar|vou verificar|ainda nao decidimos)\b/;
  const last = normalize(messages);
  if(optout.test(last)||conditional.test(last))return false;
  if(explicit.test(last))return true;
  if(!/\b(vamos pagar por pix|vou pagar por pix|pagamento (sera|vai ser) por pix)\b/.test(last))return false;
  for(const row of earlier.slice().reverse()){
    const text=normalize(row.messages||[]);
    if(optout.test(text))return false;
    if(explicit.test(text)&&!conditional.test(text))return true;
  }
  return false;
}
export function plusDays(iso, offset) { const d = new Date(iso+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+offset); return d.toISOString().slice(0,10); }
export function toNativeFields(f) {
  const amount = f.total_cents / 100, signal = Math.round(f.total_cents/2)/100;
  return {
    client_name: f.client_name, event_type:'Casamento', event_date:f.event_date,event_time:f.event_time,
    location_name:f.location_name,formation:f.formation,instruments:f.instruments,
    reception_hours:f.reception_hours,reception_formation:f.reception_formation,reception_instruments:f.reception_instruments,
    has_sound:f.has_sound,has_transport:f.transport_amount_cents>0,
    base_amount:f.base_amount_cents/100,add_reception:f.reception_amount_cents/100,add_sound:f.sound_amount_cents/100,add_transport:f.transport_amount_cents/100,agreed_amount:amount,
    signal_amount:signal,remaining_amount:(f.total_cents-Math.round(f.total_cents/2))/100,payment_method:'pix',payment_card:false,
    signal_due_date:plusDays(f.event_date,-15),balance_due_date:plusDays(f.event_date,-2),
    notes:'HOMOLOGAÇÃO NARA — somente teste; sem reserva ou cobrança real.',status:'link_generated'
  };
}
