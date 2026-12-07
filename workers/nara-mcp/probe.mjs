import { traceTransport } from './diagnostics.mjs';

export const PROBE_EVENT = 'nara.probe.created';
export const PROBE_TOOL = 'emit_realtime_probe';
const idPattern = /^[a-z0-9]{12,40}$/;
const inputSchema = {
  type: 'object',
  properties: { probe_id: { type: 'string', pattern: idPattern.source } },
  required: ['probe_id'],
  additionalProperties: false,
};

export const probeDefinition = {
  name: PROBE_EVENT,
  description: 'Evento sintético de diagnóstico. Não lê nem envia mensagens do WhatsApp.',
  delivery: ['webhook'],
  inputSchema,
  payloadSchema: inputSchema,
};

export const probeTool = {
  name: PROBE_TOOL,
  description: 'Dispara um evento sintético para uma assinatura OAuth do mesmo probe_id. Não usa WhatsApp.',
  inputSchema,
  annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: true },
};

const validId = args => typeof args?.probe_id === 'string'
  && idPattern.test(args.probe_id) && Object.keys(args).length === 1;
const fault = (code, message, reason) => ({
  error: { code, message, ...(reason ? { data: { reason } } : {}) },
});

async function keyFor(owner, probeId) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([owner, PROBE_EVENT, probeId])));
  return 'nara:probe:v2:' + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function readProbe(env, key) {
  const state = await env.OAUTH_KV.get(key, 'json');
  return state?.expiresAt > Date.now() ? state : null;
}

function saveProbe(env, key, state) {
  const expirationTtl = Math.max(60, Math.ceil((state.expiresAt - Date.now()) / 1000));
  return env.OAUTH_KV.put(key, JSON.stringify(state), { expirationTtl });
}

export function createProbe({ callbackUrl, secretBytes, seal, unseal, signedPost, readChallenge, sameChallenge }) {
  async function subscription(env, owner, params, trace, remove = false) {
    if (!validId(params?.arguments) || params?.delivery?.mode !== 'webhook') {
      return fault(-32602, 'Invalid probe arguments or delivery mode');
    }
    const url = callbackUrl(params.delivery.url, env.CALLBACK_HOSTS);
    if (!url) {
      let destination = 'invalid_url';
      try {
        const candidate = new URL(params.delivery.url);
        const host = candidate.hostname;
        const known = ['openai.com', 'chatgpt.com', 'chat.openai.com', 'oaistatic.com'];
        const trusted = known.find(domain => host === domain || host.endsWith('.' + domain));
        destination = trusted && /^[a-z0-9-]{1,28}(\.[a-z0-9-]{1,28}){1,5}$/.test(host)
          ? host : trusted ? 'first_party_redacted' : 'unrecognized_host';
        console.warn('nara_probe_destination_refused', {
          trace: trace?.trace, destination, https: candidate.protocol === 'https:',
          explicit_port: Boolean(candidate.port), has_fragment: Boolean(candidate.hash),
          has_userinfo: Boolean(candidate.username || candidate.password),
        });
      } catch {
        console.warn('nara_probe_destination_refused', { trace: trace?.trace, destination });
      }
      return fault(-32015, 'CallbackEndpointError', 'destination_not_allowed');
    }
    const key = await keyFor(owner, params.arguments.probe_id);
    const previous = await readProbe(env, key);
    if (remove) {
      if (previous?.url === url.href) await env.OAUTH_KV.delete(key);
      return { result: {} };
    }
    if (previous && previous.url !== url.href) return fault(-32602, 'Use a new probe_id for a different destination');
    const ttl = params.ttlMs ?? 3600000;
    if (!Number.isSafeInteger(ttl) || ttl < 1000) return fault(-32602, 'Invalid subscription lifetime');
    let secret;
    try {
      secret = secretBytes(params.delivery.secret);
    } catch {
      return fault(-32602, 'Invalid webhook signing key');
    }
    if (!secret) return fault(-32602, 'Invalid webhook signing key');
    const id = 'nara_probe_' + key.slice(key.lastIndexOf(':') + 1);
    const challenge = crypto.randomUUID();
    try {
      const response = await signedPost(url, id, secret, 'verify_' + challenge,
        { type: 'verification', challenge }, traceTransport('probe_verification', trace));
      if (!response.ok) {
        await response.body?.cancel();
        return fault(-32015, 'CallbackEndpointError', 'challenge_failed');
      }
      if (!sameChallenge(challenge, await readChallenge(response))) {
        return fault(-32015, 'CallbackEndpointError', 'challenge_failed');
      }
    } catch (error) {
      return fault(-32015, 'CallbackEndpointError', error?.name === 'TimeoutError' ? 'timeout' : 'challenge_failed');
    }
    const expiresAt = Date.now() + Math.min(ttl, 3600000);
    await saveProbe(env, key, {
      id, expiresAt, url: url.href, signingKey: await seal(env, id, secret),
      emittedAt: previous?.emittedAt,
    });
    return { result: { id, refreshBefore: new Date(expiresAt).toISOString(), cursor: null, truncated: false } };
  }

  async function emit(env, owner, args, trace) {
    if (!validId(args)) return { error: 'invalid_probe_id' };
    const key = await keyFor(owner, args.probe_id);
    const state = await readProbe(env, key);
    if (!state) return { error: 'probe_subscription_unavailable' };
    const url = callbackUrl(state.url, env.CALLBACK_HOSTS);
    if (!url) return { error: 'destination_not_allowed' };
    const eventId = 'evt_' + state.id;
    if (state.emittedAt) return { status: 'already_acknowledged', event_id: eventId };
    try {
      const response = await signedPost(url, state.id, await unseal(env, state.id, state.signingKey), eventId, {
        eventId,
        name: PROBE_EVENT,
        timestamp: new Date().toISOString(),
        data: { probe_id: args.probe_id },
        cursor: null,
      }, traceTransport('probe_delivery', trace));
      await response.body?.cancel();
      if (!response.ok) return { error: 'callback_rejected', http_status: response.status };
      await saveProbe(env, key, { ...state, emittedAt: Date.now() });
      return { status: 'acknowledged', event_id: eventId, http_status: response.status };
    } catch {
      return { error: 'probe_delivery_uncertain' };
    }
  }

  return { subscription, emit };
}
