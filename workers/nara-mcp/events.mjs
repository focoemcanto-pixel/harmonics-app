export const EVENT = 'nara.whatsapp.message.created';
export const referencePattern = /^[a-f0-9]{32}$/;

const encoder = new TextEncoder();
const asBase64 = bytes => btoa(String.fromCharCode(...bytes));
const fromBase64 = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));

export function callbackUrl(value, hosts) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.port) return null;
  return hosts.split(',').map(host => host.trim()).includes(url.hostname) ? url : null;
}

function secretBytes(value) {
  if (typeof value !== 'string' || !/^whsec_[A-Za-z0-9+/]{32,88}={0,2}$/.test(value)) return null;
  const bytes = fromBase64(value.slice(6));
  return bytes.length >= 24 && bytes.length <= 64 ? bytes : null;
}

async function encryptionKey(env) {
  return crypto.subtle.importKey('raw', fromBase64(env.SUBSCRIPTION_KEY), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function seal(env, id, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(id) }, await encryptionKey(env), value);
  return asBase64(iv) + '.' + asBase64(new Uint8Array(ciphertext));
}

async function unseal(env, id, value) {
  const [iv, ciphertext] = value.split('.').map(fromBase64);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(id) }, await encryptionKey(env), ciphertext));
}

async function subscriptionId(owner, url, conversation) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify([owner, url.href, EVENT, conversation])));
  return 'nara_' + [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
}

async function signedPost(url, subscription, secret, id, payload, transport) {
  const key = await crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const body = JSON.stringify(payload);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(id + '.' + timestamp + '.' + body));
  return transport(url.href, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(4000),
    headers: {
      'content-type': 'application/json',
      'webhook-id': id,
      'webhook-timestamp': timestamp,
      'webhook-signature': 'v1,' + asBase64(new Uint8Array(signature)),
      'x-mcp-subscription-id': subscription,
    },
    body,
  });
}

