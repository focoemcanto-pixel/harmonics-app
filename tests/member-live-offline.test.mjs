import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveOffline, offlineCandidates, bestPack, isDenied, syncOffline, callLive, PACK_MAX_AGE_MS, refusalReason } from '../lib/membro/live-offline.mjs';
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
  assert.deepEqual(resolveQueued(s3, makeOp('select', { trackId: 't2' }, agora - 25 * 3600000, uid(6)), 'a', agora), { ignored: 'newer' }, '25 h: não venceu (30 dias), mas outro líder escolheu depois');
  assert.deepEqual(resolveQueued(s3, makeOp('select', { trackId: 't2' }, agora - 31 * 86400000, uid(6)), 'a', agora), { ignored: 'expired' }, '31 dias: passou da retenção');
  assert.equal(resolveQueued(s3, makeOp('finish', {}, agora + 3600000, uid(7)), 'a', agora).at, new Date(agora).toISOString(), 'relógio adiantado é limitado');
  assert.deepEqual(resolveQueued({ ...s3, status: 'finished' }, makeOp('select', { trackId: 't2' }, agora, uid(8)), 'a', agora), { ignored: 'finished' });
});

test('envio: em ordem, sem repetir, para na queda, continua depois e nunca trava', async () => {
  const o = createLiveOffline({ storage: mem() }); await o.setOwner('u1'); const t0 = Date.now(); const ops = [makeOp('start', {}, t0 + 1, uid(1)), makeOp('move', { trackId: 't2', direction: 1 }, t0 + 2, uid(2)), makeOp('finish', {}, t0 + 3, uid(3))]; for (const op of ops) await o.push('u1', 'e1', op);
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

test('fila parada além do prazo: a cópia sai, a pendente fica bloqueada (decisão do dono 26/12; antes era apagada)', async () => {
  let agora = Date.parse('2026-12-26T12:00:00Z'); const s = mem(); const o = createLiveOffline({ storage: s, now: () => agora }); await o.setOwner('u1');
  await o.save('u1', 'e1', live()); await o.push('u1', 'e1', makeOp('finish', {}, agora, uid(7)));
  agora += PACK_MAX_AGE_MS + 1; await o.tidy('u1', '2027-01-02');
  assert.equal(s.m.packs.size, 0, 'nada para exibir'); assert.equal(s.m.queues.size, 1, 'a pendente continua, cifrada'); assert.equal(await o.read('u1', 'e1'), null);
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

test('validade de 48 h decidida pelo dono: vence sem validação, renova só com resposta do servidor', async () => {
  assert.equal(PACK_MAX_AGE_MS, 48 * 3600 * 1000);
  let agora = Date.parse('2026-12-26T12:00:00Z'); const o = createLiveOffline({ storage: mem(), now: () => agora }); await o.setOwner('u1'); await o.save('u1', 'e1', live());
  agora += 47 * 3600 * 1000; assert.ok(await o.read('u1', 'e1'), '47 h: ainda vale');
  assert.equal(await o.touch('u1', 'e1'), true, 'servidor respondeu "sem mudança": renova'); agora += 47 * 3600 * 1000; assert.ok(await o.read('u1', 'e1'), 'renovado conta de novo');
  agora += 2 * 3600 * 1000; assert.equal(await o.read('u1', 'e1'), null, 'passou de 48 h sem validação: não aparece'); assert.deepEqual(await o.list('u1'), []);
  assert.equal(await o.touch('u1', 'e1'), false, 'vencido não se renova localmente'); assert.equal(await o.touch('u2', 'e1'), false, 'outra conta não renova');
  // sem servidor (erro de rede ou 5xx) nada é renovado nem apagado
  let t = Date.parse('2026-12-26T12:00:00Z'); const o2 = createLiveOffline({ storage: mem(), now: () => t }); await o2.setOwner('u1'); await o2.save('u1', 'e1', live()); t += 3600 * 1000;
  const base = { userId: 'u1', today: '2026-12-26', store: o2, now: () => t, getSession: async () => ({ access_token: 't', user: { id: 'u1' } }) };
  for (const f of [async () => { throw new TypeError('rede'); }, async () => ({ ok: false, status: 503, json: async () => ({ ok: false }) }), async () => ({ ok: false, status: 504, json: async () => { throw new Error('html'); } })]) {
    await syncOffline({ ...base, eventIds: ['e1'], fetchImpl: f }); const p = await o2.read('u1', 'e1'); assert.ok(p, 'falha passageira não apaga'); assert.equal(p.savedAt, Date.parse('2026-12-26T12:00:00Z'), 'nem renova');
  }
});

test('motivo da recusa é curto e seguro, sem repetir o texto cru do servidor', () => {
  assert.match(refusalReason({ status: 403 }), /não controla mais/); assert.match(refusalReason({ status: 404 }), /não existe mais/);
  assert.match(refusalReason({ status: 409 }), /mudou em outro aparelho/); assert.match(refusalReason({ status: 400 }), /não é mais válida/); assert.equal(refusalReason({ status: 500 }), '');
});

test('recusa enviada em segundo plano (Live fechado) não some calada: fica anotada até o Live abrir', async () => {
  const o = createLiveOffline({ storage: mem() }); await o.setOwner('u1'); await o.save('u1', 'e1', live()); await o.push('u1', 'e1', makeOp('start', {}, Date.now(), uid(5)));
  const base = { userId: 'u1', today: '2026-12-26', store: o, getSession: async () => ({ access_token: 't', user: { id: 'u1' } }) };
  await syncOffline({ ...base, eventIds: [], fetchImpl: async (u, init) => init?.method === 'POST' ? { ok: false, status: 403, json: async () => ({ ok: false, error: 'Apenas o responsável' }) } : { ok: true, status: 200, json: async () => live() } });
  assert.deepEqual(await o.queue('u1', 'e1'), [], 'não fica tentando de novo'); assert.ok(await o.read('u1', 'e1'), 'o palco continua');
  assert.deepEqual(await o.takeRejected('u1', 'e1'), { count: 1, reason: 'você não controla mais esta sessão' }); assert.equal(await o.takeRejected('u1', 'e1'), null, 'mostrada uma vez');
  await o.noteRejected('u1', 'e1', 'x'); await o.setOwner('u2'); assert.equal(await o.takeRejected('u1', 'e1'), null, 'trocar de conta apaga a anotação');
});

test('prazo vencido bloqueia, não apaga alteração pendente; só a cópia de exibição sai (dono 26/12)', async () => {
  let agora = Date.parse('2026-12-26T12:00:00Z'); const st = mem(); const o = createLiveOffline({ storage: st, now: () => agora });
  await o.setOwner('u1'); await o.save('u1', 'e1', live()); await o.push('u1', 'e1', makeOp('start', {}, agora, uid(7))); await o.save('u1', 'e2', live());
  agora += 49 * 3600 * 1000;
  assert.equal(await o.read('u1', 'e1'), null, 'vencida não aparece');
  assert.equal(await st.get('packs', 'u1:e1'), undefined, 'a cópia de exibição (letras, observações) sai do aparelho');
  assert.equal((await o.queue('u1', 'e1')).length, 1, 'a alteração pendente continua guardada');
  assert.ok((await st.get('queues', 'u1:e1')).iv, 'e continua cifrada');
  assert.deepEqual(await o.list('u1'), [], 'listar não mostra vencida'); assert.equal(await st.get('packs', 'u1:e2'), undefined, 'listar também tira a cópia vencida');
  await o.tidy('u1', '2026-12-28'); assert.equal((await o.queue('u1', 'e1')).length, 1, 'a limpeza também preserva a pendente');
  await o.setOwner('u2'); assert.equal(await st.get('queues', 'u1:e1'), undefined, 'outra conta no aparelho: tudo sai');
  // corrida: cópia nova confirmada pelo servidor chega enquanto a vencida é lida; a nova não pode ser apagada
  const o3 = createLiveOffline({ storage: mem(), now: () => agora }); await o3.setOwner('u1'); await o3.save('u1', 'e2', live()); agora += 49 * 3600 * 1000;
  const lendo = o3.read('u1', 'e2'); await o3.save('u1', 'e2', live()); assert.equal(await lendo, null); assert.ok(await o3.read('u1', 'e2'), 'a cópia recém-confirmada continua');
});

test('fila bloqueada só sai depois de leitura autenticada aceita; recusa apaga; falha passageira guarda', async () => {
  const H = 3600 * 1000; const inicio = Date.parse('2026-12-26T12:00:00Z');
  const cenario = async (resposta) => {
    let agora = inicio; const st = mem(); const o = createLiveOffline({ storage: st, now: () => agora });
    await o.setOwner('u1'); await o.save('u1', 'e1', live()); await o.push('u1', 'e1', makeOp('start', {}, agora, uid(8))); agora += 49 * H;
    const ordem = [];
    const fetchImpl = async (u, init) => { const post = init?.method === 'POST'; ordem.push(post ? 'POST' : 'GET'); return post ? { ok: true, status: 200, json: async () => live() } : resposta(); };
    await syncOffline({ userId: 'u1', eventIds: [], today: '2026-12-28', store: o, now: () => agora, getSession: async () => ({ access_token: 't', user: { id: 'u1' } }), fetchImpl });
    return { ordem, fila: await o.queue('u1', 'e1'), pack: await o.read('u1', 'e1') };
  };
  const ok = await cenario(() => ({ ok: true, status: 200, json: async () => live() }));
  assert.equal(ok.ordem[0], 'GET', 'primeiro o servidor confirma o acesso'); assert.ok(ok.ordem.includes('POST'), 'depois a alteração é enviada');
  assert.deepEqual(ok.fila, [], 'enviada'); assert.ok(ok.pack, 'e a cópia é renovada pela resposta do servidor');
  const negado = await cenario(() => ({ ok: false, status: 403, json: async () => ({ ok: false, error: 'Sem acesso a este evento.' }) }));
  assert.ok(!negado.ordem.includes('POST'), 'revogado: nada é enviado'); assert.deepEqual(negado.fila, [], 'revogado: a pendente sai'); assert.equal(negado.pack, null);
  for (const passageira of [() => { throw new TypeError('rede'); }, () => ({ ok: false, status: 503, json: async () => ({ ok: false }) })]) {
    const r = await cenario(passageira);
    assert.ok(!r.ordem.includes('POST'), 'sem confirmação: nada é enviado'); assert.equal(r.fila.length, 1, 'falha passageira: a pendente fica'); assert.equal(r.pack, null, 'e nada aparece');
  }
});

test('servidor (dono 26/12): pendência de até 30 dias vale se nada mais novo de outro líder a contradiz', () => {
  const agora = Date.parse('2027-01-10T20:00:00Z'); const D = 86400000; const s0 = { ...live().session, audit_log: [] };
  const start = makeOp('start', {}, agora - 10 * D, uid(1)); assert.equal(resolveQueued(s0, start, 'a', agora).at, start.at, '10 dias, Live ainda não começou: aplica no horário real');
  const s1 = { ...s0, ...transition(s0, makeOp('start', {}, agora - 3600000, uid(2)), 'b', new Date(agora - 3600000).toISOString(), uid(2)) };
  assert.deepEqual(resolveQueued(s1, start, 'a', agora), { ignored: 'started' }, 'outro líder já começou: não reinicia');
  const s2 = { ...s1, audit_log: [...s1.audit_log, { action: 'select', actor: 'b', at: new Date(agora - 600000).toISOString() }] };
  assert.deepEqual(resolveQueued(s2, makeOp('finish', {}, agora - 1800000, uid(3)), 'a', agora), { ignored: 'newer' }, 'encerrar feito sem rede não derruba o Live que outro líder seguiu conduzindo');
  assert.ok(resolveQueued(s2, makeOp('finish', {}, agora - 300000, uid(4)), 'a', agora).at, 'encerrar depois da última ação dos outros vale');
  const s3 = { ...s1, audit_log: [...s1.audit_log, { action: 'select', actor: 'a', at: new Date(agora - 600000).toISOString() }] };
  assert.ok(resolveQueued(s3, makeOp('finish', {}, agora - 1800000, uid(5)), 'a', agora).at, 'ação posterior do próprio líder não bloqueia');
});

test('retenção máxima de 30 dias: pendência mais velha não aparece, não sai e vira aviso', async () => {
  const D = 86400000; let agora = Date.parse('2026-12-01T12:00:00Z'); const st = mem(); const o = createLiveOffline({ storage: st, now: () => agora });
  await o.setOwner('u1'); await o.push('u1', 'e1', makeOp('move', { trackId: 't2', direction: 1 }, agora, uid(1))); await o.push('u1', 'e1', makeOp('add', { title: 'Bis' }, agora + 20 * D, uid(2)));
  agora += 31 * D;
  assert.deepEqual((await o.queue('u1', 'e1')).map((q) => q.opId), [uid(2)], 'a de 31 dias não aparece nem seria enviada');
  assert.equal(await o.expireOld('u1'), 1);
  assert.deepEqual(await o.takeRejected('u1', 'e1'), { count: 1, reason: 'ficou mais de 30 dias sem conexão' });
  agora += 21 * D; await o.expireOld('u1'); assert.equal(await st.get('queues', 'u1:e1'), undefined, 'quando todas vencem, a fila sai');
  assert.equal((await o.takeRejected('u1', 'e1')).count, 1);
});

test('reconexão: conflito com outro líder vira aviso (sem sobrescrever), repetição vale uma vez e não avisa', async () => {
  const st = mem(); const o = createLiveOffline({ storage: st }); await o.setOwner('u1'); await o.save('u1', 'e1', live());
  await o.push('u1', 'e1', makeOp('select', { trackId: 't2' }, Date.now(), uid(1))); await o.push('u1', 'e1', makeOp('add', { title: 'Bis' }, Date.now(), uid(2)));
  const sent = []; const dropped = [];
  const respostas = { [uid(1)]: { ok: true, ignored: 'newer', session: live().session }, [uid(2)]: { ok: true, repeated: true, session: live().session } };
  await o.flush('u1', 'e1', async (op) => respostas[op.opId], (op, r) => sent.push([op.opId, r]), (op, e) => dropped.push([op.opId, e]));
  assert.deepEqual(await o.queue('u1', 'e1'), [], 'nenhuma é reenviada depois');
  assert.equal(sent.length, 2, 'a tela recebe o estado do servidor nos dois casos');
  assert.deepEqual(dropped.map(([id, e]) => [id, refusalReason(e)]), [[uid(1), 'outro líder mudou depois']], 'só o conflito avisa');
  assert.equal(refusalReason({ ignored: 'finished' }), 'o Live já tinha sido encerrado'); assert.equal(refusalReason({ ignored: 'started' }), 'o Live já tinha começado em outro aparelho');
  // resposta perdida: o mesmo opId volta a ser enviado e o servidor reconhece (idempotência)
  await o.push('u1', 'e1', makeOp('move', { trackId: 't2', direction: 1 }, Date.now(), uid(3))); const ids = []; let n = 0;
  await o.flush('u1', 'e1', async (op) => { ids.push(op.opId); if (!n++) throw new TypeError('resposta perdida'); return { ok: true, repeated: true }; }).catch(() => {});
  assert.equal((await o.queue('u1', 'e1')).length, 1, 'perdeu a resposta: fica para o próximo envio');
  await o.flush('u1', 'e1', async (op) => { ids.push(op.opId); return { ok: true, repeated: true }; });
  assert.deepEqual(ids, [uid(3), uid(3)], 'mesma chave nas duas tentativas'); assert.deepEqual(await o.queue('u1', 'e1'), []);
});

test('aviso de recusa sobrevive à tela montar de novo e só some quando a pessoa dispensa', async () => {
  const o = createLiveOffline({ storage: mem() }); await o.setOwner('u1'); await o.noteRejected('u1', 'e1', 'outro líder mudou depois');
  assert.deepEqual(await o.peekRejected('u1', 'e1'), { count: 1, reason: 'outro líder mudou depois' });
  assert.deepEqual(await o.peekRejected('u1', 'e1'), { count: 1, reason: 'outro líder mudou depois' }, 'consultar não consome');
  await o.clearRejected('u1', 'e1'); assert.equal(await o.peekRejected('u1', 'e1'), null, 'dispensado: some');
});
