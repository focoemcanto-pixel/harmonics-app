import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  DASHBOARD_EVENTS_SELECT,
  getSaoPauloTodayISO,
  getDashboardDateWindow,
  detectTruncation,
  DASHBOARD_ROW_LIMIT,
} from '../lib/dashboard/dashboard-data.mjs';
import { calculateFinancialSummary } from '../lib/finance/calculateFinancialSummary.js';

const COST_FIELDS = ['musician_cost', 'sound_cost', 'extra_transport_cost', 'other_cost'];

test('(a) select de eventos do dashboard traz todos os campos de custo lidos por calculateFinancialSummary', () => {
  const cols = DASHBOARD_EVENTS_SELECT.split(',').map((c) => c.trim());
  for (const f of COST_FIELDS) assert.ok(cols.includes(f), `faltou ${f}`);
  // mesmos nomes usados em /eventos e /pagamentos
  const pagamentos = fs.readFileSync(new URL('../app/(admin)/pagamentos/page.js', import.meta.url), 'utf8');
  for (const f of COST_FIELDS) assert.ok(pagamentos.includes(f));
});

test('(a) select de eventos traz hora e local que o visor da Hoje mostra', () => {
  const cols = DASHBOARD_EVENTS_SELECT.split(',').map((c) => c.trim());
  const hoje = fs.readFileSync(new URL('../components/hoje/Hoje.jsx', import.meta.url), 'utf8');
  for (const f of ['event_time', 'location_name']) {
    assert.ok(hoje.includes(`e.${f}`), `a Hoje deixou de ler ${f}`);
    assert.ok(cols.includes(f), `faltou ${f} no select: o visor mostraria "Local a definir" e sem horário`);
  }
});

test('(a) com custos no select, Custos totais e Lucro previstos deixam de ser 0/receita', () => {
  const rows = [{ event_date: '2026-12-10', agreed_amount: 1000, musician_cost: 300, sound_cost: 100, extra_transport_cost: 50, other_cost: 50 }];
  const s = calculateFinancialSummary(rows, [], { onError() {} });
  assert.equal(s.custosTotais, 500);
  assert.equal(s.lucroPrevisto, 500);
});

test('(c) todayISO usa America/Sao_Paulo, não UTC', () => {
  assert.equal(getSaoPauloTodayISO(new Date('2026-12-23T01:30:00Z')), '2026-12-22'); // 22:30 BRT
  assert.equal(getSaoPauloTodayISO(new Date('2026-12-22T12:00:00Z')), '2026-12-22');
  assert.equal(getSaoPauloTodayISO(new Date('2026-12-23T03:00:00Z')), '2026-12-23'); // 00:00 BRT
});

test('(b) janela por data cobre 6 meses do gráfico até o fim do mês seguinte', () => {
  assert.deepEqual(getDashboardDateWindow('2026-12-22'), { startISO: '2026-07-01', endISO: '2027-01-31' });
  assert.deepEqual(getDashboardDateWindow('2026-03-05'), { startISO: '2025-10-01', endISO: '2026-04-30' });
  assert.deepEqual(getDashboardDateWindow('2026-01-31'), { startISO: '2025-08-01', endISO: '2026-02-28' });
});

test('(b) truncamento é sinalizado quando count > linhas lidas ou lidas == limite', () => {
  assert.deepEqual(detectTruncation({ rows: 50, count: 120 }), { truncated: true, read: 50, total: 120 });
  assert.equal(detectTruncation({ rows: 50, count: 50 }).truncated, false);
  assert.equal(detectTruncation({ rows: DASHBOARD_ROW_LIMIT, count: null }).truncated, true);
  assert.equal(detectTruncation({ rows: 3, count: null }).truncated, false);
});

test('(b)(e) page.js não usa mais janela por created_at nos blocos primários nem o fallback morto', () => {
  const src = fs.readFileSync(new URL('../app/(admin)/dashboard/page.js', import.meta.url), 'utf8');
  assert.ok(!src.includes('/api/logs/automation'));
  assert.ok(!/DASHBOARD_FETCH_LIMIT\b/.test(src));
  assert.ok(!/new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/.test(src));
});
