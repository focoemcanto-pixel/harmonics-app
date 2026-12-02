import test from 'node:test';
import assert from 'node:assert/strict';
import {parseStructured,validateDraft,catalogCandidates,referenceQuery} from '../lib/repertorio/import-draft.mjs';
const fixture='1. Abertura\nMúsica: A escolha do grupo\nVersão: Cantada ao vivo.\n2. Boas-vindas\nResponsável: Apresentadora\nBem-vindos à cerimônia!\n3. Entrada da Noiva\nMúsicas:\n* Marcha — instrumental.\n* Canção — Artista, versão cantada.\nOrientação: Fazer a transição.\n4. Saída dos Noivos\nMúsica: Festa — Artista\nVersão: Instrumental.\nMúsicas Complementares para o Cortejo\n* Outra — Artista | Cantada.\nDistribuição conforme cerimonial.';
test('extract named songs, preserve undecided opener, speech, transitions and complementary entries',()=>{
 const result=validateDraft(parseStructured(fixture));
 assert.equal(result.rows.length,4);
 assert.equal(result.rows[0].section,'cortejo');
 assert.equal(result.rows[0].title,'Marcha');
 assert.match(result.rows[0].notes,/instrumental/);
 assert.match(result.rows[1].notes,/transição/);
 assert.equal(result.rows[2].section,'saida');
 assert.match(result.rows[3].moment,/definir entrada/);
 assert.match(result.notes,/Bem-vindos/);
 assert.match(result.notes,/A escolha do grupo/);
 assert.equal(result.warnings.length,1);
});
test('no arbitrary references or non-ceremony services',()=>{
 const result=parseStructured('1. Receptivo\nMúsica: Festa\n2. Entrada da Noiva\nMúsica: Canção');
 assert.equal(result.rows.length,1);
 assert.match(result.notes,/Receptivo/);
 assert.throws(()=>validateDraft({rows:[{section:'cortejo',title:'Canção',moment:'Entrada',videoId:'abcdefghijk123'}]}));
});
test('catalog matches and explicit version search',()=>{
 const row={title:'Ordinary',artist:'Alex Warren',notes:'Somente instrumental'};
 const found=catalogCandidates(row,[{title:'Ordinary',artist:'Alex Warren',youtube_id:'abcdefghijk'},{title:'Ordinary — piano instrumental',artist:'Alex Warren',youtube_id:'12345678901'}]);
 assert.equal(found[0].videoId,'12345678901');
 assert.equal(referenceQuery(row),'Ordinary Alex Warren instrumental');
});