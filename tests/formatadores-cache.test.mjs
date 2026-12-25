// Formatadores com Intl reaproveitado (custo de criar Intl.* a cada chamada aparecia no perfil da troca de abas):
// a saída precisa ser idêntica à de antes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mes, semana, longo, reais } from '../components/instrumento/datas.js';
import { formatMoney, formatMonthYearLabel } from '../lib/eventos/eventos-format.js';
import { money, today } from '../lib/operational-finance/model.mjs';

const D = (iso) => new Date(`${iso}T12:00:00`);
test('datas do Instrumento: mesma saída de toLocaleDateString', () => {
  for (const iso of ['2026-12-24', '2027-01-01', '2027-03-09', '2027-10-31']) {
    assert.equal(mes(iso), D(iso).toLocaleDateString('pt-BR', { month: 'short' }).replace('.', ''));
    assert.equal(semana(iso), D(iso).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', ''));
    const t = D(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
    assert.equal(longo(iso, 5), t[0].toUpperCase() + t.slice(1));
  }
  assert.equal(mes(''), ''); assert.equal(longo('', 3), 'Sem data'); assert.equal(longo('2027-01-01', 0), 'Hoje');
  for (const v of [0, 1, 1234.5, 98765, null, '450']) assert.equal(reais(v), Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }));
});
test('dinheiro e mês: mesma saída de Intl novo', () => {
  for (const v of [0, 12.5, '1.234,56', 'R$ 10,00', null]) assert.match(formatMoney(v), /^R\$/);
  assert.equal(formatMoney(1234.5), new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(1234.5));
  assert.equal(formatMonthYearLabel('2027-03'), 'Março de 2027');
  assert.equal(money(123456), new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(1234.56));
  assert.match(today(), /^\d{4}-\d{2}-\d{2}$/);
});
test('nenhum desses formatadores cria Intl a cada chamada', () => {
  for (const f of ['components/instrumento/datas.js', 'lib/eventos/eventos-format.js', 'lib/operational-finance/model.mjs']) {
    const s = readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
    assert.doesNotMatch(s, /=>\s*new Intl\.|return new Intl\.|toLocaleDateString\(|toLocaleString\('pt-BR'/, f);
  }
});
