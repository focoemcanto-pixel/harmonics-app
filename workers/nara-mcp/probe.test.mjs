import assert from 'node:assert/strict';
import { test } from 'node:test';
import { callbackUrl, readChallenge, sameChallenge, seal, secretBytes, signedPost, unseal } from './events.mjs';
import { createProbe, PROBE_EVENT } from './probe.mjs';

test('isolates a synthetic subscription by owner and probe ID and signs delivery', async context => {
  const state = new Map();
  const env = {
    CALLBACK_HOSTS: 'receiver.example',
    SUBSCRIPTION_KEY: Buffer.alloc(32, 37).toString('base64'),
    OAUTH_KV: {
      get: async key => JSON.parse(state.get(key) ?? 'null'),
      put: async (key, value) => state.set(key, value),
      delete: async key => state.delete(key),
    },
  };
  const bodies = [];
  const key = Buffer.alloc(32, 11);
  const { createHmac } = await import('node:crypto');
  context.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://receiver.example/probe');
    assert.equal(init.redirect, 'manual');
    const body = JSON.parse(init.body);
    const headers = new Headers(init.headers);
    const signed = [headers.get('webhook-id'), headers.get('webhook-timestamp'), init.body].join('.');
    assert.equal(headers.get('webhook-signature'), 'v1,' + createHmac('sha256', key).update(signed).digest('base64'));
    assert.match(headers.get('x-mcp-subscription-id'), /^nara_probe_/);
    bodies.push(body);
    if (body.type === 'verification') return Response.json({ challenge: body.challenge });
    assert.equal(headers.get('webhook-id'), body.eventId);
    return new Response(null, { status: 204 });
  });
  const probe = createProbe({ callbackUrl, secretBytes, seal, unseal, signedPost, readChallenge, sameChallenge });
  const args = { probe_id: 'synthetic7788' };
  const params = {
    name: PROBE_EVENT, arguments: args,
    delivery: { url: 'https://receiver.example/probe', mode: 'webhook', secret: 'whsec_' + key.toString('base64') },
  };
  const subscribed = await probe.subscription(env, 'synthetic-owner', params);
  assert.match(subscribed.result.id, /^nara_probe_/);
  assert.equal((await probe.emit(env, 'different-owner', args)).error, 'probe_subscription_unavailable');
  assert.equal((await probe.emit(env, 'synthetic-owner', { probe_id: 'synthetic9911' })).error, 'probe_subscription_unavailable');
  const sent = await probe.emit(env, 'synthetic-owner', args);
  assert.equal(sent.http_status, 204);
  assert.equal((await probe.emit(env, 'synthetic-owner', args)).status, 'already_acknowledged');
  assert.equal(bodies.length, 2);
  assert.equal(bodies[1].name, PROBE_EVENT);
  assert.deepEqual(bodies[1].data, args);
  await probe.subscription(env, 'synthetic-owner', params, undefined, true);
  assert.equal((await probe.emit(env, 'synthetic-owner', args)).error, 'probe_subscription_unavailable');
});
