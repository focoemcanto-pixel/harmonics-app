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

test('imports numbered inline songs, transitions, repeated references and exit in ceremony order',()=>{
 const input=[
  'Roteiro musical do evento de demonstração',
  '01. Entrada dos familiares — Jardim de Vidro / Estação Lunar — Duo Inventado — https://youtu.be/aBcDeFgHiJ1?si=teste',
  '02. Homenagem no cortejo | Jardim de Vidro / Estação Lunar | Duo Inventado | https://www.youtube.com/watch?v=aBcDeFgHiJ1',
  '03. Entrada da acompanhante',
  '    Primeiro: Prólogo de Papel — Trio Nuvem (arranjo de piano) — https://m.youtube.com/watch?',
  '      v=bCdEfGhIjK2',
  '    Em seguida: Ponte de Cetim — Banda Horizonte — https://www.youtube.com/embed/cDeFgHiJkL3',
  '04. Leitura do celebrante — Sem música',
  '05. Oração com a família - Chuva de Quartz - Coral Aurora',
  '    YouTube: https://www.youtube.com/watch?v=dEfGhIjKlM4',
  '06. Despedida e saída do cortejo — Último Farol — Trio Poente — https://www.youtube.com/watch?v=eFgHiJkLmN5',
 ].join('\n');
 const result=parseStructured(input);
 assert.equal(result.needsAi,false);
 assert.deepEqual(result.warnings,[]);
 assert.match(result.notes,/Leitura do celebrante: Sem música/);
 const rows=validateDraft(result).rows;
 assert.equal(rows[2].notes,'arranjo de piano');
 assert.deepEqual(rows.map(({section,moment,title,artist,videoId})=>[section,moment,title,artist,videoId]),[
  ['cortejo','Entrada dos familiares','Jardim de Vidro / Estação Lunar','Duo Inventado','aBcDeFgHiJ1'],
  ['cortejo','Homenagem no cortejo','Jardim de Vidro / Estação Lunar','Duo Inventado','aBcDeFgHiJ1'],
  ['cortejo','Entrada da acompanhante','Prólogo de Papel','Trio Nuvem','bCdEfGhIjK2'],
  ['cortejo','Entrada da acompanhante','Ponte de Cetim','Banda Horizonte','cDeFgHiJkL3'],
  ['cerimonia','Oração com a família','Chuva de Quartz','Coral Aurora','dEfGhIjKlM4'],
  ['saida','Despedida e saída do cortejo','Último Farol','Trio Poente','eFgHiJkLmN5'],
 ]);
});

test('keeps legacy labels, recognizes a single moment, and preserves its separate reference',()=>{
 const input='1. Entrada — família convidada\nMúsica: Canção do Vale — Trio Modelo\nReferência: https://www.youtube.com/shorts/fGhIjKlMnO6';
 const result=parseStructured(input);
 assert.equal(result.needsAi,false);
 const [row]=validateDraft(result).rows;
 assert.equal(row.moment,'Entrada — família convidada');
 assert.equal(row.title,'Canção do Vale');
 assert.equal(row.artist,'Trio Modelo');
 assert.equal(row.videoId,'fGhIjKlMnO6');
});

test('keeps the video reference with an unnumbered song without splitting the link or medley',()=>{
 const result=parseStructured('Entrada: Farol + Maré — Duo Ensaio — https://youtu.be/gHiJkLmNoP7\nAssinaturas: Trilha Branca\nhttps://youtu.be/hIjKlMnOpQ8');
 assert.equal(result.needsAi,false);
 assert.deepEqual(result.rows.map(({title,artist,videoId})=>[title,artist,videoId]),[
  ['Farol + Maré','Duo Ensaio','gHiJkLmNoP7'],
  ['Trilha Branca','','hIjKlMnOpQ8'],
 ]);
});

test('warns when links are conflicting or invalid without choosing a video or affecting the next song',()=>{
 const result=parseStructured([
  '01. Entrada dos convidados — Estrela Clara — Duo Janela — https://youtu.be/iJkLmNoPqR9 https://youtu.be/jKlMnOpQrS0',
  '02. Entrada da família — Estrela Clara — Duo Janela — https://youtube.com.invalid/watch?v=iJkLmNoPqR9',
  '03. Assinaturas — Noite de Papel — https://www.youtube.com/watch?v=short',
  '04. Momento de adoração — Céu de Vidro — https://www.youtube.com/watch?v=kLmNoPqRsT1',
 ].join('\n'));
 assert.deepEqual(result.rows.map(row=>row.videoId),['','','','kLmNoPqRsT1']);
 assert.deepEqual(result.rows.map(row=>row.referenceNeedsReview),[true,true,true,false]);
 assert.equal(result.warnings.length,3);
 assert.equal(result.rows[2].title,'Noite de Papel');
});
