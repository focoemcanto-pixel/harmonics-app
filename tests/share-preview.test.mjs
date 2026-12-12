import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SHARE_CARDS,SHARE_ORIGIN,shareCard,shareMetadata,repertoirePdfPath,repertoireSharePath,sharePathFromPdf,repertoireDownloadPath,repertoireShareTitle} from '../lib/share/preview.mjs';
const token='63fcb714-f84b-4e8d-a3cd-efdf19dd51ba';
test('five generic previews; no private URL or token fields',()=>{
  assert.equal(Object.keys(SHARE_CARDS).length,5);
  for(const kind of Object.keys(SHARE_CARDS)){
    const m=shareMetadata(kind);
    assert.equal(m.openGraph.images[0].url,SHARE_ORIGIN+'/api/public/share-card/'+kind);
    assert.equal(m.openGraph.images[0].width,1200);assert.equal(m.openGraph.images[0].height,630);
    assert.equal(m.openGraph.url,undefined);assert.equal(m.robots.index,false);assert.equal(m.robots.follow,false);
  }
  assert.equal(shareCard('__proto__'),null);assert.throws(()=>shareMetadata('unknown'));
});
test('original token and destination; no arbitrary external URLs',()=>{
  assert.equal(repertoireSharePath(token),'/cliente/'+token+'/pdf');
  assert.equal(repertoirePdfPath(token),'/api/cliente/repertorio/pdf/'+token);
  assert.equal(sharePathFromPdf(repertoirePdfPath(token)),repertoireSharePath(token));
  assert.equal(sharePathFromPdf(SHARE_ORIGIN+repertoirePdfPath(token)),repertoireSharePath(token));
  for(const v of ['..','../../x','x/y','x?y','x#y','%2F','https://evil.invalid','',null])assert.equal(repertoireSharePath(v),null);
  for(const url of ['https://evil.invalid'+repertoirePdfPath(token),'//evil.invalid'+repertoirePdfPath(token),repertoirePdfPath(token)+'?x=1',repertoirePdfPath(token)+'#a','https://app.bandaharmonics.com.evil.invalid'+repertoirePdfPath(token)])assert.equal(sharePathFromPdf(url),null);
});
test('date only in intentional sharing text; calendar date unchanged',()=>{
  assert.equal(repertoireShareTitle('2026-12-19'),'PDF do repertório — 19/12/2026');
  assert.equal(repertoireShareTitle('2026-02-30'),'PDF do repertório');
  assert.equal(repertoireShareTitle(''),'PDF do repertório');
  assert.equal(shareMetadata('pdf').title,'PDF do repertório | Harmonics');
});
test('PDF page does not generate document before click',()=>{
  const s=readFileSync(new URL('../app/cliente/[token]/pdf/page.js',import.meta.url),'utf8');
  assert.ok(s.includes('repertoirePdfPath(token)'));assert.ok(s.includes('referrerPolicy="no-referrer"'));assert.ok(!s.includes('getSupabaseAdmin'));assert.ok(!s.includes('fetch('));assert.ok(!s.includes('redirect('));
});
test('finite static native image generation, no database/network reads',()=>{
  const s=readFileSync(new URL('../app/api/public/share-card/[kind]/route.js',import.meta.url),'utf8');
  assert.ok(s.includes("from 'next/og'"));assert.ok(s.includes("dynamic='force-static'"));assert.ok(s.includes('dynamicParams=false'));assert.ok(!s.includes('fetch('));assert.ok(!s.includes('getSupabase'));
});
test('member manifest and client PDF button preserved',()=>{
  const m=readFileSync(new URL('../app/membro/layout.js',import.meta.url),'utf8'),ui=readFileSync(new URL('../components/cliente/ClienteHome.js',import.meta.url),'utf8');
  assert.ok(m.includes("manifest: '/membro.webmanifest'"));assert.ok(ui.includes('href={repertoireDownloadPath(repertorioPdfUrl) || repertorioPdfUrl}'));assert.ok(ui.includes('<ShareRepertoireButton pdfUrl={repertorioPdfUrl}'));
});

test('download uses only the existing authorized PDF route and preserves share URLs',()=>{
 const path=repertoirePdfPath(token);
 assert.equal(repertoireDownloadPath(path),path+'?download=1');
 assert.equal(repertoireDownloadPath(SHARE_ORIGIN+path),path+'?download=1');
 for(const bad of [null,'https://evil.invalid'+path,path+'?x=1',path+'#fragment','//evil.invalid'+path])assert.equal(repertoireDownloadPath(bad),null);
 assert.equal(sharePathFromPdf(path),repertoireSharePath(token));
 const proxy=readFileSync(new URL('../app/api/cliente/repertorio/pdf/[token]/route.js',import.meta.url),'utf8');
 assert.ok(proxy.includes("download ? 'attachment' : 'inline'"));
 assert.ok(proxy.includes("signature !== '%PDF-'"));
 const member=readFileSync(new URL('../app/membro/page.js',import.meta.url),'utf8');
 assert.ok(member.includes('repertoireDownloadPath(repertoirePdfUrl)'));
 assert.ok(member.includes("link.download = 'repertorio-harmonics.pdf'"));
});
