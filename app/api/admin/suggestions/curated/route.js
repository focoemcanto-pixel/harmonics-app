import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { requireWorkspaceAdmin } from '@/lib/api/require-workspace-access';
import { requireMemberAgendaAccess } from '@/lib/api/require-schedule-manager-access';
import { canAddCuratedSong, canManageCuratedCatalog } from '@/lib/sugestoes/curated-permissions.mjs';
import { curatedSongSnapshot, momentKey } from '@/lib/sugestoes/curated-repertoire.mjs';

export const dynamic = 'force-dynamic';

const defaultSettings = { legacy_enabled: true, curated_enabled: true };
const failure = (message, status) => NextResponse.json({ ok: false, error: message }, { status });

async function admin(request) {
  const supabase = getSupabaseAdmin();
  const auth = await requireWorkspaceAdmin({ supabase, request, logPrefix: '[CURATED_SUGGESTIONS]' });
  return { supabase, auth };
}

async function curator(request) {
  const supabase = getSupabaseAdmin();
  const auth = await requireMemberAgendaAccess({ supabase, request, logPrefix: '[CURATED_SUGGESTIONS]' });
  return { supabase, auth };
}

export async function GET(request) {
  try {
    const { supabase, auth } = await curator(request);
    if (!canAddCuratedSong(auth)) return failure(auth.error || 'Permissão insuficiente.', auth.status || 403);
    const {data: settings, error: settingsError} = await supabase
      .from('suggestion_curated_catalog_settings').select('legacy_enabled, curated_enabled')
      .eq('workspace_id', auth.workspaceId).maybeSingle();
    if (settingsError) throw settingsError;
    const entries = [];
    for (let offset = 0; ; offset += 500) {
      const {data, error} = await supabase.from('suggestion_curated_entries')
        .select('id, title, artist, youtube_id, moment:suggestion_curated_moments(name)')
        .eq('workspace_id', auth.workspaceId).eq('is_active', true)
        .order('id').range(offset, offset + 499);
      if (error) throw error;
      entries.push(...(data || []));
      if ((data || []).length < 500) break;
    }
    return NextResponse.json({ok:true, settings:canManageCuratedCatalog(auth)?settings || defaultSettings:null, canManageSettings:canManageCuratedCatalog(auth), entries});
  } catch (error) {
    console.error('[CURATED_SUGGESTIONS][GET]', error);
    return failure('Não foi possível carregar o catálogo.', 500);
  }
}

export async function POST(request) {
  try {
    const {supabase, auth} = await curator(request);
    if (!canAddCuratedSong(auth)) return failure(auth.error || 'Permissão insuficiente.', auth.status || 403);
    const body = await request.json();
    const id = String(body?.repertoire_item_id || '').trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return failure('Item de repertório inválido.', 400);
    const {data:row,error} = await supabase.from('repertoire_items')
      .select('id, song_name, artists, moment, who_enters, section, label, type, reference_link, reference_video_id')
      .eq('id', id).eq('workspace_id', auth.workspaceId).maybeSingle();
    if (error) throw error;
    if (!row) return failure('Item não encontrado.', 404);
    const snapshot = curatedSongSnapshot(row);
    if (!snapshot) return failure('Esta música precisa de um título e momento específico.', 422);
    const {data: entryId,error: saveError} = await supabase.rpc('save_curated_repertoire_song', {
      p_workspace: auth.workspaceId, p_title: snapshot.title, p_artist: snapshot.artist,
      p_moment: snapshot.moment, p_moment_key: momentKey(snapshot.moment),
      p_youtube_id: snapshot.youtube_id, p_youtube_url: snapshot.youtube_url,
      p_thumbnail_url: snapshot.thumbnail_url,
    });
    if (saveError) throw saveError;
    return NextResponse.json({ok:true, entryId, moment:snapshot.moment});
  } catch (error) {
    console.error('[CURATED_SUGGESTIONS][POST]', error);
    return failure('Não foi possível adicionar a música às sugestões.', 500);
  }
}

export async function PATCH(request) {
  try {
    const {supabase, auth} = await admin(request);
    if (!auth.ok) return failure(auth.error, auth.status || 403);
    const body = await request.json();
    if (typeof body?.legacy_enabled !== 'boolean' || typeof body?.curated_enabled !== 'boolean') return failure('Configuração inválida.', 400);
    const {data:settings,error} = await supabase.from('suggestion_curated_catalog_settings')
      .upsert({workspace_id:auth.workspaceId, legacy_enabled:body.legacy_enabled,
        curated_enabled:body.curated_enabled, updated_at:new Date().toISOString()}, {onConflict:'workspace_id'})
      .select('legacy_enabled, curated_enabled').single();
    if (error) throw error;
    return NextResponse.json({ok:true, settings});
  } catch (error) {
    console.error('[CURATED_SUGGESTIONS][PATCH]', error);
    return failure('Não foi possível atualizar a configuração.', 500);
  }
}
