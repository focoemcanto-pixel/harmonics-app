import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { homologacaoPermitida } from '../lib/membro/homologacao-host.mjs';
import { fixtures } from '../lib/membro/homologacao-fixtures.mjs';
import { createRealCore } from '../lib/membro/amethyst-nucleo.mjs';

test('homologação: só local e prévias de ramo; produção e outros endereços dão 404', () => {
  for (const h of ['localhost:4321', '127.0.0.1', 'claude-membro2-cortejo-amethyst-harmonics-app.focoemcanto.workers.dev']) assert.equal(homologacaoPermitida(h), true, h);
  for (const h of ['app.bandaharmonics.com', 'harmonics-app.focoemcanto.workers.dev', 'claude-x-harmonics-app.focoemcanto.workers.dev.evil.com', 'evil.com', '', null]) assert.equal(homologacaoPermitida(h), false, String(h));
  const pg = fs.readFileSync(new URL('../app/membro-homologacao/page.js', import.meta.url), 'utf8');
  assert.ok(pg.includes('if (!homologacaoPermitida(') && pg.includes('notFound()'));
});
test('homologação: o evento das 16h muda de estado com o relógio (antes, em andamento, encerrando, concluído)', () => {
  const fase = (momento) => { const d = fixtures({ hoje: '2027-01-10', momento }); const C = createRealCore(d, {}, null); return C.tempo(C.ev(d.agendaItems[0].eventId)).fase; };
  assert.deepEqual(['antes', 'andamento', 'encerrando', 'concluido'].map(fase), ['hoje', 'andamento', 'encerrando', 'concluido']);
});
test('homologação: dados fictícios cobrem traje com fotos, receptivo, global, cancelado, convite, escala e alertas do gestor', () => {
  const d = fixtures({ hoje: '2027-01-10', papel: 'gestor' }); const C = createRealCore(d, {}, null);
  assert.equal(d.trajes.length, 2); assert.ok(d.trajes.every((t) => t.imagens.masculino && fs.existsSync(new URL('../public' + t.imagens.masculino, import.meta.url)) && fs.existsSync(new URL('../public' + t.imagens.feminino, import.meta.url))));
  assert.ok(C.ev(d.agendaItems[1].eventId).servicos.some((s) => s.tipo === 'reception' && s.formacao === 'Duo'));
  assert.equal(C.ev(d.agendaItems[3].eventId), undefined, 'cancelado fica fora da agenda, como na regra atual (authorizedEvents)');
  assert.equal(d.pendentes.length, 1); assert.ok(C.D.historico.length >= 5);
  assert.ok(C.montaEscala());
  assert.equal(createRealCore(fixtures({ hoje: '2027-01-10' }), {}, null).montaEscala(), false);
  assert.ok(!JSON.stringify(d).match(/@(?!exemplo\.com)[a-z]+\.[a-z]/i), 'nenhum e-mail real nos dados');
});
