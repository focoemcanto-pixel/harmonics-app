import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ocupadosDoPortal } from '../lib/escalas/ocupados-portal.mjs';

test('conflito de data na montagem do portal: mesmo dia, confirmado ou aguardando, outro show', () => {
  const eventos = [
    { eventId: 'e1', eventDate: '2026-12-28', eventTime: '16:30', clientName: 'Show A' },
    { eventId: 'e2', eventDate: '2026-12-28', eventTime: '20:00:00', clientName: 'Show B' },
    { eventId: 'e3', eventDate: '2026-12-29', clientName: 'Outro dia' },
    { eventId: 'e2', eventDate: '2026-12-28', clientName: 'duplicado' },
  ];
  const escalas = [
    { event_id: 'e2', musician_id: 'm1', status: 'confirmed' }, { event_id: 'e2', musician_id: 'm2', status: 'declined' },
    { event_id: 'e2', musician_id: 'm3', status: 'pending' }, { event_id: 'e2', musician_id: 'm4', status: 'confirmed', is_active: false },
    { event_id: 'e3', musician_id: 'm5', status: 'confirmed' }, { event_id: 'e1', musician_id: 'm6', status: 'confirmed' },
  ];
  const o = ocupadosDoPortal(eventos, escalas, 'e1');
  assert.deepEqual([...o.keys()].sort(), ['m1', 'm3']); assert.deepEqual(o.get('m1'), { nome: 'Show B', hora: '20:00' });
  assert.equal(ocupadosDoPortal(eventos, escalas, 'nao-existe').size, 0);
});

test('o portal monta a escala com a montagem do Admin 2.0, sem financeiro e sem links de páginas do Admin', () => {
  const m = fs.readFileSync(new URL('../components/membro/MembroEscalaModal.js', import.meta.url), 'utf8');
  assert.ok(!/<EventoEscalaTab\b/.test(m), 'editor antigo fora do portal');
  assert.ok(m.includes('MontagemEscalaMembro'));
  const p = fs.readFileSync(new URL('../components/membro/amethyst/MontagemEscalaMembro.jsx', import.meta.url), 'utf8');
  assert.ok(p.includes('<EquipeDoShow') && p.includes('hideFinancial') && p.includes('linksAdmin={false}') && p.includes('className="hx-admin'));
  const t = fs.readFileSync(new URL('../components/escalas/MontagemEquipe.jsx', import.meta.url), 'utf8');
  assert.ok(t.includes('linksAdmin ? <Link className="hx-liga" href="/repertorios">'));
});
