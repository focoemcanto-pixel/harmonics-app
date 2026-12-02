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

test('freeform PDF: nested headings, seven songs, line wraps, duplicate tribute, pending decision and medley ambiguity',()=>{
 const input='ENTRADA: CRIANÇA COM A PLAQUINHA: Canção A\n\nMÃE DA NOIVA + PAI DO NOIVO: Canção B.\n\nDEPOIS PADRINHOS E MADRINHAS:\n\nCanção 1.\nCanção 2\nCanção 3.\nANDREA BOCELLI – COM TE PARTIRÓ.\nCanção 5.\nCanção 6.\nCanção 7\nOUTROS LOUVORES CASO NECESSITE – INDICAÇÃO.\n\nHOMENAGEM PÓSTUMA: Canção C –\nTIAGO IORC – USA PARA AS DUAS ENTRADAS.\n\nENTRADA DO NOIVO + MÃE DO NOIVO: Canção D/Canção E.\n\nFLORISTA: Canção F.\nBÍBLIA: Canção G.\nPOMBA DO ESPÍRITO SANTO: Canção H.\n\nCRIANÇA ANUNCIANDO A MINHA ENTRADA: Canção I – Artista.\n\nEU ENTRO: MACHA NUPCIAL + ALELUIA.\n\nNO MOMENTO QUE SERÁ ORGANIZADO COM O PASTOR – A ENTRADA DAS\nALIANÇAS: SUGESTÃO DA BANDA ....\n\nFOGOS PARA ENCERRAMENTO E BEIJO: Canção J – Artista.\n\nASSINATURA DAS TESTEMUNHAS: PÉTALAS DE DJAVAN, AINDA BEM- VANESSA\nDA MATA E MUSICAS ROMANTICAS SIMILARES, CASO PRECISE.\n\nSAÍDA: ALIANÇA - TRIBALISTAS.';
 const result=validateDraft(parseStructured(input));
 assert.equal(result.rows.length,23);
 assert.equal(result.rows.filter(r=>r.section==='cortejo').length,19);
 assert.equal(result.rows.filter(r=>r.section==='cerimonia').length,3);
 assert.equal(result.rows.filter(r=>r.section==='saida').length,1);
 assert.equal(result.rows.filter(r=>r.moment.includes('PADRINHOS')).length,7);
 assert.equal(result.rows.filter(r=>r.title==='Canção C').length,2);
 assert.equal(result.rows.find(r=>r.title==='COM TE PARTIRÓ').artist,'ANDREA BOCELLI');
 assert.equal(result.rows.find(r=>r.title==='AINDA BEM').artist,'VANESSA DA MATA');
 assert.match(result.notes,/ALIANÇAS: SUGESTÃO DA BANDA/);
 assert.match(result.notes,/CASO PRECISE/);
 assert.match(result.warnings.join('\n'),/medley ou alternativas/);
 assert.equal(referenceQuery(result.rows.find(r=>r.title==='MACHA NUPCIAL')),'Marcha Nupcial');
});
test('unknown prose is retained as a note instead of inventing music',()=>{
 const result=parseStructured('Aviso importante para a equipe.\n\nO evento pode atrasar.');
 assert.equal(result.rows.length,0);
 assert.equal(result.needsAi,true);
 assert.match(result.notes,/O evento pode atrasar/);
});
