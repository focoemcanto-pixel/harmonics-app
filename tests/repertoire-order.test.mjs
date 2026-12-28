import test from 'node:test';
import assert from 'node:assert/strict';
import { sortRepertoireItems, sectionRank, normalizeSection, nextItemOrder, SECTION_ORDER } from '../lib/repertorio/order.mjs';

// como o cliente grava: item_order reinicia em cada bloco; referências da antessala em 100+i
const cliente = [
  { id: 'c1', section: 'cortejo', item_order: 0, song_name: 'Zeta (padrinhos)' },
  { id: 'r1', section: 'receptivo', item_order: 0, song_name: 'Receptivo' },
  { id: 'e1', section: 'cerimonia', item_order: 0, song_name: 'Aleluia' },
  { id: 'a2', section: 'antessala', item_order: 101, song_name: 'Ref 2' },
  { id: 's1', section: 'saida', item_order: 0, song_name: 'Saída' },
  { id: 'c2', section: 'cortejo', item_order: 1, song_name: 'Alfa (noiva)' },
  { id: 'a0', section: 'antessala', item_order: 0, song_name: 'Antessala principal' },
  { id: 'a1', section: 'antessala', item_order: 100, song_name: 'Ref 1' },
  { id: 'e2', section: 'cerimonia', item_order: 1, song_name: 'Bach' },
];

test('blocos na ordem da montagem e ordem interna do cliente, sem ordem alfabética', () => {
  assert.deepEqual(sortRepertoireItems(cliente).map((r) => r.id), ['a0', 'a1', 'a2', 'c1', 'c2', 'e1', 'e2', 's1', 'r1']);
});

test('importador com item_order corrido também fica certo', () => {
  const imp = [{ id: 3, section: 'saida', item_order: 5 }, { id: 1, section: 'cerimonia', item_order: 3 }, { id: 2, section: 'cortejo', item_order: 4 }, { id: 0, section: 'cortejo', item_order: 1 }];
  assert.deepEqual(sortRepertoireItems(imp).map((r) => r.id), [0, 2, 1, 3]);
});

test('desempate estável pela posição original; seções desconhecidas no fim, na ordem em que aparecem', () => {
  const rows = [{ id: 'x', section: 'zz', item_order: 0 }, { id: 'b', section: 'cortejo', item_order: 2 }, { id: 'y', section: 'aa', item_order: 0 }, { id: 'a', section: 'cortejo', item_order: 2 }, { id: 'k', section: 'custom', item_order: 0 }];
  assert.deepEqual(sortRepertoireItems(rows).map((r) => r.id), ['b', 'a', 'k', 'x', 'y']);
});

test('normaliza acentos e grafias da antessala e da recepção; não altera a lista recebida', () => {
  assert.equal(normalizeSection('Cerimônia'), 'cerimonia'); assert.equal(normalizeSection('Antesala'), 'antessala'); assert.equal(normalizeSection('Recepção'), 'receptivo');
  assert.ok(sectionRank('Saída') < sectionRank('Receptivo')); assert.equal(sectionRank('outra'), SECTION_ORDER.length);
  const copia = [...cliente]; sortRepertoireItems(cliente); assert.deepEqual(cliente, copia);
});

test('linhas já mapeadas (momento/ordem) com leitores próprios', () => {
  const m = [{ k: 2, sec: 'Saída', ordem: 0 }, { k: 1, sec: 'Cortejo', ordem: 1 }, { k: 0, sec: 'Cortejo', ordem: 0 }];
  assert.deepEqual(sortRepertoireItems(m, { sectionOf: (r) => r.sec, orderOf: (r) => r.ordem }).map((r) => r.k), [0, 1, 2]);
});

test('próximo item_order é por bloco', () => {
  assert.equal(nextItemOrder(cliente, 'cortejo'), 2); assert.equal(nextItemOrder(cliente, 'Cerimônia'), 2); assert.equal(nextItemOrder(cliente, 'saida'), 1); assert.equal(nextItemOrder([], 'cortejo'), 0);
});

test('Live (buildTracks) e portal usam a mesma ordem', async () => {
  const { buildTracks } = await import('../lib/live/session.mjs');
  const live = buildTracks(cliente).map((t) => t.id);
  assert.deepEqual(live, sortRepertoireItems(cliente).map((r) => r.id));
});
