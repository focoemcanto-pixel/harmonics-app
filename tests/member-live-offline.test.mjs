import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveOffline, offlineCandidates, bestPack, isDenied, syncOffline, callLive, PACK_MAX_AGE_MS } from '../lib/membro/live-offline.mjs';
import { enqueue, makeOp, overlay, resolveQueued } from '../lib/live/offline-queue.mjs';
import { transition } from '../lib/live/session.mjs';

const mem = () => { const m = Object.fromEntries(['meta', 'keys', 'packs', 'queues'].map((s) => [s, new Map()])); return { m, get: async (s, k) => m[s].get(k), put: async (s, k, v) => void m[s].set(k, v), del: async (s, k) => void m[s].delete(k), all: async (s) => [...m[s].values()], clear: async () => { for (const s of Object.values(m)) s.clear(); } }; };
const T = ['t1', 't2', 't3'].map((id) => ({ id, title: id }));
const live = (extra = {}) => ({ ok: true, canControl: true, role: 'Líder', event: { id: 'e1', title: 'Casamento Sigiloso', date: '2026-12-28' }, session: { status: 'ready', version: 4, tracks: T, current_track_id: 't1', ...extra }, instructions: { general_notes: 'Entrar em silêncio' }, materials: { a: { lyrics: 'letra secreta' } } });
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const erro = (status, denied = false) => Object.assign(new Error('x'), { status, denied });

test('guarda e devolve o Live inteiro só para a mesma conta e o mesmo evento, cifrado', async () => {
  const s = mem(); const o = createLiveOffline({ storage: s }); await o.setOwner('u1');
  assert.equal(await o.save('u1', 'e1', live(), 1500), true);
  const p = await o.read('u1', 'e1'); assert.deepEqual(p.json, live()); assert.equal(p.offset, 1500);
  assert.equal(await o.read('u1', 'e2'), null); assert.equal(await o.read('u2', 'e1'), null);
  const cru = Buffer.from(s.m.packs.get('u1:e1').data).toString('utf8') + JSON.stringify([...s.m.packs.values()].map(({ data, ...r }) => r));
  for (const segredo of ['letra secreta', 'Entrar em silêncio', 'Sigiloso']) assert.ok(!cru.includes(segredo), segredo);
  assert.equal(s.m.keys.get('u1').extractable, false);
  s.m.packs.set('u1:e2', { ...s.m.packs.get('u1:e1'), eventId: 'e2' }); assert.equal(await o.read('u1', 'e2'), null, 'registro trocado de lugar não abre');
});

test('sair, trocar de conta e perder o acesso apagam; gravação atrasada não ressuscita dados', async () => {
  const s = mem(); const o = createLiveOffline({ storage: s }); await o.setOwner('u1'); await o.save('u1', 'e1', live()); await o.push('u1', 'e1', makeOp('select', { trackId: 't2' }));
  const atrasada = o.save('u1', 'e3', live()); await o.wipe(); assert.equal(await atrasada, false);
  assert.deepEqual(Object.values(s.m).map((x) => x.size), [0, 0, 0, 0]); assert.equal(await o.save('u1', 'e1', live()), false);
  await o.setOwner('u1'); await o.save('u1', 'e1', live()); await o.setOwner('u2'); assert.equal(s.m.packs.size + s.m.keys.size, 0);
  await o.save('u2', 'e1', live()); await o.push('u2', 'e1', makeOp('start')); await o.remove('u2', 'e1'); assert.equal(await o.read('u2', 'e1'), null); assert.deepEqual(await o.queue('u2', 'e1'), []);
});

test('pacote vence em 7 dias, evento passado sai e o que tem mudança pendente fica', async () => {
  let agora = Date.parse('2026-12-26T12:00:00Z'); const s = mem(); const o = createLiveOffline({ storage: s, now: () => agora }); await o.setOwner('u1');
  const em = (date) => ({ ...live(), event: { id: 'x', date } });
  await o.save('u1', 'velho', em('2026-12-20')); await o.save('u1', 'pendente', em('2026-12-20')); await o.push('u1', 'pendente', makeOp('finish')); await o.save('u1', 'hoje', em('2026-12-26'));
  await o.tidy('u1', '2026-12-26'); assert.deepEqual([...s.m.packs.values()].map((p) => p.eventId).sort(), ['hoje', 'pendente']);
  agora += PACK_MAX_AGE_MS + 1; assert.equal(await o.read('u1', 'hoje'), null); assert.deepEqual(await o.list('u1'), []);
});

