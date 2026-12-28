import test from 'node:test';
import assert from 'node:assert/strict';
import { vagasDaEscala, scaleCoverage, funcoesNormalizadas } from '../lib/escalas/coverage-policy.mjs';

const eq = [
  { musician_id: 'a', musician_name: 'Ana', role: 'Vocal Masculino', status: 'confirmed' },
  { musician_id: 'b', musician_name: 'Bia', role: 'Pianista', status: 'confirmed' },
  { musician_id: 'c', musician_name: 'Caio', role: 'Violinista', status: 'pending' },
];

test('vagas: nomes diferentes da mesma função casam (vocal masculino = voz, pianista = teclado, violinista = violino)', () => {
  const v = vagasDaEscala({ servicos: [{ label: 'Cerimônia', roles: ['Voz', 'Piano', 'Violino'], formation: 'Trio' }], equipe: eq });
  assert.deepEqual(v.map((x) => [x.funcao, x.estado, x.item?.musician_id]), [['teclado', 'confirmado', 'b'], ['violino', 'aguardando', 'c'], ['voz', 'confirmado', 'a']]);
  assert.ok(v.every((x) => x.grupo === ''));
});

test('vagas: cerimônia e receptivo são requisitos separados; o mesmo músico cobre os dois', () => {
  const v = vagasDaEscala({ servicos: [{ label: 'Cerimônia', roles: ['Voz', 'Piano', 'Violino'], formation: 'Trio' }, { label: 'Receptivo', roles: ['Voz', 'Piano'], formation: 'Duo' }], equipe: eq });
  assert.equal(v.length, 5); assert.equal(v.filter((x) => x.estado === 'vaga').length, 0);
  assert.deepEqual([...new Set(v.map((x) => x.grupo))], ['Cerimônia', 'Receptivo']);
});

test('vagas: sem serviços, usa os instrumentos e a formação do evento (mesma regra da cobertura)', () => {
  const v = vagasDaEscala({ servicos: [], evento: { instruments: 'Voz, Violino', formation: 'Trio' }, equipe: eq.slice(0, 1) });
  assert.deepEqual(v.map((x) => [x.funcao, x.estado]), [['violino', 'vaga'], ['voz', 'confirmado'], ['músico', 'vaga']]);
});

test('vagas e indicador de cobertura concordam: completo ⇔ nenhuma vaga', () => {
  const member = { isAdmin: true };
  const item = { eventId: 'e', isGlobalAgenda: true, serviceSpecs: [{ label: 'Cerimônia', roles: ['Voz', 'Piano', 'Violino'], formation: 'Trio' }] };
  const rows = eq.map((r) => ({ ...r, event_id: 'e' }));
  assert.equal(scaleCoverage(item, rows, member).state, 'complete');
  assert.equal(vagasDaEscala({ servicos: item.serviceSpecs, equipe: rows }).filter((x) => x.estado === 'vaga').length, 0);
  const sem = rows.slice(0, 2);
  assert.equal(scaleCoverage(item, sem, member).state, 'partial');
  assert.deepEqual(vagasDaEscala({ servicos: item.serviceSpecs, equipe: sem }).filter((x) => x.estado === 'vaga').map((x) => x.funcao), ['violino']);
});

test('vagas: técnico de som e recusados não ocupam função', () => {
  const v = vagasDaEscala({ servicos: [{ label: 'C', roles: ['Voz'], formation: 'Solo' }], equipe: [{ musician_id: 's', role: 'Técnico de som', status: 'confirmed' }, { musician_id: 'r', role: 'Voz', status: 'declined' }] });
  assert.deepEqual(v.filter((x) => !x.tecnica).map((x) => x.estado), ['vaga']);
  // o técnico aparece no quadro como técnica, sem cobrir a função musical
  assert.deepEqual(v.filter((x) => x.tecnica).map((x) => [x.funcao, x.item.musician_id]), [['som', 's']]);
});

test('nomes de instrumentista equivalem ao instrumento (violoncelista = violoncelo, flautista = flauta…)', () => {
  for (const [a, b] of [['Violoncelista', 'violoncelo'], ['Cello', 'violoncelo'], ['Flautista', 'flauta'], ['Violista', 'viola'], ['Harpista', 'harpa'], ['Trompetista', 'trompete']]) {
    assert.deepEqual(funcoesNormalizadas(a), [b], a);
  }
  const vagas = vagasDaEscala({ servicos: [{ label: 'Receptivo', formation: 'Duo', roles: ['Violoncelista', 'Flautista'] }], equipe: [
    { musician_id: 'c', status: 'confirmed', role: 'Violoncelo' }, { musician_id: 'f', status: 'pending', role: 'Flauta' }] });
  assert.deepEqual(vagas.map((v) => v.estado), ['confirmado', 'aguardando']);
});

test('todo integrante escalado aparece no quadro: técnica (som) e quem não ocupa função prevista', () => {
  const vagas = vagasDaEscala({ evento: { formation: 'Trio', instruments: 'Voz, Violino, Teclado' }, equipe: [
    { musician_id: 'a', status: 'confirmed', role: 'Vocal Masculino' }, { musician_id: 'b', status: 'confirmed', role: 'Violino' },
    { musician_id: 'c', status: 'confirmed', role: 'Piano' }, { musician_id: 'd', status: 'confirmed', role: 'Som' },
    { musician_id: 'e', status: 'pending', role: 'Sax' }, { musician_id: 'x', status: 'declined', role: 'Violão' }] });
  const ids = vagas.filter((v) => v.item).map((v) => v.item.musician_id).sort();
  assert.deepEqual(ids, ['a', 'b', 'c', 'd', 'e']);
  const som = vagas.find((v) => v.item?.musician_id === 'd'); assert.equal(som.funcao, 'som'); assert.equal(som.tecnica, true); assert.equal(som.estado, 'confirmado');
  const sax = vagas.find((v) => v.item?.musician_id === 'e'); assert.equal(sax.funcao, 'sax'); assert.equal(sax.extra, true); assert.equal(sax.estado, 'aguardando');
  assert.equal(vagas.filter((v) => v.estado === 'confirmado').length, 4);
  assert.equal(vagas.filter((v) => v.estado === 'vaga').length, 0);
});
