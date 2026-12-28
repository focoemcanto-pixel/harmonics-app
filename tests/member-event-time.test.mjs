import test from 'node:test';
import assert from 'node:assert/strict';
import { faseNoTempo, minutosDepois, duracaoPrevista, CERIMONIA_MIN, FOLGA_MIN } from '../lib/membro/event-time.mjs';
import { createRealCore } from '../lib/membro/amethyst-nucleo.mjs';

const d = (s) => new Date(s);
test('cerimônia sem serviços: 16h marcado, 16h30 real, às 16h40 ainda em andamento (relato do dono)', () => {
  assert.equal(faseNoTempo(d('2026-12-28T16:00'), d('2026-12-28T16:40'), {}).fase, 'andamento');
  assert.equal(faseNoTempo(d('2026-12-28T16:00'), d('2026-12-28T17:10'), {}).fase, 'encerrando');
  assert.equal(faseNoTempo(d('2026-12-28T16:00'), d('2026-12-28T17:31'), {}).fase, 'fim');
  assert.equal(faseNoTempo(d('2026-12-28T16:00'), d('2026-12-28T15:59'), {}).fase, 'antes');
});
test('receptivo estende o término; antessala não', () => {
  const item = { serviceSpecs: [{ kind: 'primary', label: 'Cerimônia', duration_minutes: null }, { kind: 'antessala', label: 'Antessala', duration_minutes: 30 }, { kind: 'reception', label: 'Receptivo', duration_minutes: 120 }] };
  assert.equal(minutosDepois(item), 120); assert.equal(duracaoPrevista(item), CERIMONIA_MIN + 120);
  assert.equal(faseNoTempo(d('2026-12-28T16:00'), d('2026-12-28T18:30'), item).fase, 'andamento');
});
test('sem serviceSpecs usa as horas de receptivo do evento', () => {
  assert.equal(minutosDepois({ hasReception: true, receptionHours: 2 }), 120);
  assert.equal(minutosDepois({ hasReception: false, receptionHours: 2 }), 0);
});
test('virada de dia: evento 23h com receptivo de 2 h segue em andamento à 0h30', () => {
  assert.equal(faseNoTempo(d('2026-12-31T23:00'), d('2027-01-01T00:30'), { hasReception: true, receptionHours: 2 }).fase, 'andamento');
});
test('núcleo: evento das 16h às 16h40 fica "Em andamento" (não vai para Concluídos); status concluído e cancelado prevalecem', () => {
  const ev = (n, o = {}) => ({ id: 'c' + n, eventId: 'e' + n, clientName: 'Cliente ' + n, eventDate: '2026-12-28', eventTime: '16:00', inviteStatus: 'confirmed', isPersonalInvite: true, eventStatus: o.status || 'active', isDone: !!o.done, serviceSpecs: [], repertorioItems: [] });
  const C = createRealCore({ member: { id: 'm', name: 'Ana', workspace_id: 'w' }, now: '2026-12-28T16:40:00-03:00', agendaItems: [ev(1), ev(2, { done: true }), ev(3, { status: 'cancelled' })], pendentes: [], recusados: [], repertorios: [], scaleRows: [] }, {}, null);
  assert.equal(C.tempo(C.ev('e1')).fase, 'andamento'); assert.equal(C.feito(C.ev('e1')), false); assert.equal(C.ativo(C.ev('e1')), true);
  const e1 = C.ev('e1'); assert.equal(C.tempo({ ...e1, concluidoStatus: true }).fase, 'concluido'); assert.equal(C.tempo({ ...e1, cancelado: true }).fase, 'cancelado');
  assert.equal(C.fimPrevisto(C.ev('e1')).getHours(), 17);
  assert.ok(FOLGA_MIN >= 30);
});
