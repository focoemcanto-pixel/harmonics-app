import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { prefetchLive, takeLiveSeed, putLiveSeed, clearLiveSeeds, nextLiveCandidate, LIVE_SEED_TTL } from '../lib/membro/live-prefetch.mjs';

const sessao = (id) => async () => ({ user: { id }, access_token: 'tok-' + id });
const resposta = (corpo, ok = true) => ({ ok, json: async () => corpo });
const live = (versao = 3) => ({ ok: true, canControl: false, role: 'Vocal', session: { version: versao, tracks: [{ id: 't1' }] }, serverNow: '2026-12-26T12:00:00Z' });

test('pré-leitura guarda a resposta só para a conta e o evento pedidos, com o token da sessão', async () => {
  clearLiveSeeds(); const chamadas = [];
  const ok = await prefetchLive({ eventId: 'e 1', getSession: sessao('u1'), fetchImpl: async (u, o) => { chamadas.push([u, o.headers.Authorization, o.method, o.cache]); return resposta(live()); } });
  assert.equal(ok, true);
  assert.deepEqual(chamadas, [['/api/membro/live/e%201', 'Bearer tok-u1', undefined, 'no-store']]); // GET, sem corpo: leitura pura
  assert.equal(takeLiveSeed('u1', 'e 1').session.version, 3);
  assert.equal(takeLiveSeed('u2', 'e 1'), null, 'outra conta não enxerga');
  assert.equal(takeLiveSeed('u1', 'e2'), null, 'outro evento não enxerga');
});

test('sem permissão, erro de rede ou sem sessão: nada fica guardado e nada lança', async () => {
  clearLiveSeeds();
  assert.equal(await prefetchLive({ eventId: 'e1', getSession: sessao('u1'), fetchImpl: async () => resposta({ ok: false, error: 'Sem acesso.' }, false) }), false);
  assert.equal(await prefetchLive({ eventId: 'e1', getSession: sessao('u1'), fetchImpl: async () => { throw new Error('rede'); } }), false);
  assert.equal(await prefetchLive({ eventId: 'e1', getSession: async () => null, fetchImpl: async () => resposta(live()) }), false);
  assert.equal(takeLiveSeed('u1', 'e1'), null);
  // perdeu o acesso depois de ter semente: a semente antiga é apagada
  putLiveSeed('u1', 'e1', live(), 1000);
  assert.equal(await prefetchLive({ eventId: 'e1', getSession: sessao('u1'), now: () => 1000 + 60000, fetchImpl: async () => resposta({ ok: false }, false) }), false);
  assert.equal(takeLiveSeed('u1', 'e1', 1000 + 60000), null);
});

test('semente vence em 5 minutos, some ao trocar de conta e é renovada pela versão conhecida', async () => {
  clearLiveSeeds(); putLiveSeed('u1', 'e1', live(7), 0);
  assert.ok(takeLiveSeed('u1', 'e1', LIVE_SEED_TTL - 1));
  const urls = [];
  assert.equal(await prefetchLive({ eventId: 'e1', getSession: sessao('u1'), now: () => 120000, fetchImpl: async (u) => { urls.push(u); return resposta({ ok: true, unchanged: true, canControl: true, role: 'Líder', serverNow: 'x' }); } }), true);
  assert.deepEqual(urls, ['/api/membro/live/e1?knownVersion=7']);
  const s = takeLiveSeed('u1', 'e1', 120000 + LIVE_SEED_TTL - 1); assert.equal(s.session.version, 7); assert.equal(s.canControl, true);
  assert.equal(takeLiveSeed('u1', 'e1', 120000 + LIVE_SEED_TTL + 1), null);
  putLiveSeed('u1', 'e1', live(), 0); clearLiveSeeds(); assert.equal(takeLiveSeed('u1', 'e1', 1), null);
  assert.equal(putLiveSeed('u1', 'e1', { ok: true, unchanged: true }, 0), false, 'resposta sem sessão não vira semente');
});

test('pedidos simultâneos do mesmo evento viram uma leitura só', async () => {
  clearLiveSeeds(); let n = 0; const f = async () => { n++; await new Promise((r) => setTimeout(r, 5)); return resposta(live()); };
  const [a, b] = await Promise.all([prefetchLive({ eventId: 'e1', getSession: sessao('u1'), fetchImpl: f }), prefetchLive({ eventId: 'e1', getSession: sessao('u1'), fetchImpl: f })]);
  assert.deepEqual([a, b, n], [true, true, 1]);
});

test('candidato à pré-leitura: próximo evento próprio confirmado, nunca cancelado, passado ou da agenda geral', () => {
  const it = (eventId, eventDate, eventTime, x = {}) => ({ eventId, eventDate, eventTime, inviteStatus: 'confirmed', ...x });
  const itens = [it('passado', '2026-12-20', '16:00'), it('geral', '2026-12-26', '10:00', { isGlobalAgenda: true }), it('cancelado', '2026-12-26', '11:00', { eventStatus: 'cancelled' }), it('pendente', '2026-12-26', '12:00', { inviteStatus: 'pending' }), it('depois', '2026-12-28', '16:30'), it('hoje', '2026-12-26', '19:00')];
  assert.equal(nextLiveCandidate(itens, '2026-12-26'), 'hoje');
  assert.equal(nextLiveCandidate([], '2026-12-26'), null);
});

test('Live usa a semente no primeiro quadro; o painel entra pelo portal sem carga de rota; troca de conta esvazia', () => {
  const ler = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
  const liveSrc = ler('components/membro/MemberLive.js');
  assert.ok(liveSrc.includes('const seed=takeLiveSeed(userId,id);if(seed&&!confirmed.current)accept(seed,{stored:true});'));
  const painel = ler('app/membro/MemberDashboard.js');
  assert.ok(painel.includes('navigateMember(href)') && !painel.includes("live: (item) => router.push('/membro/live/'"));
  assert.ok(ler('components/membro/MemberRouteShell.js').includes('clearLiveSeeds();'));
});
