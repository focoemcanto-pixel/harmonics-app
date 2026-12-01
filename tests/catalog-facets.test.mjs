import test from 'node:test';
import assert from 'node:assert/strict';
import {expandGenres,expandMoments,matchesFacet,compareWeddingPopularity,matchesQuickFilter} from '../lib/sugestoes/catalog-facets.mjs';

test('gospel instrumental matches all applicable facets',()=>{
  const genres=expandGenres(['Gospel Instrumental']);
  for (const g of ['Gospel','Instrumental','Gospel Instrumental']) assert.ok(matchesFacet(genres,g));
});
test('classical instrumental matches both parent categories',()=>{
  const genres=expandGenres(['Clássico Instrumental']);
  for (const g of ['Clássico','Instrumental','Classico Instrumental']) assert.ok(matchesFacet(genres,g));
});
test('moments are independent and preserved when broad categories are added',()=>{
  const moments=expandMoments(['Noivo','Beijo dos noivos','Boas-vindas','Ceia']);
  for (const m of ['Noivo','Entrada do noivo','Entrada','Cortejo','Beijo dos noivos','Boas vindas','Ceia','Celebração','Cerimônia']) assert.ok(matchesFacet(moments,m));
  assert.equal(matchesFacet(moments,'Noiva'),false);
});
test('genre and moment intersect without duplication',()=>{
  const songs=[{id:1,genres:expandGenres(['Gospel','Romântico']),moments:expandMoments(['Noivo','Padrinhos'])},{id:2,genres:expandGenres(['Pop']),moments:expandMoments(['Noivo'])}];
  assert.deepEqual(songs.filter(s=>matchesFacet(s.genres,'Gospel')&&matchesFacet(s.moments,'Entrada do noivo')).map(s=>s.id),[1]);
  assert.equal(songs.filter(s=>matchesFacet(s.genres,'Todos')&&matchesFacet(s.moments,'Todos')).length,2);
});
test('accent and capitalization insensitive, empty labels do not match arbitrarily',()=>{
  assert.ok(matchesFacet(['Clássico'],'classico'));
  assert.ok(matchesFacet(['Boas-vindas'],'Boas vindas'));
  assert.equal(matchesFacet(expandGenres([]),'Gospel'),false);
});

test('ranking counts weddings, never personal hearts or additions',()=>{
  const songs=[{id:'one',title:'A',weddingCount:1,isFavorite:true,isAdded:true},{id:'two',title:'B',weddingCount:2},{id:'three',title:'C',weddingCount:3},{id:'none',title:'D',weddingCount:0,featured:true}];
  assert.deepEqual(songs.filter(s=>matchesQuickFilter(s,'Mais escolhidas')).sort(compareWeddingPopularity).map(s=>s.id),['three','two']);
  assert.deepEqual(songs.filter(s=>matchesQuickFilter(s,'Favoritas dos casais')).map(s=>s.id),['three']);
  assert.deepEqual(songs.filter(s=>matchesQuickFilter(s,'Minhas favoritas')).map(s=>s.id),['one']);
  assert.deepEqual(songs.filter(s=>matchesQuickFilter(s,'Já adicionadas')).map(s=>s.id),['one']);
});
test('ranking is stable for equal usage',()=>{
  assert.deepEqual([{title:'Z',weddingCount:2},{title:'A',weddingCount:2},{title:'B',weddingCount:3}].sort(compareWeddingPopularity).map(s=>s.title),['B','A','Z']);
});
test('children moment covers actual child procession choices without adding specific moments',()=>{
  for(const m of ['Daminhas','Floristas','Pajens','Crianças','Noivinhos']) {
    const moments=expandMoments([m]);
    assert.ok(matchesFacet(moments,'Para crianças'));
    assert.ok(matchesFacet(moments,m));
  }
  assert.equal(matchesFacet(expandMoments(['Noivo','Padrinhos']),'Para crianças'),false);
});
