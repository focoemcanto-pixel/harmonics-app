import test from 'node:test';
import assert from 'node:assert/strict';
import {songKey} from '../lib/live/session.mjs';
import {makeMusicIndex,materialKeys,collectMaterials} from '../lib/live/material-memory.mjs';
const entries=[{song_id:'a',title:'A Bênção',artist:'Cantor A',youtube_id:'abcdefghijk'},{song_id:'b',title:'Outra Música',artist:'Cantor B',youtube_id:'mnopqrstuvw'}];
const index=makeMusicIndex(entries,[{song_id:'a',youtube_id:'12345678901'}]);
test('same song selected with alternate known reference retrieves legacy lyrics',()=>{
 const t={title:'A Bênção',videoId:'12345678901'};
 const r=collectMaterials([t],index,[{song_key:'yt:abcdefghijk',kind:'lyrics',body:'material'}]);
 assert.equal(r[songKey(t)].lyrics,'material');
 assert.equal(materialKeys(t,index).canonical,'song:a');
});
test('new live song by normalized title retrieves canonical lyrics and chords',()=>{
 const t={title:'  A BENÇÃO  '};
 const rows=[{song_key:'song:a',kind:'lyrics',body:'L'},{song_key:'song:a',kind:'chords',body:'C'}];
 assert.deepEqual(collectMaterials([t],index,rows)[songKey(t)],{lyrics:'L',chords:'C'});
});
test('canonical edit wins over old saved versions',()=>{
 const t={title:'A Bênção',videoId:'abcdefghijk'};
 const rows=[{song_key:'yt:abcdefghijk',kind:'lyrics',body:'old'},{song_key:'song:a',kind:'lyrics',body:'new'}];
 assert.equal(collectMaterials([t],index,rows)[songKey(t)].lyrics,'new');
});
test('ambiguous names and unknown video do not silently pick another song',()=>{
 const ambiguous=makeMusicIndex([...entries,{song_id:'c',title:'A Bênção',artist:'Outro',youtube_id:'11111111111'}],[]);
 const t={title:'A Bênção'};
 assert.equal(materialKeys(t,ambiguous).canonical,songKey(t));
 assert.equal(materialKeys({...t,artist:'Cantor A'},ambiguous).canonical,'song:a');
 const unknown={...t,videoId:'22222222222'};
 assert.equal(materialKeys(unknown,index).canonical,'yt:22222222222');
});
test('legacy materials outside catalog still work without migration',()=>{
 const t={title:'Nova música',artist:'Artista'};
 assert.equal(collectMaterials([t],index,[{song_key:songKey(t),kind:'chords',body:'C'}])[songKey(t)].chords,'C');
});

test('new songs outside catalog reuse exact title and artist across references',()=>{
 const t={title:'Nova música',artist:'Artista',videoId:'33333333333'};
 const manual={title:'Nova musica',artist:'ARTISTA'};
 assert.equal(materialKeys(t,index).canonical,materialKeys(manual,index).canonical);
 assert.equal(collectMaterials([t],index,[{song_key:materialKeys(manual,index).canonical,kind:'lyrics',body:'L'}])[songKey(t)].lyrics,'L');
});
