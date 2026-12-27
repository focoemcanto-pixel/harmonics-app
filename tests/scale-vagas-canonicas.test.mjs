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
  assert.deepEqual(v.map((x) => x.estado), ['vaga']);
});

test('nomes de instrumentista equivalem ao instrumento (violoncelista = violoncelo, flautista = flauta…)', () => {
  for (const [a, b] of [['Violoncelista', 'violoncelo'], ['Cello', 'violoncelo'], ['Flautista', 'flauta'], ['Violista', 'viola'], ['Harpista', 'harpa'], ['Trompetista', 'trompete']]) {
    assert.deepEqual(funcoesNormalizadas(a), [b], a);
  }
  const vagas = vagasDaEscala({ servicos: [{ label: 'Receptivo', formation: 'Duo', roles: ['Violoncelista', 'Flautista'] }], equipe: [
    { musician_id: 'c', status: 'confirmed', role: 'Violoncelo' }, { musician_id: 'f', status: 'pending', role: 'Flauta' }] });
  assert.deepEqual(vagas.map((v) => v.estado), ['confirmado', 'aguardando']);
});
