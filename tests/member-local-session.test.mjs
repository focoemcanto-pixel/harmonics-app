import test from 'node:test';
import assert from 'node:assert/strict';
import { storedSessionUserId, forgetStoredSession, signOutHere } from '../lib/membro/local-session.mjs';

const b64 = (o) => 'base64-' + Buffer.from(JSON.stringify(o)).toString('base64url');
const sess = (id, extra = {}) => ({ access_token: 'a', refresh_token: 'r', user: { id, email: 'x@exemplo.test' }, ...extra });
const docFake = (cookie) => { const jar = new Map(cookie.split('; ').map((c) => c.split('='))); return { jar, get cookie() { return [...jar].map(([k, v]) => `${k}=${v}`).join('; '); }, set cookie(v) { const [kv] = v.split(';'); const [k, val] = kv.split('='); if (/Max-Age=0/.test(v)) jar.delete(k); else jar.set(k, val); } }; };

test('sessão guardada: lê de quem é, inteira ou em pedaços, e recusa o que não entende', () => {
  assert.equal(storedSessionUserId(`tema=escuro; sb-abc-auth-token=${b64(sess('u1'))}`), 'u1');
  for (const n of [1, 2, 3, 4]) assert.equal(storedSessionUserId(`sb-abc-auth-token=${b64(sess('u' + 'x'.repeat(n), { nome: 'Conceição' }))}`), 'u' + 'x'.repeat(n), 'qualquer tamanho, com acento');
  const grande = b64(sess('u2', { provider_token: 'z'.repeat(5000) }));
  assert.equal(storedSessionUserId(`sb-abc-auth-token.1=${grande.slice(3180)}; sb-abc-auth-token.0=${grande.slice(0, 3180)}`), 'u2', 'pedaços fora de ordem');
  assert.equal(storedSessionUserId(`sb-abc-auth-token=${encodeURIComponent(JSON.stringify(sess('u3')))}`), 'u3', 'formato antigo, sem base64');
  for (const c of ['', 'sb-abc-auth-token=lixo', 'sb-abc-auth-token-code-verifier=abc', `sb-abc-auth-token=${b64({ access_token: 'a' })}`, `outro-auth-token=${b64(sess('u9'))}`]) assert.equal(storedSessionUserId(c), null, c);
});

test('sessão guardada: apagar leva os pedaços e o verificador, e deixa o resto', () => {
  const d = docFake('tema=escuro; sb-abc-auth-token.0=a; sb-abc-auth-token.1=b; sb-abc-auth-token-code-verifier=c');
  assert.deepEqual(forgetStoredSession(d).sort(), ['sb-abc-auth-token-code-verifier', 'sb-abc-auth-token.0', 'sb-abc-auth-token.1']);
  assert.equal(d.cookie, 'tema=escuro'); assert.deepEqual(forgetStoredSession(null), []);
});

test('sair sem rede: o servidor não responde e mesmo assim nada fica no aparelho', async () => {
  const antes = globalThis.document; const d = docFake(`sb-abc-auth-token=${b64(sess('u1'))}`); globalThis.document = d;
  try {
    let parou = false;
    const semRede = { signOut: async () => ({ error: Object.assign(new Error('Failed to fetch'), { status: 0 }) }), stopAutoRefresh: async () => { parou = true; } };
    assert.equal(await signOutHere(semRede, { scope: 'local' }), false); assert.equal(parou, true); assert.equal(storedSessionUserId(d.cookie), null);
    const d2 = docFake(`sb-abc-auth-token=${b64(sess('u1'))}`); globalThis.document = d2;
    assert.equal(await signOutHere({ signOut: async () => { throw new TypeError('rede'); } }), false); assert.equal(storedSessionUserId(d2.cookie), null);
    const d3 = docFake(`sb-abc-auth-token=${b64(sess('u1'))}`); globalThis.document = d3;
    assert.equal(await signOutHere({ signOut: async () => ({ error: null }) }), true); assert.equal(storedSessionUserId(d3.cookie), 'u1', 'com rede, quem apaga é a biblioteca');
  } finally { globalThis.document = antes; }
});
