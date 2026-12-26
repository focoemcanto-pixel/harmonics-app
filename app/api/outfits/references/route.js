import { NextResponse } from 'next/server';
import { assertRowInWorkspace, guardWorkspaceAdmin, isInternalRequest } from '@/lib/api/route-guards';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { OUTFIT_KINDS, outfitPrompt } from '@/lib/outfits/outfit-policy.mjs';
import { must, outfitFail } from '@/lib/outfits/outfit-server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const reply = (body, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
// Fila do gerador local (chave interna): só os pedidos em aberto, com o texto pronto. Nenhum dado de evento ou de pessoa.
export async function GET(request) {
  if (!isInternalRequest(request)) return reply({ ok: false, error: 'Não encontrado.' }, 404);
  try {
    const db = getSupabaseAdmin();
    const fila = must(await db.from('outfit_references').select('id,kind,palette_id').eq('status', 'requested').order('created_at').limit(10));
    const paletas = fila.length ? must(await db.from('outfit_palettes').select('id,colors,mens_items').in('id', fila.map((f) => f.palette_id))) : [];
    return reply({ ok: true, pedidos: fila.map((f) => ({ id: f.id, kind: f.kind, prompt: outfitPrompt(paletas.find((p) => p.id === f.palette_id), f.kind) })) });
  } catch (error) { return outfitFail(error, 'QUEUE'); }
}
// "Gerar referência": põe o pedido na fila. A imagem volta como pendente e só aparece aos membros depois de aprovada.
export async function POST(request) {
  const g = await guardWorkspaceAdmin(request, { logPrefix: '[OUTFITS]' }); if (!g.ok) return g.response;
  try {
    const body = await request.json().catch(() => null); if (!OUTFIT_KINDS.includes(body?.kind)) return reply({ ok: false, error: 'Escolha masculino ou feminino.' }, 400);
    const row = await assertRowInWorkspace({ supabase: g.supabase, table: 'outfit_palettes', id: body?.palette_id, workspaceId: g.auth.workspaceId }); if (!row.ok) return row.response;
    return reply({ ok: true, reference: must(await g.supabase.from('outfit_references').insert({ workspace_id: g.auth.workspaceId, palette_id: row.row.id, kind: body.kind, requested_by: g.auth.userId }).select('id,palette_id,kind,status,created_at').single()) }, 201);
  } catch (error) { return outfitFail(error, 'REQUEST'); }
}
