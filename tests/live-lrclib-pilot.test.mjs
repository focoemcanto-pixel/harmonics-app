import test from 'node:test';
import assert from 'node:assert/strict';
import {searchSignature,rankVersions,lookupVersions} from '../lib/live/lrclib-pilot.mjs';
const track={title:'Canção de teste',artist:'Artista de teste',durationSeconds:210};
const exact={id:1,trackName:track.title,artistName:track.artist,albumName:'Álbum',duration:210,hasPlainLyrics:true,plainLyrics:'must never leave the server'};
test('ranking compares title, artist and duration and strips lyrics payload',()=>{
 const rows=rankVersions(track,[{...exact,id:2,artistName:'Outro'},{...exact,id:3,duration:300},exact]);
 assert.equal(rows[0].id,1);
 assert.equal(rows[0].match,'title_artist');
 assert.equal(rows.find(x=>x.id===3).match,'review');
 assert.equal('plainLyrics' in rows[0],false);
});
test('live and cover references stay uncertain; title alone never confirms identity',()=>{
 assert.equal(rankVersions({...track,title:'Canção de teste (Ao Vivo)'},[{...exact,trackName:'Canção de teste (Ao Vivo)'}])[0].match,'review');
 assert.equal(rankVersions({...track,artist:''},[exact])[0].match,'review');
 assert.equal(searchSignature({...track,title:'Canção de teste (Vídeo Oficial)'}).title,track.title);
});
test('instrumental, absent lyric flag and invalid records are excluded',()=>{
 assert.equal(rankVersions(track,[{...exact,instrumental:true},{...exact,hasPlainLyrics:false},{...exact,id:'bad'},null]).length,0);
});
test('metadata request uses fixed official endpoint and client identification',async()=>{
 let url,options;
 const result=await lookupVersions(track,async(u,o)=>{url=u;options=o;return new Response(JSON.stringify([exact]),{headers:{'content-type':'application/json'}});});
 assert.match(url,/^https:\/\/lrclib\.net\/api\/v2\/search\?/);
 assert.match(options.headers['User-Agent'],/Harmonics Live/);
 assert.equal(result[0].id,1);
 assert.equal('plainLyrics' in result[0],false);
});
test('rate limit stops the request and preserves retry delay',async()=>{
 await assert.rejects(()=>lookupVersions(track,async()=>new Response('',{status:429,headers:{'retry-after':'120'}})),e=>e.retryAfter===120);
});