async function readChallenge(response) {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let length = 0;
  let body = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(body + decoder.decode()).challenge;
      length += value.byteLength;
      if (length > 4096) return null;
      body += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

function sameChallenge(expected, actual) {
  if (typeof actual !== 'string' || expected.length !== actual.length) return false;
  let difference = 0;
  for (let i = 0; i < expected.length; i++) difference |= expected.charCodeAt(i) ^ actual.charCodeAt(i);
  return difference === 0;
}

export function eventDefinition() {
  const schema = { type: 'string', pattern: referencePattern.source };
  return {
    name: EVENT,
    description: 'Nova mensagem recebida pela Nara na única conversa autorizada de homologação.',
    delivery: ['webhook'],
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    payloadSchema: {
      type: 'object',
      properties: { message_ref: schema },
      required: ['message_ref'],
      additionalProperties: false,
    },
  };
}

function fault(code, message, data) {
  return { error: { code, message, ...(data ? { data } : {}) } };
}

function validEventRequest(params) {
  return params?.name === EVENT && params.arguments && typeof params.arguments === 'object'
    && !Array.isArray(params.arguments) && Object.keys(params.arguments).length === 0
    && params.delivery?.mode === 'webhook';
}

export async function subscribe(env, owner, params, transport = fetch) {
  if (!validEventRequest(params)) return fault(-32602, 'Invalid event or arguments');
  const url = callbackUrl(params.delivery.url, env.CALLBACK_HOSTS);
  let secret;
  try {
    secret = secretBytes(params.delivery.secret);
  } catch {
    return fault(-32602, 'Invalid webhook signing key');
  }
  if (!secret) return fault(-32602, 'Invalid webhook signing key');
  if (!url) return fault(-32015, 'CallbackEndpointError', { reason: 'destination_not_allowed' });
  if (params.ttlMs != null && (!Number.isSafeInteger(params.ttlMs) || params.ttlMs < 1000)) {
    return fault(-32602, 'Invalid subscription lifetime');
  }
  const { results } = await env.NARA.prepare(
    "SELECT a.conversation_ref FROM nara_test_authorization a JOIN nara_control c ON c.id=1 AND c.mode='homologacao' WHERE a.expires_at>unixepoch() OR EXISTS(SELECT 1 FROM nara_mcp_subscriptions s WHERE s.owner=? AND s.callback_url=? AND s.conversation_ref=a.conversation_ref) LIMIT 2",
  ).bind(owner, url.href).all();
  if (results.length !== 1) return fault(-32001, 'Exactly one authorized test conversation is required');
  const authorized = results[0];
  const now = Math.floor(Date.now() / 1000);
  // The callback lease can renew while the separate contact authorization is expired.
  const expires = now + Math.floor(Math.min(params.ttlMs ?? 604800000, 604800000) / 1000);
  const id = await subscriptionId(owner, url, authorized.conversation_ref);
  const challenge = crypto.randomUUID();
  try {
    const response = await signedPost(url, id, secret, 'verify_' + challenge, { type: 'verification', challenge }, transport);
    if (!response.ok) await response.body?.cancel();
    if (!response.ok || !sameChallenge(challenge, await readChallenge(response))) {
      return fault(-32015, 'CallbackEndpointError', { reason: 'challenge_failed' });
    }
  } catch {
    return fault(-32015, 'CallbackEndpointError', { reason: 'challenge_failed' });
  }
  const saved = await env.NARA.prepare(
    "INSERT INTO nara_mcp_subscriptions (id,owner,conversation_ref,callback_url,signing_key,expires_at) SELECT ?,?,?,?,?,? FROM nara_test_authorization a JOIN nara_control c ON c.id=1 AND c.mode='homologacao' WHERE a.conversation_ref=? AND (a.expires_at>unixepoch() OR EXISTS(SELECT 1 FROM nara_mcp_subscriptions s WHERE s.id=? AND s.conversation_ref=a.conversation_ref)) ON CONFLICT(id) DO UPDATE SET signing_key=excluded.signing_key,expires_at=excluded.expires_at",
  ).bind(id, owner, authorized.conversation_ref, url.href, await seal(env, id, secret), expires, authorized.conversation_ref, id).run();
  if (saved.meta.changes !== 1) return fault(-32001, 'Test authorization changed during callback verification');
  return { result: { id, refreshBefore: new Date(expires * 1000).toISOString(), cursor: null, truncated: false } };
}

export async function unsubscribe(env, owner, params) {
  if (!validEventRequest(params)) return fault(-32602, 'Invalid event or arguments');
  const url = callbackUrl(params.delivery.url, env.CALLBACK_HOSTS);
  if (!url) return fault(-32602, 'Invalid callback destination');
  await env.NARA.prepare('DELETE FROM nara_mcp_subscriptions WHERE owner=? AND callback_url=?')
    .bind(owner, url.href).run();
  return { result: {} };
}

export async function queueCase(env, message, conversation) {
  if (!referencePattern.test(message) || !referencePattern.test(conversation)) return;
  await env.NARA.prepare(
    "INSERT OR IGNORE INTO nara_mcp_deliveries (subscription_id,message_ref) SELECT s.id,c.message_ref FROM nara_mcp_subscriptions s JOIN nara_test_cases c ON c.conversation_ref=s.conversation_ref JOIN nara_test_authorization a ON a.conversation_ref=s.conversation_ref JOIN nara_control control ON control.id=1 AND control.mode='homologacao' WHERE c.message_ref=? AND c.conversation_ref=? AND c.status='pending' AND min(c.expires_at,s.expires_at,a.expires_at)>unixepoch()",
  ).bind(message, conversation).run();
}

export async function deliverDue(env, transport = fetch, message = null) {
  const { results } = await env.NARA.prepare(
    "SELECT d.subscription_id,d.message_ref,d.attempts,s.callback_url,s.signing_key,c.created_at FROM nara_mcp_deliveries d JOIN nara_mcp_subscriptions s ON s.id=d.subscription_id JOIN nara_test_cases c ON c.message_ref=d.message_ref AND c.conversation_ref=s.conversation_ref JOIN nara_test_authorization a ON a.conversation_ref=s.conversation_ref JOIN nara_control control ON control.id=1 AND control.mode='homologacao' WHERE d.delivered_at IS NULL AND d.attempts<5 AND d.next_at<=unixepoch() AND c.status='pending' AND min(c.expires_at,s.expires_at,a.expires_at)>unixepoch() AND (? IS NULL OR d.message_ref=?) ORDER BY d.next_at LIMIT 10",
  ).bind(message, message).all();
  for (const entry of results) {
    const { subscription_id: id, message_ref: ref, attempts } = entry;
    const locked = await env.NARA.prepare(
      'UPDATE nara_mcp_deliveries SET attempts=attempts+1,next_at=unixepoch()+? WHERE subscription_id=? AND message_ref=? AND attempts=? AND delivered_at IS NULL',
    ).bind(30 * 2 ** attempts, id, ref, attempts).run();
    if (locked.meta.changes !== 1) continue;
    const url = callbackUrl(entry.callback_url, env.CALLBACK_HOSTS);
    if (!url) continue;
    const eventId = 'nara_' + ref;
    try {
      const response = await signedPost(url, id, await unseal(env, id, entry.signing_key), eventId, {
        eventId,
        name: EVENT,
        timestamp: new Date(entry.created_at * 1000).toISOString(),
        data: { message_ref: ref },
        cursor: null,
      }, transport);
      await response.body?.cancel();
      if (response.ok) {
        await env.NARA.prepare('UPDATE nara_mcp_deliveries SET delivered_at=unixepoch() WHERE subscription_id=? AND message_ref=?')
          .bind(id, ref).run();
      } else if ([400, 404, 410, 413].includes(response.status)) {
        await env.NARA.prepare('UPDATE nara_mcp_deliveries SET attempts=5 WHERE subscription_id=? AND message_ref=?')
          .bind(id, ref).run();
      }
    } catch {
      // Transient failure. The existing lease schedules a bounded retry.
    }
  }
}
