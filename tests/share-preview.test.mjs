import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SHARE_CARDS,SHARE_ORIGIN,shareCard,shareMetadata,repertoirePdfPath,repertoireSharePath,sharePathFromPdf,repertoireShareTitle} from '../lib/share/preview.mjs';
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
  assert.ok(m.includes("manifest: '/membro.webmanifest'"));assert.ok(ui.includes('href={repertorioPdfUrl}'));assert.ok(ui.includes('<ShareRepertoireButton pdfUrl={repertorioPdfUrl}'));
});


import {nativeRepertoireDownload,prepareRepertoirePdf} from '../lib/membro/repertoire-download.mjs';
test('member downloads use native attachment links, retaining preview URL and signed token',()=>{
  const item={clientName:'João / Maria',eventDate:'2026-12-19'};
  const filename='Repertório - João Maria - 19.12.2026.pdf';
  for(const raw of ['/api/cliente/repertorio/pdf/abc?foo=1','https://app.bandaharmonics.com/api/cliente/repertorio/pdf/abc/']){
    const result=nativeRepertoireDownload({...item,repertorioPdfUrl:raw});
    assert.equal(result.filename,filename);
    assert.equal(new URL(result.href,'https://app.bandaharmonics.com').searchParams.get('download'),'1');
  }
  const signed='https://test.supabase.co/storage/v1/object/sign/repertoire-pdfs/a.pdf?token=example';
  for(const raw of [signed,'https://test.supabase.co/storage/v1/object/public/repertoire-pdfs/repertorios/a/repertorio-final.pdf']){
    const original={...item,repertorioPdfUrl:raw};
    const result=nativeRepertoireDownload(original);
    const href=new URL(result.href);
    assert.equal(href.searchParams.get('download'),filename);
    assert.equal(original.repertorioPdfUrl,raw);
    if(raw===signed)assert.equal(href.searchParams.get('token'),'example');
  }
  for(const raw of ['https://evil.invalid/storage/v1/object/public/repertoire-pdfs/a.pdf','https://test.supabase.co/storage/v1/object/public/other/a.pdf','javascript:alert(1)','']){
    assert.equal(nativeRepertoireDownload({...item,repertorioPdfUrl:raw}),null);
  }
  const custom='https://storage.example/storage/v1/object/public/repertoire-pdfs/a.pdf';
  assert.equal(new URL(nativeRepertoireDownload({...item,repertorioPdfUrl:custom},'https://storage.example').href).searchParams.get('download'),filename);
  const modal=readFileSync(new URL('../components/membro/MembroRepertorioResumoModal.js',import.meta.url),'utf8');
  assert.ok(modal.includes('<MemberRepertoireDownload'));
  assert.ok(modal.includes('onOpenPdf(item, true)'));
});

test('prepare actual PDF preserves source and rejects HTML or unsuccessful responses',async()=>{
  const item={clientName:'João / Maria',eventDate:'2026-12-19',repertorioPdfUrl:'/api/cliente/repertorio/pdf/abc?keep=1'};
  const origin='https://app.bandaharmonics.com';
  const result=await prepareRepertoirePdf(item,{origin,fetcher:async(url,options)=>{
    assert.equal(url,origin+item.repertorioPdfUrl);assert.equal(options.credentials,'same-origin');assert.equal(options.cache,'no-store');
    return new Response('%PDF-1.7\nfixture');
  }});
  assert.equal(result.filename,'Repertório - João Maria - 19.12.2026.pdf');
  assert.equal(new TextDecoder().decode(result.bytes),'%PDF-1.7\nfixture');
  await assert.rejects(prepareRepertoirePdf(item,{origin,fetcher:async()=>new Response('<html>login</html>')}),/PDF_INVALID/);
  await assert.rejects(prepareRepertoirePdf(item,{origin,fetcher:async()=>new Response('not found',{status:404})}),/PDF_HTTP/);
  await assert.rejects(prepareRepertoirePdf({...item,repertorioPdfUrl:'javascript:alert(1)'},{origin,fetcher:async()=>{throw Error('unexpected fetch')}}),/PDF_URL/);
});
test('member save has a visible progress state, retry and fresh user gesture to share a real file',()=>{
  const s=readFileSync(new URL('../components/membro/MemberRepertoireDownload.js',import.meta.url),'utf8');
  assert.ok(s.includes('Preparando PDF'));assert.ok(s.includes('Tentar baixar novamente'));assert.ok(s.includes('new File([result.bytes]'));
  assert.ok(s.includes('onClick={() => shareFile(state.file)}'));assert.ok(s.includes('navigator.share({ files: [file]'));
  assert.ok(s.includes('Download alternativo'));assert.ok(s.includes('URL.revokeObjectURL'));
});