test('sem IndexedDB ou WebCrypto o recurso desliga sem lançar', async () => {
  for (const o of [createLiveOffline({ storage: null }), createLiveOffline({ storage: mem(), subtle: null }), createLiveOffline({ storage: { ...mem(), get: async () => { throw new Error('quota'); } } })]) {
    assert.equal(await o.setOwner('u'), false); assert.equal(await o.save('u', 'e', live()), false); assert.equal(await o.read('u', 'e'), null); assert.deepEqual(await o.queue('u', 'e'), []);
  }
});

test('fila: a tela mostra as ações por cima do servidor e só a última música escolhida segue', () => {
  let q = []; for (const op of [makeOp('start', {}, 1000, uid(1)), makeOp('select', { trackId: 't2' }, 2000, uid(2)), makeOp('add', { title: 'Extra', afterId: 't1' }, 3000, uid(3)), makeOp('select', { trackId: 't3' }, 4000, uid(4)), makeOp('move', { trackId: 't3', direction: -1 }, 5000, uid(5))]) q = enqueue(q, op);
  assert.deepEqual(q.map((o) => o.opId), [1, 3, 4, 5].map(uid));
  const base = live(); const v = overlay(base, q);
  assert.equal(v.session.status, 'live'); assert.equal(v.session.started_at, new Date(1000).toISOString()); assert.equal(v.session.current_track_id, 't3');
  assert.deepEqual(v.session.tracks.map((t) => t.id), ['t1', uid(3), 't3', 't2']); assert.equal(v.session.version, 4, 'a versão continua sendo a do servidor');
  assert.equal(base.session.tracks.length, 3); assert.equal(overlay(base, []), base);
  assert.deepEqual(enqueue([], makeOp('material', { text: 'x' })), [], 'editar o acervo compartilhado não entra na fila');
});

test('servidor: a mesma ação duas vezes vale uma, o horário real é preservado e a mais recente vence', () => {
  const agora = Date.parse('2026-12-28T20:00:00Z'); const s0 = { ...live().session, audit_log: [] };
  const start = makeOp('start', {}, agora - 30 * 60000, uid(1)); const r = resolveQueued(s0, start, 'a', agora); assert.equal(r.at, start.at);
  const s1 = { ...s0, ...transition(s0, start, 'a', r.at, 'n') }; assert.equal(s1.started_at, start.at); assert.deepEqual(resolveQueued(s1, start, 'a', agora), { done: true });
  assert.deepEqual(resolveQueued(s1, makeOp('start', {}, agora, uid(9)), 'b', agora), { ignored: 'started' });
  const add = makeOp('add', { title: 'Bis', afterId: 't2' }, agora - 1000, uid(2)); const s2 = { ...s1, ...transition(s1, add, 'a', resolveQueued(s1, add, 'a', agora).at, add.opId) };
  assert.deepEqual(s2.tracks.map((t) => t.id), ['t1', 't2', uid(2), 't3']); assert.deepEqual(resolveQueued({ ...s2, audit_log: [] }, add, 'a', agora), { done: true });
  const s3 = { ...s2, audit_log: [...s2.audit_log, { action: 'select', actor: 'b', at: new Date(agora - 500).toISOString() }, { action: 'move', actor: 'b', at: new Date(agora - 500).toISOString() }] };
  assert.deepEqual(resolveQueued(s3, makeOp('select', { trackId: 't2' }, agora - 900, uid(3)), 'a', agora), { ignored: 'newer' });
  assert.ok(resolveQueued(s3, makeOp('select', { trackId: 't2' }, agora - 100, uid(3)), 'a', agora).at);
  assert.deepEqual(resolveQueued(s3, makeOp('move', { trackId: 't2', direction: 1 }, agora - 900, uid(4)), 'a', agora), { ignored: 'newer' });
  assert.deepEqual(resolveQueued(s3, makeOp('select', { trackId: 'sumiu' }, agora, uid(5)), 'a', agora), { ignored: 'missing' });
  assert.deepEqual(resolveQueued(s3, makeOp('select', { trackId: 't2' }, agora - 25 * 3600000, uid(6)), 'a', agora), { ignored: 'expired' });
  assert.equal(resolveQueued(s3, makeOp('finish', {}, agora + 3600000, uid(7)), 'a', agora).at, new Date(agora).toISOString(), 'relógio adiantado é limitado');
  assert.deepEqual(resolveQueued({ ...s3, status: 'finished' }, makeOp('select', { trackId: 't2' }, agora, uid(8)), 'a', agora), { ignored: 'finished' });
});

