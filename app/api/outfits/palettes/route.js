import { NextResponse } from 'next/server';
import { guardWorkspaceAdmin } from '@/lib/api/route-guards';
import { OUTFIT_PRESETS, parsePalette } from '@/lib/outfits/outfit-policy.mjs';
import { must, outfitFail, signOutfitImages } from '@/lib/outfits/outfit-server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const reply = (body, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
export async function GET(request) {
  const g = await guardWorkspaceAdmin(request, { logPrefix: '[OUTFITS]' }); if (!g.ok) return g.response;
  try {
    const ws = g.auth.workspaceId;
    const [palettes, references] = (await Promise.all([
      g.supabase.from('outfit_palettes').select('id,name,colors,mens_items,womens_note,is_active,updated_at').eq('workspace_id', ws).eq('is_active', true).order('name'),
      g.supabase.from('outfit_references').select('id,palette_id,kind,status,source,storage_path,created_at,decided_at').eq('workspace_id', ws).in('status', ['requested', 'pending', 'approved']).order('created_at', { ascending: false }),
    ])).map(must);
    const urls = await signOutfitImages(g.supabase, references);
    return reply({ ok: true, presets: OUTFIT_PRESETS, palettes: palettes.map((p) => ({ ...p, references: references.filter((r) => r.palette_id === p.id).map(({ storage_path, ...r }) => ({ ...r, url: urls[storage_path] || null })) })) });
  } catch (error) { return outfitFail(error, 'LIST'); }
}
export async function POST(request) {
  const g = await guardWorkspaceAdmin(request, { logPrefix: '[OUTFITS]' }); if (!g.ok) return g.response;
  try {
    const { value, error } = parsePalette(await request.json().catch(() => null)); if (error) return reply({ ok: false, error }, 400);
    return reply({ ok: true, palette: must(await g.supabase.from('outfit_palettes').insert({ ...value, workspace_id: g.auth.workspaceId, created_by: g.auth.userId }).select('id,name,colors,mens_items,womens_note').single()) }, 201);
  } catch (error) { return outfitFail(error, 'CREATE'); }
}
