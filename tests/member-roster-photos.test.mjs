import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { withRosterPhotos, FOTO_TTL_S } from '../lib/escalas/roster-photos.mjs';
import { contactAvatarPath } from '../lib/contacts/avatar-policy.mjs';

const W = '11111111-1111-4111-8111-111111111111';
const c1 = 'aaaaaaaa-0000-4000-8000-000000000001', c2 = 'aaaaaaaa-0000-4000-8000-000000000002';
const banco = (resposta, pedidos = []) => ({ storage: { from: (b) => ({ createSignedUrls: async (paths, ttl) => { pedidos.push({ b, paths, ttl }); if (resposta instanceof Error) throw resposta; return resposta(paths); } }) } });

test('fotos da escala: caminho montado pelo servidor (workspace do evento + id do contato), bucket privado, validade curta', async () => {
  const pedidos = []; const db = banco((paths) => ({ data: paths.map((p) => ({ path: p, signedUrl: 'https://x/sign/' + p })) }), pedidos);
  const r = await withRosterPhotos(db, W, [{ name: 'A', musician_id: c1 }, { name: 'B', musician_id: c2 }, { name: 'C', musician_id: null }, { name: 'A de novo', musician_id: c1 }, { name: 'D', musician_id: '../x' }]);
  assert.equal(pedidos.length, 1); assert.equal(pedidos[0].b, 'contact-avatars'); assert.equal(pedidos[0].ttl, FOTO_TTL_S); assert.ok(FOTO_TTL_S <= 3600);
  assert.deepEqual(pedidos[0].paths, [contactAvatarPath(W, c1), contactAvatarPath(W, c2)]);
  assert.deepEqual(r.map((m) => Boolean(m.photo_url)), [true, true, false, true, false]);
});
test('fotos da escala: sem foto cadastrada ou com erro do Storage, a escala vem igual (iniciais na tela)', async () => {
  const sem = await withRosterPhotos(banco((paths) => ({ data: paths.map((p) => ({ path: p, error: 'Object not found', signedUrl: null })) })), W, [{ musician_id: c1 }]);
  assert.equal(sem[0].photo_url, undefined);
  const erro = await withRosterPhotos(banco(new Error('rede')), W, [{ musician_id: c1 }]);
  assert.deepEqual(erro, [{ musician_id: c1 }]);
});
test('rota da escala: fotos só depois da mesma autorização e só quando pedidas', () => {
  const s = fs.readFileSync(new URL('../app/api/membro/escala/by-client/route.js', import.meta.url), 'utf8');
  const aut = s.indexOf('mayReadOwnRoster(rows,invites,ids)'); const fot = s.indexOf('withRosterPhotos(db,event.workspace_id');
  assert.ok(aut > 0 && fot > aut, 'fotos depois da autorização'); assert.ok(s.includes("searchParams.get('fotos')==='1'"));
});
import { fotoGoogle, _limpaCacheContas } from '../lib/escalas/roster-photos.mjs';
test('fotos da escala: sem foto enviada, usa a foto da conta Google do mesmo contato (mesmo workspace); senão iniciais', async () => {
  _limpaCacheContas(); const consultas = [];
  const db = {
    storage: { from: () => ({ createSignedUrls: async (paths) => ({ data: paths.map((p) => ({ path: p, error: 'Object not found' })) }) }) },
    from: (t) => ({ select: () => ({ eq: (c, v) => ({ in: async (c2, ids) => { consultas.push({ t, c, v, ids }); return { data: [{ id: c1, email: 'Ana@Exemplo.com' }, { id: c2, email: 'b@exemplo.com' }] }; } }) }) }),
    auth: { admin: { listUsers: async () => ({ data: { users: [{ email: 'ana@exemplo.com', user_metadata: { avatar_url: 'https://lh3.googleusercontent.com/a/abc=s96-c' } }, { email: 'b@exemplo.com', user_metadata: { picture: 'http://evil.example/x.png' } }] } }) } },
  };
  const r = await withRosterPhotos(db, W, [{ musician_id: c1 }, { musician_id: c2 }]);
  assert.equal(r[0].photo_url, 'https://lh3.googleusercontent.com/a/abc=s96-c'); assert.equal(r[1].photo_url, undefined);
  assert.deepEqual(consultas, [{ t: 'contacts', c: 'workspace_id', v: W, ids: [c1, c2] }]);
});
test('foto da conta: só https do Google', () => {
  assert.equal(fotoGoogle({ picture: 'https://lh3.googleusercontent.com/a/x' }), 'https://lh3.googleusercontent.com/a/x');
  assert.equal(fotoGoogle({ picture: 'https://googleusercontent.com.evil.com/a' }), ''); assert.equal(fotoGoogle({ avatar_url: 'javascript:alert(1)' }), ''); assert.equal(fotoGoogle(null), '');
});
