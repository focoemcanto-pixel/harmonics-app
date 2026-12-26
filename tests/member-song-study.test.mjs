import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { studyKey, markStudy, isStudied, studyBatch, mergeStudy, parseStudyItems, syncStudy, STUDY_BATCH } from '../lib/membro/song-study.mjs';
import { createRealCore } from '../lib/membro/amethyst-nucleo.mjs';
const E = '11111111-1111-4111-8111-111111111111', F = '22222222-2222-4222-8222-222222222222';
const K = studyKey({ titulo: 'Ave María', artista: 'Schubert' });

test('a chave segue a música, não o item nem a grafia', () => {
  assert.equal(K, studyKey({ titulo: ' ave  maria ', artista: 'SCHUBERT' }));
  assert.notEqual(K, studyKey({ titulo: 'Ave Maria', artista: 'Gounod' }));
  assert.notEqual(studyKey({ titulo: '(sem título)', momento: 'Antessala' }), studyKey({ titulo: '', momento: 'Saída' }));
});
test('marcar e desmarcar entra na fila; demonstração não sobe', () => {
  let s = markStudy({}, E, K, 1000); assert.ok(isStudied(s, E, K)); assert.equal(isStudied(s, F, K), false);
  assert.deepEqual(studyBatch(s), [{ event_id: E, song_key: K, studied: true, changed_at: new Date(1000).toISOString() }]);
  s = markStudy(s, E, K, 2000); assert.equal(isStudied(s, E, K), false); assert.equal(studyBatch(s)[0].studied, false);
  assert.deepEqual(studyBatch(markStudy({}, 'ev-demo', K)), []);
});
test('servidor traz o outro aparelho; mudança local ainda na fila vence', () => {
  const k2 = studyKey({ titulo: 'Outra' }); let s = markStudy({}, E, K, 1000); const enviados = studyBatch(s);
  s = markStudy(s, E, K, 1500); // desmarcou enquanto o envio estava no ar
  s = { ...s, ...mergeStudy(s, [{ event_id: E, song_key: K, studied: true }, { event_id: F, song_key: k2, studied: true }], enviados) };
  assert.equal(isStudied(s, E, K), false); assert.ok(isStudied(s, F, k2)); assert.equal(studyBatch(s).length, 1);
  s = mergeStudy(s, [{ event_id: E, song_key: K, studied: false }, { event_id: F, song_key: k2, studied: false }], studyBatch(s));
  assert.deepEqual(s, { estudadas: {}, estudoFila: {} });
});
test('o servidor recusa corpo fora do formato', () => {
  const ok = { event_id: E, song_key: K, studied: true, changed_at: '2026-12-26T12:00:00Z' };
  assert.equal(parseStudyItems({ items: [ok] }).length, 1);
  for (const ruim of [{}, { items: [] }, { items: [{ ...ok, event_id: 'x' }] }, { items: [{ ...ok, studied: 1 }] }, { items: [{ ...ok, song_key: 'livre' }] }, { items: [{ ...ok, changed_at: 'ontem' }] }, { items: Array(STUDY_BATCH + 1).fill(ok) }]) assert.equal(parseStudyItems(ruim), null);
  assert.equal('contact_id' in parseStudyItems({ items: [{ ...ok, contact_id: F }] })[0], false);
});
test('ciclo: sobe a fila em lotes, lê o estado; falha não perde nada', async () => {
  let estado = {}; for (let i = 0; i < STUDY_BATCH + 5; i++) estado = markStudy(estado, E, studyKey({ titulo: 'Música ' + i }), 1000 + i);
  const banco = new Map(); const pedidos = [];
  const fetchImpl = async (u, o = {}) => { pedidos.push(o.method || 'GET'); assert.equal(o.headers.Authorization, 'Bearer T'); if (o.method === 'POST') { for (const i of JSON.parse(o.body).items) banco.set(i.event_id + i.song_key, i); return { ok: true, json: async () => ({ ok: true }) }; } return { ok: true, json: async () => ({ ok: true, rows: [...banco.values()] }) }; };
  const base = { ler: () => estado, aplicar: (p) => { estado = { ...estado, ...p }; }, workspaceId: 'w', getSession: async () => ({ access_token: 'T' }) };
  assert.equal(await syncStudy({ ...base, fetchImpl: async () => ({ ok: false, status: 503 }) }), false); assert.equal(Object.keys(estado.estudoFila).length, STUDY_BATCH + 5);
  assert.equal(await syncStudy({ ...base, fetchImpl, vigente: () => false }), false); assert.equal(Object.keys(estado.estudoFila).length, STUDY_BATCH + 5);
  pedidos.length = 0; assert.equal(await syncStudy({ ...base, fetchImpl }), true);
  assert.deepEqual(pedidos, ['POST', 'POST', 'GET']); assert.deepEqual(estado.estudoFila, {}); assert.equal(Object.keys(estado.estudadas).length, STUDY_BATCH + 5);
});
test('núcleo: a marca sobrevive ao repertório recriado, a antiga por id é convertida e sair limpa', () => {
  const item = (itemId) => ({ eventId: E, inviteStatus: 'confirmed', eventDate: '2099-01-10', eventTime: '16:00', clientName: 'Ana', repertorioItems: [{ id: itemId, musica: 'Ave Maria', artists: 'Schubert', momento: 'Cortejo' }] });
  const nucleo = (itemId, S, acoes = {}) => createRealCore({ member: { id: 'm', workspace_id: 'w', name: 'Bia' }, agendaItems: [item(itemId)], repertorios: [{ eventId: E }], pendentes: [], recusados: [], scaleRows: [] }, acoes, null, S);
  const S = { estudadas: { [E + ':' + E + ':a1']: 1 } }; const a = nucleo('a1', S); const mid = (c) => c.musicasDe(c.ev(E))[0].id;
  assert.ok(a.estudada(E, mid(a))); assert.equal(Object.keys(S.estudadas).length, 1); assert.equal(studyBatch(S).length, 1);
  let avisos = 0; const b = nucleo('zz9', S, { estudo: () => avisos++ }); assert.ok(b.estudada(E, mid(b))); assert.deepEqual(b.progresso(b.ev(E)), { feitas: 1, total: 1 });
  b.marcarEstudada(E, mid(b)); assert.equal(avisos, 1); assert.equal(b.estudada(E, mid(b)), false);
  b.sair(); assert.deepEqual([S.estudadas, S.estudoFila], [{}, {}]);
});
test('rota e banco: contato vem da sessão; tabela fechada a anon/authenticated', () => {
  const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  const rota = ler('app/api/membro/song-study/route.js'), sql = ler('supabase/migrations/20261226140000_member_song_study.sql');
  assert.ok(rota.includes('resolveOwnAvailabilityContact(db, request, { write })')); assert.ok(rota.includes('p_contact_id: contact.id')); assert.ok(rota.includes(".eq('contact_id', contact.id)")); assert.ok(!/body\.contact|searchParams\.get\('contact/.test(rota));
  assert.ok(sql.includes('enable row level security')); assert.ok(sql.includes('revoke all on public.member_song_study from public,anon,authenticated')); assert.ok(sql.includes('revoke all on function public.member_song_study_put(uuid,jsonb) from public,anon,authenticated')); assert.ok(!/create policy/i.test(sql));
});
