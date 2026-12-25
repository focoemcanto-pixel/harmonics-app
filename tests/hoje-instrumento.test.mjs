import test from 'node:test';
import assert from 'node:assert/strict';
import { buscarShows, montarShows, colunasDaMesa, conflitoNaData, linkNovoPreContrato, formDeNovo, escalaDosMeses, PASSO, INICIO } from '../lib/hoje/instrumento.mjs';
import { entregarNovoPreContrato, FORMACOES, FORMACOES_RAPIDAS } from '../lib/hoje/instrumento.mjs';
import { definirDonoDaSessao } from '../lib/cache-sessao.js';

const HOJE = new Date(2026, 11, 22, 14, 0);
const ev = (id, data, extra = {}) => ({ id, event_date: data, event_time: '19:30:00', client_name: `Show ${id}`, location_name: `Local ${id}`, formation: 'Duo', agreed_amount: 4000, status: 'confirmed', ...extra });
const card = (id, data, vagas, extra = {}) => ({ eventId: id, eventDate: data, clientName: `Show ${id}`, vagas, aberta: vagas.some((v) => v.estado !== 'confirmado'), situacao: { label: vagas.every((v) => v.estado === 'confirmado') ? 'Equipe fechada' : 'Falta violino' }, ...extra });

test('dial do artefato: 34° por show, começando em -119°', () => {
  assert.equal(PASSO, 34);
  assert.equal(INICIO, -119);
});

test('montarShows: só futuros, sem cancelados, em ordem, no máximo 8, com equipe real', () => {
  const eventos = [ev('c', '2026-12-30'), ev('a', '2026-12-22'), ev('x', '2026-12-01'), ev('k', '2026-12-25', { status: 'cancelado' }),
    ...Array.from({ length: 9 }, (_, i) => ev(`z${i}`, `2027-01-${String(10 + i).padStart(2, '0')}`))];
  const painel = [card('a', '2026-12-22', [{ funcao: 'Voz', estado: 'confirmado' }, { funcao: 'Violino', estado: 'vaga' }])];
  const shows = montarShows(eventos, painel, HOJE);
  assert.equal(shows.length, 8);
  assert.deepEqual(shows.slice(0, 2).map((s) => s.id), ['a', 'c']);
  assert.equal(shows[0].dias, 0);
  assert.equal(shows[0].aberto, true);
  assert.equal(shows[0].equipe, 'Falta violino');
  assert.equal(shows[0].local, 'Local a');
  assert.equal(shows[1].aberto, false, 'sem leitura de escala não inventa equipe aberta');
});

test('colunasDaMesa: shows dos próximos 20 dias, linhas só das funções presentes, pior estado por função', () => {
  const painel = [
    card('a', '2026-12-22', [{ funcao: 'Voz', estado: 'confirmado' }, { funcao: 'Voz', estado: 'aguardando' }, { funcao: 'Violino', estado: 'vaga' }]),
    card('b', '2026-12-28', [{ funcao: 'Violão', estado: 'confirmado' }]),
    card('c', '2027-02-20', [{ funcao: 'Teclado', estado: 'vaga' }]),
  ];
  const { linhas, colunas } = colunasDaMesa(painel, HOJE);
  assert.deepEqual(colunas.map((c) => c.id), ['a', 'b']);
  assert.deepEqual(linhas.map((l) => l[1]), ['Voz', 'Violão', 'Violino']);
  assert.equal(colunas[0].estados.voz, 'aguardando');
  assert.equal(colunas[0].estados.arcos, 'vaga');
  assert.equal(colunas[0].estados.cordas, undefined, 'função que o show não usa fica como "não precisa"');
  assert.deepEqual([colunas[0].prontos, colunas[0].total], [1, 3]);
});

test('colunasDaMesa: sem shows em 20 dias mostra os próximos (até 7)', () => {
  const painel = Array.from({ length: 9 }, (_, i) => card(`p${i}`, `2027-03-${String(i + 1).padStart(2, '0')}`, [{ funcao: 'Voz', estado: 'confirmado' }]));
  assert.equal(colunasDaMesa(painel, HOJE).colunas.length, 7);
});

test('conflitoNaData acha show não cancelado no mesmo dia', () => {
  const eventos = [ev('a', '2026-12-24'), ev('b', '2026-12-26', { status: 'cancelado' })];
  assert.equal(conflitoNaData(eventos, '2026-12-24')?.id, 'a');
  assert.equal(conflitoNaData(eventos, '2026-12-26'), null);
  assert.equal(conflitoNaData(eventos, ''), null);
});

