import { NextResponse } from 'next/server';
import { assertRowInWorkspace, guardInternalOrWorkspaceAdmin, guardWorkspaceAdmin } from '@/lib/api/route-guards';
import { OUTFIT_BUCKET, OUTFIT_IMAGE_MAX, imageType } from '@/lib/outfits/outfit-policy.mjs';
import { must, outfitFail } from '@/lib/outfits/outfit-server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const reply = (body, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const SELECT = 'id,workspace_id,palette_id,kind,status,storage_path';
// Entrega da imagem: gerador local (chave interna) ou envio manual do Admin. Sempre entra como PENDENTE.
export async function PUT(request, context) {
  try {
    const g = await guardInternalOrWorkspaceAdmin(request, { logPrefix: '[OUTFITS]' }); if (!g.ok) return g.response;
    const { id } = await context.params;
    if (!g.internal) { const row = await assertRowInWorkspace({ supabase: g.supabase, table: 'outfit_references', id, workspaceId: g.auth.workspaceId }); if (!row.ok) return row.response; }
    const ref = must(await g.supabase.from('outfit_references').select(SELECT).eq('id', id).maybeSingle()); if (!ref) return reply({ ok: false, error: 'Registro não encontrado.' }, 404);
    if (ref.status !== 'requested') return reply({ ok: false, error: 'Este pedido já foi atendido.' }, 409);
    if (Number(request.headers.get('content-length')) > OUTFIT_IMAGE_MAX) return reply({ ok: false, error: 'A imagem passa de 512 KB.' }, 413);
    const bytes = new Uint8Array(await request.arrayBuffer()); const tipo = imageType(bytes); if (!tipo) return reply({ ok: false, error: 'Envie uma imagem WebP ou JPEG de até 512 KB.' }, 415);
    const path = `${ref.workspace_id}/${ref.palette_id}/${ref.id}.${tipo.ext}`;
    must(await g.supabase.storage.from(OUTFIT_BUCKET).upload(path, bytes, { contentType: tipo.mime, cacheControl: '3600', upsert: true }));
    const feito = must(await g.supabase.from('outfit_references').update({ status: 'pending', storage_path: path, source: g.internal ? 'gerada' : 'enviada', updated_at: new Date().toISOString() }).eq('id', ref.id).eq('status', 'requested').select('id,status').maybeSingle());
    return feito ? reply({ ok: true, reference: feito }) : reply({ ok: false, error: 'A combinação mudou enquanto a imagem era feita. Peça de novo.' }, 409);
  } catch (error) { return outfitFail(error, 'IMAGE'); }
}
// Aprovar, recusar ou cancelar: só pessoa com acesso de administração, nunca a chave interna.
export async function PATCH(request, context) {
  const g = await guardWorkspaceAdmin(request, { logPrefix: '[OUTFITS]' }); if (!g.ok) return g.response;
  try {
    const { id } = await context.params; const row = await assertRowInWorkspace({ supabase: g.supabase, table: 'outfit_references', id, workspaceId: g.auth.workspaceId }); if (!row.ok) return row.response;
    const acao = (await request.json().catch(() => null))?.action; const de = { approve: ['pending'], reject: ['pending', 'approved'], cancel: ['requested'] }[acao]; if (!de) return reply({ ok: false, error: 'Ação inválida.' }, 400);
    const agora = new Date().toISOString();
    const feito = must(await g.supabase.from('outfit_references').update({ status: acao === 'approve' ? 'approved' : 'rejected', decided_by: g.auth.userId, decided_at: agora, updated_at: agora }).eq('id', id).eq('workspace_id', g.auth.workspaceId).in('status', de).select('id,status,palette_id,kind').maybeSingle());
    // A aprovada anterior sai de cena: tirar a nova do ar não pode trazer a antiga de volta.
    if (feito && acao === 'approve') must(await g.supabase.from('outfit_references').update({ status: 'outdated', updated_at: agora }).eq('workspace_id', g.auth.workspaceId).eq('palette_id', feito.palette_id).eq('kind', feito.kind).eq('status', 'approved').neq('id', id));
    return feito ? reply({ ok: true, reference: feito }) : reply({ ok: false, error: 'Esta imagem já foi decidida ou mudou. Atualize a tela.' }, 409);
  } catch (error) { return outfitFail(error, 'DECIDE'); }
}
