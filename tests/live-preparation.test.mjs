import test from 'node:test';
import assert from 'node:assert/strict';
import {readMusicFile,suggestTrack,preparationStats,prepareBatch} from '../lib/live/preparation.mjs';
import {songKey} from '../lib/live/session.mjs';
import {makeMusicIndex,materialKeys} from '../lib/live/material-memory.mjs';
const tracks=[{id:'a',title:'A Bênção',artist:'Artista',videoId:'abcdefghijk',key:'G'},{id:'b',title:'Outra',artist:'Outro',videoId:'12345678901'}];
test('JSON carries lyrics and chords with video identity',()=>{
 const rows=readMusicFile('songs.json',JSON.stringify([{title:'A Bênção',artist:'Artista',videoId:'abcdefghijk',lyrics:'L',chords:'C'}]));
 assert.equal(rows.length,2);
 assert.equal(suggestTrack(rows[0],tracks),'a');
 assert.equal(rows[1].kind,'chords');
});
test('TXT, LRC and ChordPro read authorized local content',()=>{
 assert.equal(readMusicFile('A Bencao - Artista.txt','L')[0].title,'A Bencao');
 assert.equal(readMusicFile('Outra.lrc','[00:01.00]line\n[00:02.00]next')[0].body,'line\nnext');
 assert.equal(readMusicFile('x.cho','{title: A Bênção}\n{artist: Artista}\n[G]texto')[0].body,'[G]texto');
 assert.equal(suggestTrack(readMusicFile('A Bencao - Artista.txt','L')[0],tracks),'a');
});
test('unknown or ambiguous titles remain unassigned',()=>{
 const ambiguous=[...tracks,{id:'c',title:'A Bênção',artist:'Segundo',videoId:'33333333333'}];
 assert.equal(suggestTrack({title:'A Bênção'},ambiguous),null);
 assert.equal(suggestTrack({title:'A Bênção',artist:'Artista'},ambiguous),'a');
 assert.equal(suggestTrack({title:'A Bênção',videoId:'44444444444'},tracks),null);
});
test('readiness counts existing saved materials without duplicate occurrences',()=>{
 const result=preparationStats([...tracks,{...tracks[0],id:'repeat'}],{[songKey(tracks[0])]:{lyrics:'L'}});
 assert.deepEqual(result,{total:2,lyrics:1,chords:0,keys:2});
});
test('batch uses canonical keys and rejects conflicting duplicate versions',()=>{
 const index=makeMusicIndex([{song_id:'s',title:'A Bênção',artist:'Artista',youtube_id:'abcdefghijk'}],[]);
 const items=[{trackId:'a',kind:'lyrics',body:'L'},{trackId:'a',kind:'lyrics',body:'L'}];
 assert.equal(prepareBatch(items,tracks,index,materialKeys).length,1);
 assert.equal(prepareBatch(items,tracks,index,materialKeys)[0].song_key,'song:s');
 assert.throws(()=>prepareBatch([...items,{trackId:'a',kind:'lyrics',body:'different'}],tracks,index,materialKeys));
 assert.throws(()=>prepareBatch([{trackId:'x',kind:'lyrics',body:'L'}],tracks,index,materialKeys));
});
