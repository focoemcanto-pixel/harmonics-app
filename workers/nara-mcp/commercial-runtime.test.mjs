import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateQuote,compactHistory} from './commercial-runtime.mjs';
test('integer cents, odd split, no implied quote approval',()=>{
  assert.deepEqual(calculateQuote({base_cents:100001,reception_cents:20000,sound_cents:0,transport_cents:5000}),{total_cents:125001,signal_cents:62501,balance_cents:62500,verified_tariff:false,availability_confirmed:false});
});
test('rejects invented shape, negative or fractional amounts and out of range totals',()=>{
  const base={base_cents:100,reception_cents:0,sound_cents:0,transport_cents:0};
  for(const patch of [{discount:1},{base_cents:0},{transport_cents:-1},{sound_cents:0.5},{base_cents:10000000,transport_cents:1}]) assert.throws(()=>calculateQuote({...base,...patch}));
});
test('deduplicates identical stable IDs but keeps current turn, conflicting versions, anonymous messages and replies',()=>{
 const a={id:'a',role:'customer',text:'Casamento em Salvador'};
 const b={id:'a',role:'customer',text:'Outro evento'};
 const c={role:'customer',text:'Oi'};
 const h=[{messages:[a,c],reply:'Primeiro orçamento'},{messages:[a,b,c],reply:'Outro orçamento'}];
 const result=compactHistory(h,[b]);
 assert.deepEqual(result,{history:[{messages:[c],reply:'Primeiro orçamento'},{messages:[a,c],reply:'Outro orçamento'}],duplicates_removed:2});
 assert.equal(h[0].messages.length,2);
});
test('identical words without IDs are not merged across turns',()=>{
 const m={role:'customer',text:'sim'};
 assert.equal(compactHistory([{messages:[m],reply:'ok'}],[m]).duplicates_removed,0);
});