test('novo pré-contrato: o link leva os dados e a tela de pré-contratos os recebe', () => {
  const url = linkNovoPreContrato({ nome: 'Lívia Prado', data: '2027-02-14', valor: 4500, tipo: 'Casamento', form: 'Trio' });
  assert.match(url, /^\/pre-contratos\?/);
  const params = new URL(url, 'http://x').searchParams;
  assert.deepEqual(formDeNovo(params), { client_name: 'Lívia Prado', event_date: '2027-02-14', agreed_amount: '4500', event_type: 'Casamento', formation: 'Trio' });
  assert.equal(formDeNovo(new URLSearchParams('edit=1')), null);
  assert.deepEqual(formDeNovo(new URLSearchParams('novo=1&data=2027-13-45&valor=abc')), {}, 'valores inválidos não entram');
});

test('escalaDosMeses: a maior coluna fica em 90% da altura, como no artefato', () => {
  const meses = escalaDosMeses([{ key: '2026-07', receitaContratada: 13500 }, { key: '2026-08', receitaContratada: 27000 }, { key: '2026-09', receitaContratada: 0 }]);
  assert.equal(meses[1].h, 0.9);
  assert.equal(meses[0].h, 0.45);
  assert.equal(meses[2].h, 0);
  assert.equal(meses[1].mil, '27');
  assert.equal(meses[0].mil, '13,5');
});

test('buscarShows: por nome ou local, próximos antes dos passados, no máximo 4', () => {
  const eventos = [ev('velho', '2026-11-01', { client_name: 'Ana Velha' }), ev('a', '2027-01-05', { client_name: 'Ana Flores' }), ev('b', '2026-12-23', { location_name: 'Sítio Ana' }), ev('c', '2026-12-24', { client_name: 'Bruno', status: 'cancelado' })];
  assert.deepEqual(buscarShows(eventos, 'ana', HOJE).map((s) => s.id), ['b', 'a', 'velho']);
  assert.equal(buscarShows(eventos, 'bruno', HOJE).length, 0);
  assert.equal(buscarShows(Array.from({ length: 9 }, (_, i) => ev(`x${i}`, '2027-02-01')), '', HOJE).length, 4);
});

test('novo pré-contrato: dados vão pela memória da aba, nunca pela URL', () => {
  definirDonoDaSessao('u1');
  const url = entregarNovoPreContrato({ nome: 'Lívia Prado', data: '2027-02-14', valor: 4500, tipo: 'Casamento', tipoId: 'tp-1', form: 'Septeto',
    receptivo: { horas: 2, form: 'Trio', instrumentos: 'violino, cello' } });
  assert.equal(url, '/pre-contratos?novo=1', 'sem nome, valor ou data na URL');
  const f = formDeNovo(new URLSearchParams('novo=1'));
  assert.deepEqual(f, { client_name: 'Lívia Prado', event_date: '2027-02-14', agreed_amount: '4500', event_type: 'Casamento', event_type_id: 'tp-1',
    formation: 'Septeto', reception_hours: '2', reception_formation: 'Trio', reception_instruments: 'violino, cello' });
  assert.deepEqual(formDeNovo(new URLSearchParams('novo=1')), {}, 'consumido uma vez: recarregar não duplica');
});

test('novo pré-contrato: receptivo desligado não leva horas; formação fora da lista não entra', () => {
  definirDonoDaSessao('u1');
  entregarNovoPreContrato({ nome: 'A', data: '2027-02-14', valor: 10, form: 'Orquestra', receptivo: null });
  const f = formDeNovo(new URLSearchParams('novo=1'));
  assert.equal(f.formation, undefined);
  assert.equal(f.reception_hours, undefined);
  entregarNovoPreContrato({ nome: 'A', data: '2027-02-14', valor: 10, receptivo: { horas: 9, form: 'X' } });
  const g = formDeNovo(new URLSearchParams('novo=1'));
  assert.equal(g.reception_hours, undefined, 'horas fora de 1–6 não entram (o formulário completo aceita 0–6)');
});

test('novo pré-contrato: troca de conta descarta o rascunho entregue', () => {
  definirDonoDaSessao('u1');
  entregarNovoPreContrato({ nome: 'Cliente de u1', data: '2027-02-14', valor: 10 });
  definirDonoDaSessao('u2');
  assert.deepEqual(formDeNovo(new URLSearchParams('novo=1')), {});
});

test('formações: a lista do atalho é a mesma do formulário completo', async () => {
  const { readFileSync } = await import('node:fs');
  assert.deepEqual(FORMACOES, ['Solo', 'Duo', 'Trio', 'Quarteto', 'Quinteto', 'Sexteto', 'Septeto']);
  assert.deepEqual(FORMACOES_RAPIDAS, ['Duo', 'Trio', 'Quarteto']);
  const form = readFileSync(new URL('../app/(admin)/pre-contratos/PreContratosClient.js', import.meta.url), 'utf8');
  assert.match(form, /import \{[^}]*FORMACOES[^}]*\} from '@\/lib\/hoje\/instrumento\.mjs'/);
  assert.doesNotMatch(form, /const FORMATIONS = \[/);
});
