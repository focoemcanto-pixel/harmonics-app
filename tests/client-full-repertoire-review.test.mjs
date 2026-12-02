import test from 'node:test';
import assert from 'node:assert/strict';
import {projectRepertoireReview,buildReviewModel,safeReviewReference} from '../lib/cliente/full-repertoire-review.mjs';
test('complete review preserves the ordered ceremony and notes',()=>{
 const snapshot=projectRepertoireReview([
 {section:'cortejo',item_order:2,who_enters:'Noiva',song_name:'Segunda música',notes:'Transição'},
 {section:'cortejo',item_order:1,label:'Noiva',song_name:'Primeira música',reference_video_id:'abcdefghijk'},
 {section:'cerimonia',label:'Votos',song_name:'Instrumental',notes:'Volume baixo'},
 {section:'receptivo',type:'reception',genres:'MPB',artists:'Artista'}
 ],{general_notes:'Fala completa',exit_song:'Saída',exit_notes:'Alegre',reception_duration:'2h'});
 const m=buildReviewModel(snapshot,{isWedding:true,receptionIncluded:true});
 const c=m.sections.find(x=>x.key==='cortejo');assert.equal(c.rows[0].title,'Primeira música');assert.equal(c.rows[1].notes,'Transição');
 assert.equal(m.sections.find(x=>x.key==='cerimonia').rows[0].notes,'Volume baixo');
 assert.equal(m.sections.find(x=>x.key==='saida').rows[0].title,'Saída');
 assert.equal(m.sections.find(x=>x.key==='notes').details[0].value,'Fala completa');
});
test('projection does not leak internal identifiers or tokens',()=>{
 const p=projectRepertoireReview([{section:'cortejo',song_name:'Canção',id:'private-id',workspace_id:'secret'}],{client_public_token:'secret',general_notes:'ok'});
 assert.equal(JSON.stringify(p).includes('secret'),false);assert.equal(JSON.stringify(p).includes('private-id'),false);
});
test('custom event keeps music and preferences',()=>{
 const p=projectRepertoireReview([{section:'custom_event',type:'custom_event_meta',genres:'Jazz',artists:'Artista'},{section:'custom_event',type:'custom_event_song',song_name:'Canção',notes:'Versão'}],{});
 const m=buildReviewModel(p,{isWedding:false});assert.equal(m.sections[0].details[0].value,'Jazz');assert.equal(m.sections[0].rows[0].notes,'Versão');assert.equal(m.songCount,1);
});
test('rejects unsafe reference and uses only valid video ID fallback',()=>{
 assert.equal(safeReviewReference({reference:'javascript:alert(1)'}),'');assert.equal(safeReviewReference({videoId:'abcdefghijk'}),'https://www.youtube.com/watch?v=abcdefghijk');
});