import { NextResponse } from 'next/server';
import { assertEventInWorkspace, assertRowInWorkspace, guardWorkspaceAdmin } from '@/lib/api/route-guards';
import { parseEventOutfit } from '@/lib/outfits/outfit-policy.mjs';
import { must, outfitFail } from '@/lib/outfits/outfit-server';

// Traje do evento. Só administração do workspace; não deriva da permissão de montar escala.
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const reply = (body, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
async function doEvento(request, context) {
  const g = await guardWorkspaceAdmin(request, { logPrefix: '[EVENT_OUTFIT]' }); if (!g.ok) return g;
  const { id } = await context.params; const ev = await assertEventInWorkspace({ supabase: g.supabase, eventId: id, workspaceId: g.auth.workspaceId });
  return ev.ok ? { ...g, eventId: id } : ev;
}
export async function GET(request, context) {
  try {
    const g = await doEvento(request, context); if (!g.ok) return g.response;
    return reply({ ok: true, outfit: must(await g.supabase.from('event_outfits').select('palette_id,mode,instructions,updated_at').eq('event_id', g.eventId).maybeSingle()) });
  } catch (error) { return outfitFail(error, 'EVENT_GET'); }
}
export async function PUT(request, context) {
  try {
    const g = await doEvento(request, context); if (!g.ok) return g.response;
    const { value, error } = parseEventOutfit(await request.json().catch(() => null)); if (error) return reply({ ok: false, error }, 400);
    if (!value) { must(await g.supabase.from('event_outfits').delete().eq('event_id', g.eventId).eq('workspace_id', g.auth.workspaceId)); return reply({ ok: true, outfit: null }); }
    const p = await assertRowInWorkspace({ supabase: g.supabase, table: 'outfit_palettes', id: value.palette_id, workspaceId: g.auth.workspaceId }); if (!p.ok) return p.response;
    return reply({ ok: true, outfit: must(await g.supabase.from('event_outfits').upsert({ ...value, event_id: g.eventId, workspace_id: g.auth.workspaceId, updated_by: g.auth.userId, updated_at: new Date().toISOString() }, { onConflict: 'event_id' }).select('palette_id,mode,instructions,updated_at').single()) });
  } catch (error) { return outfitFail(error, 'EVENT_PUT'); }
}