test('envio: em ordem, sem repetir, para na queda, continua depois e nunca trava', async () => {
  const o = createLiveOffline({ storage: mem() }); await o.setOwner('u1'); const ops = [makeOp('start', {}, 1, uid(1)), makeOp('move', { trackId: 't2', direction: 1 }, 2, uid(2)), makeOp('finish', {}, 3, uid(3))]; for (const op of ops) await o.push('u1', 'e1', op);
  const visto = []; let queda = true; const send = async (op) => { visto.push([op.opId, op.queued]); if (op.action === 'move' && queda) { queda = false; throw new TypeError('rede'); } return { ok: true }; };
  await assert.rejects(o.flush('u1', 'e1', send)); assert.deepEqual((await o.queue('u1', 'e1')).map((q) => q.opId), [uid(2), uid(3)]);
  await Promise.all([o.flush('u1', 'e1', send), o.flush('u1', 'e1', send)]); assert.deepEqual(visto.map((v) => v[0]), [1, 2, 2, 3].map(uid)); assert.deepEqual(await o.queue('u1', 'e1'), []);
  for (const op of ops) await o.push('u1', 'e1', op); let n = 0; await o.flush('u1', 'e1', async (op) => { if (op.action === 'start' && ++n < 3) throw erro(409); if (op.action === 'move') throw erro(400); }); assert.deepEqual(await o.queue('u1', 'e1'), []);
  await o.save('u1', 'e1', live()); await o.push('u1', 'e1', ops[0]); await assert.rejects(o.flush('u1', 'e1', async () => { throw erro(403, true); })); assert.equal(await o.read('u1', 'e1'), null); assert.deepEqual(await o.queue('u1', 'e1'), []);
  // Ação recusada (deixou de ser líder, música apagada) sai da fila sem apagar o palco; conflito que não passa em 3 tentativas também sai.
  await o.save('u1', 'e1', live()); for (const op of ops) await o.push('u1', 'e1', op); const enviados = [];
  const avisos = []; await o.flush('u1', 'e1', async (op) => { enviados.push(op.action); if (op.action === 'start') throw erro(403); if (op.action === 'move') throw erro(409); if (op.action === 'finish') throw erro(404); }, () => {}, (op, e) => avisos.push([op.action, e.status]));
  assert.deepEqual(await o.queue('u1', 'e1'), []); assert.deepEqual(avisos, [['start', 403], ['move', 409], ['finish', 404]], 'a tela fica sabendo de cada ação que não valeu'); assert.ok(await o.read('u1', 'e1'), 'o palco continua'); assert.deepEqual(enviados, ['start', 'move', 'move', 'move', 'finish']);
});

test('fila parada há mais de 7 dias sai junto com o pacote', async () => {
  let agora = Date.parse('2026-12-26T12:00:00Z'); const s = mem(); const o = createLiveOffline({ storage: s, now: () => agora }); await o.setOwner('u1');
  await o.save('u1', 'e1', live()); await o.push('u1', 'e1', makeOp('finish', {}, agora, uid(7)));
  agora += PACK_MAX_AGE_MS + 1; await o.tidy('u1', '2027-01-02'); assert.equal(s.m.packs.size + s.m.queues.size, 0);
});

