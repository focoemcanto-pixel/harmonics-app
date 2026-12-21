import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTracks,transition,timing,songKey,trackReference} from '../lib/live/session.mjs';
const start='2026-12-05T19:22:00.000Z', end='2026-12-05T20:10:32.000Z', actor='user';
const make=()=>({status:'ready',version:0,tracks:[{id:'a',title:'A'},{id:'b',title:'B'},{id:'c',title:'C'}],current_track_id:'a',scheduled_at:'2026-12-05T19:00:00.000Z',audit_log:[]});
test('start and stop share actual server timestamps, no contracted duration',()=>{
 const original=make();const live={...original,...transition(original,{action:'start'},actor,start,'unused')};
 assert.equal(live.status,'live');assert.equal(live.started_at,start);assert.deepEqual(timing(live,Date.parse(end)),{seconds:2912,delay:22});
 const done={...live,...transition(live,{action:'finish'},actor,end,'unused')};
 assert.deepEqual(timing(done,Date.parse(end)+3600000),{seconds:2912,delay:22});
 assert.throws(()=>transition(done,{action:'start'},actor,end,'x'));
 assert.throws(()=>transition(live,{action:'start'},actor,end,'x'));
});
test('reorder and add preserve source snapshot and current identity',()=>{
 const s=make(), move=transition(s,{action:'move',trackId:'a',direction:1},actor,start,'x');
 assert.deepEqual(move.tracks.map(t=>t.id),['b','a','c']);assert.equal(move.current_track_id,'a');
 assert.deepEqual(s.tracks.map(t=>t.id),['a','b','c']);
 const add=transition({...s,...move},{action:'add',title:'Extra',artist:'Artist',moment:'Homenagem'},actor,start,'new');
 assert.deepEqual(add.tracks.map(t=>t.id),['b','a','new','c']);assert.equal(add.tracks[2].source,'live');assert.equal(add.audit_log.length,2);
});
test('reject invalid moves, missing selection and empty additions',()=>{
 const s=make();assert.throws(()=>transition(s,{action:'move',trackId:'a',direction:-1},actor,start,'x'));
 assert.throws(()=>transition(s,{action:'select',trackId:'missing'},actor,start,'x'));
 assert.throws(()=>transition(s,{action:'add',title:'  '},actor,start,'x'));
 assert.throws(()=>transition(s,{action:'finish'},actor,start,'x'));
});
test('track ordering and reusable material identity',()=>{
 const rows=[{id:'b',song_name:'B',section:'saida',item_order:1},{id:'a',song_name:'A',section:'cortejo',item_order:2},{id:'none',song_name:'',section:'cortejo'}];
 assert.deepEqual(buildTracks(rows).map(t=>t.id),['a','b']);
 assert.equal(songKey({title:'A Bênção',artist:'Aline Barros'}),songKey({title:'A bencao',artist:'ALINE BARROS'}));
 assert.notEqual(songKey({title:'A Bênção',artist:'Aline Barros'}),songKey({title:'A Bênção',artist:'Outro'}));
});

test('start selects first in current order regardless of last preview',()=>{
 const s={...make(),current_track_id:'c',tracks:[{id:'b'},{id:'a'},{id:'c'}]};
 const p=transition(s,{action:'start'},actor,start,'x');assert.equal(p.current_track_id,'b');assert.deepEqual(p.tracks.map(t=>t.id),['b','a','c']);
 assert.equal(transition({...s,tracks:[]},{action:'start'},actor,start,'x').current_track_id,null);
});
test('exact video reference and safe fallback',()=>{
 assert.equal(trackReference({reference:'https://youtu.be/abcdefghijk'}),'https://youtu.be/abcdefghijk');
 assert.equal(trackReference({videoId:'abcdefghijk'}),'https://www.youtube.com/watch?v=abcdefghijk');
 assert.equal(trackReference({reference:'javascript:alert(1)'}),'');
});
