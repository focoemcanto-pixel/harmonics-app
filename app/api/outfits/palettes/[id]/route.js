import { NextResponse } from 'next/server';
import { assertRowInWorkspace, guardWorkspaceAdmin } from '@/lib/api/route-guards';
import { parsePalette } from '@/lib/outfits/outfit-policy.mjs';
import { must, outfitFail } from '@/lib/outfits/outfit-server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const reply = (body, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
async function daCasa(request, context) {
  const g = await guardWorkspaceAdmin(request, { logPrefix: '[OUTFITS]' }); if (!g.ok) return g;
  const { id } = await context.params; const row = await assertRowInWorkspace({ supabase: g.supabase, table: 'outfit_palettes', id, workspaceId: g.auth.workspaceId });
  return row.ok ? { ...g, id } : row;
}
export async function PATCH(request, context) {
  try {
    const g = await daCasa(request, context); if (!g.ok) return g.response;
    const { value, error } = parsePalette(await request.json().catch(() => null)); if (error) return reply({ ok: false, error }, 400);
    return reply({ ok: true, palette: must(await g.supabase.from('outfit_palettes').update({ ...value, updated_at: new Date().toISOString() }).eq('id', g.id).eq('workspace_id', g.auth.workspaceId).select('id,name,colors,mens_items,womens_note').single()) });
  } catch (error) { return outfitFail(error, 'UPDATE'); }
}
// Arquiva: some da biblioteca, mas os eventos que já usam continuam com o traje.
export async function DELETE(request, context) {
  try {
    const g = await daCasa(request, context); if (!g.ok) return g.response;
    must(await g.supabase.from('outfit_palettes').update({ is_active: false, updated_at: new Date().toISOString() }).eq('id', g.id).eq('workspace_id', g.auth.workspaceId));
    return reply({ ok: true });
  } catch (error) { return outfitFail(error, 'ARCHIVE'); }
}
