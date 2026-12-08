import test from 'node:test';
import assert from 'node:assert/strict';
import { acceptedClosing, parseTestFacts, toNativeFields } from '../../lib/ai/commercial/nara-test-precontract.mjs';

const msg=text=>[{role:'customer',text}];
const facts={client_name:'Casal de teste',event_date:'2026-12-16',event_time:'17:00',location_name:'Espaço de teste',city:'Cidade fictícia',formation:'Trio',instruments:'Voz, piano, violino',reception_hours:2,reception_formation:'Trio',reception_instruments:'Voz, piano, violino',has_sound:false,base_amount_cents:175000,reception_amount_cents:110000,sound_amount_cents:0,transport_amount_cents:0,total_cents:285000,payment_method:'pix'};

test('explicit close with a payment question does not reopen negotiation',()=>{
 assert.equal(acceptedClosing(msg('Decidimos fechar com vocês, no caso vc faz o contrato e eu não preciso pagar agora né?')),true);
 assert.equal(acceptedClosing(msg('Pode mandar o link')),true);
 assert.equal(acceptedClosing(msg('Não quero fechar')),false);
 assert.equal(acceptedClosing(msg('Vou pensar')),false);
 assert.equal(acceptedClosing(msg('Vamos pagar por pix')),false);
 assert.equal(acceptedClosing(msg('Vamos pagar por pix'),[{messages:msg('Quero fechar')}]),true);
 assert.equal(acceptedClosing(msg('Vamos pagar por pix'),[{messages:msg('Quero fechar')},{messages:msg('Não quero fechar')}]),false);
});
test('negations, conditions and questions never authorize a new link', () => {
 for (const text of [
  'Ainda não está fechado, vou conversar com minha família.',
  'Se a data estiver disponível, podemos fechar.',
  'Podemos fechar se a banda estiver disponível.',
  'Não está fechado.',
  'Podemos fechar?',
  'Quero fechar, desde que o valor baixe.',
 ]) assert.equal(acceptedClosing(msg(text)), false, text);
 assert.equal(acceptedClosing(msg('Vou pagar por Pix'), [
  { messages: msg('Quero fechar') },
  { messages: msg('Não está fechado') },
 ]), false);
});

test('native financial projection preserves terms even when initial date passed',()=>{
 const p=toNativeFields(parseTestFacts(facts,'2026-12-07'));
 assert.equal(p.agreed_amount,2850);
 assert.equal(p.signal_amount,1425);
 assert.equal(p.remaining_amount,1425);
 assert.equal(p.signal_due_date,'2026-12-01');
 assert.equal(p.balance_due_date,'2026-12-14');
 assert.equal(p.status,'link_generated');
 assert.equal(p.duration_min,undefined);
 assert.equal(p.client_email,undefined);
 assert.equal(toNativeFields(parseTestFacts({...facts, client_name:null},'2026-12-07')).client_name,null);
});
test('reject changed totals, past dates, injected workspace, malformed payment',()=>{
 for(const extra of [{total_cents:1},{workspace_id:'production'},{event_date:'2026-11-30'},{event_date:'2026-02-30'},{payment_method:'card'},{sound_amount_cents:10,total_cents:285010}]){
  assert.throws(()=>parseTestFacts({...facts,...extra},'2026-12-07'));
 }
});
