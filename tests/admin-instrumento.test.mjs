import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { diasAte, lerVagas, nomeFuncao, situacaoDaEscala } from '../lib/escalas/painel.mjs';
import { normalizarTema, aplicarTema } from '../lib/admin/tema.js';

test('mapa de cores do Instrumento está em dia com as classes usadas no admin', () => {
  execFileSync(process.execPath, ['scripts/design/gerar-mapa-instrumento.mjs', '--check']);
});

test('dias até o show contam a partir do início do dia', () => {
  const hoje = new Date(2030, 0, 10, 23, 30);
  assert.equal(diasAte('2030-01-10', hoje), 0);
  assert.equal(diasAte('2030-01-12', hoje), 2);
  assert.equal(diasAte('', hoje), null);
  assert.equal(diasAte('sem-data', hoje), null);
});

test('cada função vira confirmado, aguardando ou vaga; recusado não ocupa a vaga', () => {
  const equipe = [
    { role: 'Violino', status: 'confirmed', musician: {} },
    { role: 'Teclado', status: 'pending', musician: {} },
    { role: 'Voz', status: 'declined', musician: {} },
  ];
  assert.deepEqual(lerVagas(['violino', 'teclado', 'voz'], equipe).map((v) => v.estado), ['confirmado', 'aguardando', 'vaga']);
});

test('nome da função recupera acentos e escala sem músicos pede equipe', () => {
  assert.equal(nomeFuncao('percussao'), 'Percussão');
  assert.equal(situacaoDaEscala({ totalMusicos: 0 }).chave, 'vazia');
});

test('tema desconhecido volta para automático', () => {
  assert.equal(normalizarTema('neon'), 'auto');
  const atributos = new Map();
  globalThis.document = { documentElement: { setAttribute: (k, v) => atributos.set(k, v), removeAttribute: (k) => atributos.delete(k) } };
  aplicarTema('noite');
  assert.equal(atributos.get('data-hx-tema'), 'noite');
  aplicarTema('auto');
  assert.equal(atributos.has('data-hx-tema'), false);
  delete globalThis.document;
});
