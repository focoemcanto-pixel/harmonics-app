import test from 'node:test';
import assert from 'node:assert/strict';
import {issueSourceReceipt,verifySourceReceipt,declaredProvenance,signingSecret} from '../lib/live/material-provenance.mjs';
const secret='test-only-secret-with-at-least-32-characters';
const scope={workspaceId:'w',eventId:'e',userId:'u',trackId:'t',kind:'lyrics'};
const candidate={trackId:'t',kind:'lyrics',body:'Synthetic lyrics',source:'Test source',rightsEvidence:'Test permission'};
const now=Date.UTC(2026,11,1,18);
test('signed receipt preserves source and detects edits',()=>{
 const receipt=issueSourceReceipt(candidate,scope,secret,now);
 const original=verifySourceReceipt(receipt,scope,secret,candidate.body,now+1);
 assert.equal(original.source,'Test source');
 assert.equal(original.edited_at_approval,false);
 assert.equal(verifySourceReceipt(receipt,scope,secret,'Edited',now+1).edited_at_approval,true);
});
test('scope, expiry, tampering and short secret are rejected',()=>{
 const receipt=issueSourceReceipt(candidate,scope,secret,now);
 assert.throws(()=>verifySourceReceipt(receipt,{...scope,eventId:'other'},secret,candidate.body,now));
 assert.throws(()=>verifySourceReceipt(receipt,{...scope,userId:'other'},secret,candidate.body,now));
 assert.throws(()=>verifySourceReceipt(receipt,scope,secret,candidate.body,now+86400001));
 assert.throws(()=>verifySourceReceipt(receipt.slice(0,-4)+'xxxx',scope,secret,candidate.body,now));
 assert.equal(signingSecret({LIVE_AUTHORIZED_CATALOG_SIGNING_SECRET:'short'}),null);
});
test('manual file import is marked declared rather than provider verified',()=>{
 assert.equal(declaredProvenance({source:'my-file.txt',body:'text'},'u',now).type,'user_declared');
});