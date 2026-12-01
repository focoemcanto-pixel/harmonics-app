import test from 'node:test';
import assert from 'node:assert/strict';
import { curatedMomentName, curatedSongSnapshot, momentKey } from '../lib/sugestoes/curated-repertoire.mjs';

test('prioriza entrada personalizada sobre cortejo genérico', () => {
  assert.equal(curatedMomentName({section:'cortejo', who_enters:'Madrinhas', moment:'Cortejo', label:'Entrada 2'}), 'Madrinhas');
  assert.equal(momentKey('Madrinhas'), momentKey('MADRINHAS '));
});
test('preserva momentos específicos e não inventa categoria numérica', () => {
  assert.equal(curatedMomentName({section:'cerimonia', moment:'Alianças'}), 'Alianças');
  assert.equal(curatedMomentName({section:'cortejo', label:'Entrada 3'}), '');
});
test('copia somente metadados musicais, nunca notas ou nomes de clientes', () => {
  const snapshot = curatedSongSnapshot({song_name:'A Amizade É Tudo', artists:'Jeito Moleque', section:'cortejo', who_enters:'Padrinhos', reference_link:'https://youtu.be/abcdefghijk', notes:'privado', event_id:'privado'});
  assert.deepEqual(snapshot, {title:'A Amizade É Tudo', artist:'Jeito Moleque', moment:'Padrinhos', youtube_id:'abcdefghijk', youtube_url:'https://www.youtube.com/watch?v=abcdefghijk', thumbnail_url:'https://img.youtube.com/vi/abcdefghijk/hqdefault.jpg'});
});
test('recusa linha sem música ou momento válido', () => {
  assert.equal(curatedSongSnapshot({section:'cortejo', label:'Entrada 2', song_name:'Música'}), null);
  assert.equal(curatedSongSnapshot({section:'cerimonia'}), null);
});
