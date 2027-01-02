import { createHmac, timingSafeEqual } from 'node:crypto';

export const endpointPath = '/api/internal/harmonics-mcp';
export const uuid = /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
const digest = /^[\da-f]{64}$/;
const maxBytes = 65536;
const timestampWindowMs = 60000;

export function readConfiguration(env) {
  const {
    HARMONICS_MCP_OPERATION_SECRET: secret,
    HARMONICS_MCP_OWNER_SUB_SHA256: owner,
    HARMONICS_MCP_WORKSPACE_ID: workspaceId,
    HARMONICS_MCP_ACTOR_ID: actorId,
  } = env;
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32
    || !digest.test(owner ?? '') || !uuid.test(workspaceId ?? '') || !uuid.test(actorId ?? '')) {
    return null;
  }
  return { secret, owner, workspaceId, actorId };
}

export async function readAuthenticatedOperation(request, config, now = Date.now()) {
  const url = new URL(request.url);
  const signature = request.headers.get('x-harmonics-mcp-signature') ?? '';
  if (request.method !== 'POST' || url.pathname !== endpointPath || url.search
    || !digest.test(signature) || !request.body) return null;

  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const raw = Buffer.concat(chunks, size);
  const expected = createHmac('sha256', config.secret).update(raw).digest();
  if (!timingSafeEqual(expected, Buffer.from(signature, 'hex'))) return null;

  let body;
  try {
    body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
  } catch {
    return null;
  }
  if (typeof body?.identity !== 'string' || !digest.test(body.identity)
    || !timingSafeEqual(Buffer.from(config.owner, 'hex'), Buffer.from(body.identity, 'hex'))
    || typeof body.nonce !== 'string' || !uuid.test(body.nonce)
    || !Number.isSafeInteger(body.issuedAt) || Math.abs(now - body.issuedAt) > timestampWindowMs
    || typeof body.operation !== 'string' || typeof body.scope !== 'string'
    || !body.args || Object.getPrototypeOf(body.args) !== Object.prototype) return null;
  return body;
}

export async function isActiveOwner(db, { workspaceId, actorId }) {
  const [workspace, membership] = await Promise.all([
    db.from('workspaces').select('id,owner_user_id').eq('id', workspaceId)
      .eq('status', 'active').eq('is_active', true).maybeSingle(),
    db.from('workspace_members').select('id').eq('workspace_id', workspaceId).eq('user_id', actorId)
      .eq('role', 'owner').eq('status', 'active').maybeSingle(),
  ]);
  if (workspace.error) throw workspace.error;
  if (membership.error) throw membership.error;
  // Workspaces created before owner_user_id was populated still have explicit owner membership.
  return Boolean(workspace.data && membership.data
    && (!workspace.data.owner_user_id || workspace.data.owner_user_id === actorId));
}
