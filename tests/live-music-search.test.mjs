import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMusicSearchUrls } from '../lib/live/music-search.mjs';
test('lyrics use the established Google iframe and equivalent external fallback',()=>{
 const urls=buildMusicSearchUrls('A Bênção','lyrics','Aline Barros');
 const embedded=new URL(urls.embedded), external=new URL(urls.external);
 assert.equal(embedded.origin,'https://www.google.com');
 assert.equal(embedded.searchParams.get('igu'),'1');
 assert.equal(embedded.searchParams.get('q'),'A Bênção Aline Barros letra');
 assert.equal(external.searchParams.get('q'),embedded.searchParams.get('q'));
 assert.equal(external.searchParams.has('igu'),false);
});
test('chord search is scoped to Cifra Club; legacy lyrics preserve the original query',()=>{
 assert.equal(new URL(buildMusicSearchUrls('A Bênção','chords').embedded).searchParams.get('q'),'A Bênção cifra site:cifraclub.com.br');
 assert.equal(new URL(buildMusicSearchUrls('A Bênção').embedded).searchParams.get('q'),'A Bênção letra');
});
