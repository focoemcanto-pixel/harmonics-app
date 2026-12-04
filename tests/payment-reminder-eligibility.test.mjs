import test from 'node:test';
import assert from 'node:assert/strict';
import { paymentReminderPending } from '../lib/automation/payment-reminder-eligibility.js';

const event = {id:'e', workspace_id:'w', agreed_amount:'2550.00', open_amount:0};
const row = {event_id:'e',workspace_id:'w'};
const pay = (amount,status='confirmed') => ({...row,amount,status});
const receipt = (amount_cents,id='r') => ({...row,id,kind:'receipt',amount_cents});
test('Geraldo: zero cached balance and no actual payments remains pending',()=>assert.equal(paymentReminderPending(event),true));
test('confirmed full payment excludes event despite stale snapshot',()=>assert.equal(paymentReminderPending(event,[pay('2550.00','confirmado')]),false));
test('unapproved proof is not confirmed',()=>assert.equal(paymentReminderPending(event,[pay('2550.00','pending')]),true));
test('partial payment mirrored in ledger is not counted twice',()=>assert.equal(paymentReminderPending(event,[pay('1275.00')],[],[receipt(127500)]),true));
test('full receipt from operational ledger excludes event',()=>assert.equal(paymentReminderPending(event,[],[],[receipt(255000)]),false));
test('reversed receipt is not paid',()=>assert.equal(paymentReminderPending(event,[],[],[receipt(255000),{...row,id:'rev',kind:'reversal',reverses_id:'r',amount_cents:255000}]),true));
test('other workspace cannot settle event',()=>assert.equal(paymentReminderPending(event,[{...pay(2550),workspace_id:'other'}]),true));
test('official contract amount used when present',()=>assert.equal(paymentReminderPending(event,[],[{...row,contract_cents:200000}],[receipt(200000)]),false));
test('unknown contract amount requires manual review',()=>assert.equal(paymentReminderPending({...event,agreed_amount:0}),false));
