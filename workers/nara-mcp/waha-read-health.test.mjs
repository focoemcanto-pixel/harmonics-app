import assert from 'node:assert/strict';
import test from 'node:test';
import { probe } from './waha-read-health.mjs';

const profile = { label: 'harmonics', origin: 'http://127.0.0.1:34567', session: 'test-session', keyFile: '/test/key' };
const read = async () => 'mock key';

test('a working session does not hide message store failures', async () => {
  const paths = [];
  const get = async (url, options) => {
    paths.push(url.pathname);
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    return paths.length === 1 ? Response.json({ status: 'WORKING' })
      : Response.json({ database: 'malformed' }, { status: 500 });
  };
  assert.deepEqual(await probe(profile, null, { get, read }), { phase: 'history', outcome: 'http_failed', http: 500 });
  assert.deepEqual(paths, ['/api/sessions/test-session', '/api/test-session/chats/all/messages']);
});

test('auth failure, healthy empty history and fresh inbound are reported separately', async () => {
  const getHistory = rows => async url => url.pathname.startsWith('/api/sessions/')
    ? Response.json({ status: 'WORKING' }) : Response.json(rows);
  assert.deepEqual(await probe(profile, 1000, {
    get: async () => new Response(null, { status: 401 }), read,
  }), { phase: 'session', outcome: 'authentication_failed', http: 401 });
  assert.deepEqual(await probe(profile, 1000, { get: getHistory([]), read }), {
    phase: 'history', outcome: 'read_ok', http: 200, count: 0, fresh_inbound: false,
  });
  const result = await probe(profile, 1000, {
    get: getHistory([{ fromMe: false, timestamp: 2, from: 'test-identity', body: 'private fixture' }]), read,
  });
  assert.equal(result.fresh_inbound, true);
  assert.ok(!JSON.stringify(result).includes('private fixture'));
  assert.ok(!JSON.stringify(result).includes('test-identity'));
});
