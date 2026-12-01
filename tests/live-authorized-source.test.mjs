import test from 'node:test';
import assert from 'node:assert/strict';
import {makeMusicIndex} from '../lib/live/material-memory.mjs';
import {sourceCandidates,providerConfig} from '../lib/live/authorized-source.mjs';
const track={id:'t',title:'Canção de teste',artist:'Compositor de teste',videoId:'12345678901'};
const index=makeMusicIndex([{song_id:'s',title:track.title,artist:track.artist,youtube_id:'abcdefghijk'}],[{song_id:'s',youtube_id:track.videoId}]);
const rights={permanentStorage:true,commercialTeamUse:true,provider:'Acervo autorizado',license:'Permissão de teste',evidence:'Licença de teste'};
const song={title:track.title,artist:track.artist,videoId:'abcdefghijk',lyrics:'Texto sintético',chords:'C G',rights};
const payload=songs=>({schema:'harmonics-authorized-music-v1',songs});
test('known reference aliases recover lyrics and chords for review',()=>{
 const rows=sourceCandidates(payload([song]),[track],index,{});
 assert.equal(rows.length,2);assert.equal(rows[0].trackId,'t');assert.equal(rows[0].rightsEvidence,rights.evidence);
});
test('source requires affirmative storage and team use permissions',()=>{
 assert.equal(sourceCandidates(payload([{...song,rights:{...rights,permanentStorage:false}}]),[track],index,{}).length,0);
 assert.equal(sourceCandidates(payload([{...song,rights:{...rights,commercialTeamUse:false}}]),[track],index,{}).length,0);
 assert.equal(sourceCandidates(payload([{...song,rights:{...rights,evidence:''}}]),[track],index,{}).length,0);
});
test('known material is not suggested again and competing versions are skipped',()=>{
 const rows=sourceCandidates(payload([song]),[track],index,{'yt:12345678901':{lyrics:'Salva'}});
 assert.equal(rows.length,1);assert.equal(rows[0].kind,'chords');
 assert.equal(sourceCandidates(payload([song,{...song,lyrics:'Outra versão'}]),[track],index,{}).length,1);
});
test('title alone and unknown references never imply a match',()=>{
 assert.equal(sourceCandidates(payload([{...song,videoId:'',artist:''}]),[track],index,{}).length,0);
 assert.equal(sourceCandidates(payload([{...song,videoId:'98765432109'}]),[track],index,{}).length,0);
});
test('source config is workspace scoped and HTTPS only',()=>{
 const e={LIVE_AUTHORIZED_CATALOG_URL:'https://example.org/catalog.json',LIVE_AUTHORIZED_CATALOG_WORKSPACE:'a'};
 assert.equal(providerConfig(e,'b'),null);
 assert.equal(providerConfig({...e,LIVE_AUTHORIZED_CATALOG_URL:'http://example.org'},'a'),null);
 assert.equal(providerConfig(e,'a').url,e.LIVE_AUTHORIZED_CATALOG_URL);
});
