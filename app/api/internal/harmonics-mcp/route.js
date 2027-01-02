import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { isActiveOwner, readAuthenticatedOperation, readConfiguration } from '@/lib/admin/harmonics-mcp/auth.mjs';
import { operations } from '@/lib/admin/harmonics-mcp/contract-input.mjs';
import { findContracts, getContract, getRevisionStatus, previewContract } from '@/lib/admin/harmonics-mcp/contracts';

export const dynamic = 'force-dynamic';

const json = (body, status = 200) => Response.json(body, {
  status,
  headers: { 'Cache-Control': 'private, no-store' },
});
const error = (code, status) => json({ ok: false, code }, status);

async function getDispatches(db, workspaceId, { event_id, invite_id, status }) {
  let query = db.from('automation_logs').select('id,event_id,invite_id,status,source,sent_at,created_at')
    .eq('workspace_id', workspaceId);
  if (event_id) query = query.eq('event_id', event_id);
  if (invite_id) query = query.eq('invite_id', invite_id);
  if (status) query = query.eq('status', status);
  const result = await query.order('created_at', { ascending: false }).order('id').limit(50);
  if (result.error) throw result.error;
  return { ok: true, dispatches: result.data ?? [] };
}

const handlers = {
  consultar_conexao: (_db, workspaceId) => ({ ok: true, workspace_id: workspaceId, role: 'owner' }),
  consultar_disparos: getDispatches,
  pesquisar_contratos: findContracts,
  consultar_contrato: getContract,
  preparar_revisao_contratual: previewContract,
  consultar_status_revisao: getRevisionStatus,
};

export async function POST(request) {
  const config = readConfiguration(process.env);
  if (!config) return error('CONNECTOR_NOT_ACTIVATED', 409);
  try {
    const body = await readAuthenticatedOperation(request, config);
    if (!body) return error('OWNER_AUTHORIZATION_REQUIRED', 403);

    const db = getSupabaseAdmin();
    if (!await isActiveOwner(db, config)) return error('OWNER_AUTHORIZATION_REQUIRED', 403);

    const operation = Object.hasOwn(operations, body.operation) && operations[body.operation];
    if (!operation || operation.scope !== body.scope || !operation.valid(body.args)) {
      return error('OPERATION_NOT_AVAILABLE_OR_INVALID', 422);
    }

    const result = await handlers[body.operation](db, config.workspaceId, body.args);
    const { error: auditError } = await db.from('workspace_activity_events').insert({
      workspace_id: config.workspaceId,
      type: 'harmonics_mcp_operation',
      metadata: {
        actor_id: config.actorId,
        operation: body.operation,
        request_id: body.nonce,
        result: result.ok ? 'ok' : result.code,
      },
    });
    if (auditError) return error('AUDIT_UNAVAILABLE', 409);
    return json(result, result.ok ? 200 : 409);
  } catch {
    return error('NATIVE_RESULT_NOT_CONFIRMED', 409);
  }
}