test('acesso tirado com o evento fora da agenda: a reconexão confere o que está guardado e apaga', async () => {
  let agora = Date.now(); const o = createLiveOffline({ storage: mem(), now: () => agora }); await o.setOwner('u1');
  const base = { userId: 'u1', today: '2026-12-26', store: o, now: () => agora, getSession: async () => ({ access_token: 't', user: { id: 'u1' } }) };
  await o.save('u1', 'fora', live()); await o.save('u1', 'segue', live()); agora += 3600000; const pedidos = [];
  await syncOffline({ ...base, eventIds: [], fetchImpl: async (u) => { pedidos.push(u); return u.endsWith('fora') ? { ok: false, status: 403, json: async () => ({ ok: false }) } : { ok: true, status: 200, json: async () => live() }; } });
  assert.deepEqual(pedidos.sort(), ['/api/membro/live/fora', '/api/membro/live/segue']); assert.equal(await o.read('u1', 'fora'), null); assert.ok(await o.read('u1', 'segue'));
});

test('recusa de uma ação não é perda de acesso: só a leitura recusada apaga', async () => {
  const getSession = async () => ({ access_token: 't', user: { id: 'u1' } }); const r403 = async () => ({ ok: false, status: 403, json: async () => ({ ok: false, error: 'Apenas o responsável' }) });
  const e1 = await callLive({ eventId: 'e1', body: { action: 'start' }, getSession, userId: 'u1', fetchImpl: r403 }).catch((e) => e); assert.equal(e1.status, 403); assert.equal(e1.denied, false);
  const e2 = await callLive({ eventId: 'e1', getSession, userId: 'u1', fetchImpl: r403 }).catch((e) => e); assert.equal(e2.denied, true);
});

test('pré-carga silenciosa: só eventos próprios, um por vez, e só a recusa do nosso servidor apaga', async () => {
  const hoje = '2026-12-26'; const ev = (eventId, eventDate, extra = {}) => ({ eventId, eventDate, inviteStatus: 'confirmed', ...extra });
  const itens = [ev('b', '2026-12-30'), ev('a', '2026-12-26'), ev('a', '2026-12-26'), ev('geral', hoje, { isGlobalAgenda: true }), ev('conv', hoje, { inviteStatus: 'pending' }), ev('canc', hoje, { eventStatus: 'cancelado' }), ev('longe', '2027-02-01'), ev('passou', '2026-12-20')];
  assert.deepEqual(offlineCandidates(itens, hoje), ['a', 'b']);
  assert.equal(bestPack([{ eventId: 'b', date: '2026-12-30' }, { eventId: 'a', date: hoje }, { eventId: 'p', date: '2026-12-25' }], hoje), 'a'); assert.equal(bestPack([{ eventId: 'p', date: '2026-12-25' }], hoje), 'p'); assert.equal(bestPack([], hoje), null);
  assert.equal(isDenied(404, {}), false); assert.equal(isDenied(404, { ok: false }), true); assert.equal(isDenied(200, {}), false); assert.equal(isDenied(503, { ok: false }), false);
  const o = createLiveOffline({ storage: mem() }); const base = { userId: 'u1', today: hoje, store: o, getSession: async () => ({ access_token: 't', user: { id: 'u1' } }) }; const pedidos = [];
  await syncOffline({ ...base, eventIds: ['a', 'b'], fetchImpl: async (u) => { pedidos.push(u); return { ok: true, status: 200, json: async () => live() }; } }); assert.deepEqual(pedidos, ['/api/membro/live/a', '/api/membro/live/b']); assert.ok(await o.read('u1', 'a'));
  const depois = { ...base, now: () => Date.now() + 3600000 };
  await syncOffline({ ...depois, eventIds: ['a'], fetchImpl: async () => ({ ok: false, status: 404, json: async () => { throw new Error('html'); } }) }); assert.ok(await o.read('u1', 'a'), 'página de Wi-Fi não apaga');
  await syncOffline({ ...depois, eventIds: ['a'], fetchImpl: async () => ({ ok: false, status: 403, json: async () => ({ ok: false }) }) }); assert.equal(await o.read('u1', 'a'), null);
});
