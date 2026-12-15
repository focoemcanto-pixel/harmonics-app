import assert from 'node:assert/strict';
import { createHmac, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { EVENT, deliverDue, queueCase, recoverUnprocessed, subscribe, unsubscribe } from './events.mjs';
import { withMcpEvents } from './bridge-events.mjs';

const conversation = 'a'.repeat(32);
const otherConversation = 'e'.repeat(32);
const first = 'b'.repeat(32);
const second = 'c'.repeat(32);
const third = 'd'.repeat(32);

test('verifies subscriptions and delivers consecutive cases only to the authorized callback', async () => {
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE nara_control (id INTEGER, mode TEXT);
    CREATE TABLE nara_test_authorization (conversation_ref TEXT, expires_at INTEGER);
    CREATE TABLE nara_test_cases (message_ref TEXT, conversation_ref TEXT, status TEXT, created_at INTEGER, expires_at INTEGER);
    INSERT INTO nara_control VALUES (1, 'homologacao');
  `);
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
  db.prepare('INSERT INTO nara_test_authorization VALUES (?, unixepoch()+460)').run(conversation);
  const key = randomBytes(32);
  const env = {
    CALLBACK_HOSTS: 'receiver.example',
    SUBSCRIPTION_KEY: randomBytes(32).toString('base64'),
    NARA: {
      prepare(sql) {
        const statement = db.prepare(sql);
        return { bind: (...params) => bind(params), ...bind([]) };
        function bind(params) {
          return {
            all: async () => ({ results: statement.all(...params) }),
            run: async () => ({ meta: { changes: statement.run(...params).changes } }),
          };
        }
      },
    },
  };
  const received = [];
  let verificationFails = true;
  const receiver = async (url, { body, headers, redirect }) => {
    assert.equal(url, 'https://receiver.example/callback');
    assert.equal(redirect, 'error');
    const signature = createHmac('sha256', key)
      .update(headers['webhook-id'] + '.' + headers['webhook-timestamp'] + '.' + body)
      .digest('base64');
    assert.equal(headers['webhook-signature'], 'v1,' + signature);
    assert.match(headers['x-mcp-subscription-id'], /^nara_[a-f0-9]{64}$/);
    const payload = JSON.parse(body);
    if (payload.type === 'verification') return Response.json({ challenge: verificationFails ? 'wrong' : payload.challenge });
    assert.equal(headers['webhook-id'], payload.eventId);
    received.push(payload);
    return new Response(null, { status: 202 });
  };
  const request = {
    name: EVENT, arguments: {},
    delivery: { mode: 'webhook', url: 'https://receiver.example/callback', secret: 'whsec_' + key.toString('base64') },
  };
  const invalid = { ...request, delivery: { ...request.delivery, url: 'https://receiver.example.attacker.invalid/test' } };
  assert.equal((await subscribe(env, 'owner-test', invalid, receiver)).error.data.reason, 'destination_not_allowed');
  assert.equal((await subscribe(env, 'owner-test', request, receiver)).error.code, -32015);
  assert.equal(db.prepare('SELECT count(*) AS count FROM nara_mcp_subscriptions').get().count, 0);
  verificationFails = false;
  const accepted = await subscribe(env, 'owner-test', request, receiver);
  const repeated = await subscribe(env, 'owner-test', request, receiver);
  assert.equal(accepted.result.id, repeated.result.id);
  assert.equal(db.prepare('SELECT count(*) AS count FROM nara_mcp_subscriptions').get().count, 1);
  assert.notEqual(db.prepare('SELECT signing_key FROM nara_mcp_subscriptions').get().signing_key, request.delivery.secret);
  db.prepare("INSERT INTO nara_test_cases VALUES (?, ?, 'pending', unixepoch(), unixepoch()+360)").run(first, conversation);
  assert.equal(db.prepare('SELECT count(*) AS count FROM nara_mcp_deliveries').get().count, 1);
  await deliverDue(env, receiver, first);
  await queueCase(env, first, conversation);
  await deliverDue(env, receiver, first);
  db.prepare("INSERT INTO nara_test_cases VALUES (?, ?, 'pending', unixepoch(), unixepoch()+360)").run(second, conversation);
  await deliverDue(env, receiver, second);
  db.prepare("INSERT INTO nara_test_cases VALUES (?, ?, 'pending', unixepoch(), unixepoch()+360)").run(third, otherConversation);
  await deliverDue(env, receiver);
  assert.deepEqual(received.map(event => event.data), [{ message_ref: first }, { message_ref: second }]);
  db.prepare("UPDATE nara_mcp_deliveries SET delivered_at=unixepoch()-181").run();
  db.prepare("UPDATE nara_test_cases SET status='drafted' WHERE message_ref=?").run(second);
  await Promise.all([recoverUnprocessed(env, receiver), recoverUnprocessed(env, receiver)]);
  await recoverUnprocessed(env, receiver);
  assert.deepEqual(received.map(event => event.eventId), [
    'nara_' + first, 'nara_' + second, 'nara_recovery_' + first,
  ]);
  assert.deepEqual(received.at(-1).data, { message_ref: first });
  assert.deepEqual((await unsubscribe(env, 'another-owner', request)).result, {});
  assert.equal(db.prepare('SELECT count(*) AS count FROM nara_mcp_subscriptions').get().count, 1);
  await unsubscribe(env, 'owner-test', request);
  assert.equal(db.prepare('SELECT count(*) AS count FROM nara_mcp_subscriptions').get().count, 0);
});

test('the signed bridge keeps its response and only notifies for an accepted pending turn', async () => {
  const calls = [];
  const pending = [];
  const ctx = { waitUntil: promise => pending.push(promise) };
  const env = { MCP_EVENTS: { notify: async (...args) => calls.push(args) } };
  const bridge = withMcpEvents({ fetch: async req => {
    await req.json();
    const status = req.headers.get('test-outcome');
    if (status === 'denied') return Response.json({ error: 'unauthorized' }, { status: 401 });
    return Response.json({ ok: true, status });
  } });
  for (const [path, status, code] of [
    ['/nara/v1/test-next', 'pending', 200],
    ['/nara/v1/test-next', 'closed', 200],
    ['/nara/v1/test-next', 'denied', 401],
    ['/nara/v1/status', 'pending', 200],
  ]) {
    const req = new Request('https://bridge.example' + path, {
      method: 'POST',
      headers: { 'test-outcome': status },
      body: JSON.stringify({ message_ref: first, conversation_ref: conversation }),
    });
    const response = await bridge.fetch(req, env, ctx);
    assert.equal(response.status, code);
    assert.deepEqual(await response.json(), code === 200 ? { ok: true, status } : { error: 'unauthorized' });
  }
  await Promise.all(pending);
  assert.deepEqual(calls, [[first, conversation]]);
});
