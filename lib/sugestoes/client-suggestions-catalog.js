import { isMissingWorkspaceColumnError, logSuggestionScope, stripCrossWorkspaceRelations } from '@/lib/sugestoes/workspace-scope';

function buildSuggestionsBaseQuery(supabase) {
  return supabase
    .from('suggestion_songs')
    .select(`
      id,
      title,
      artist,
      genre_id,
      moment_id,
      youtube_url,
      youtube_id,
      thumbnail_url,
      description,
      event_types,
      moments,
      styles,
      moods,
      priority_score,
      is_recommended,
      usage_count,
      is_featured,
      is_active,
      source_type,
      sort_order,
      created_at,
      updated_at,
      genre:suggestion_genres(id, name, slug, is_active, sort_order),
      moment:suggestion_moments(id, name, slug, is_active, sort_order),
      song_tags:suggestion_song_tags(
        id,
        tag:suggestion_tags(id, name, slug, is_active)
      ),
      collection_links:suggestion_collection_songs(
        id,
        sort_order,
        collection:suggestion_collections(id, name, slug, is_active, sort_order)
      )
    `)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });
}

function requireWorkspaceId(workspaceId) {
  const normalized = String(workspaceId || '').trim();
  if (!normalized) {
    console.warn('[sugestoes] blocked workspace-scoped catalog read without workspaceId');
    return null;
  }
  return normalized;
}

// Catálogo do painel do cliente:
// - usa catálogo global compartilhado (sem workspace_id).
// - exibe somente músicas ativas.
export async function fetchClientSuggestionsCatalog(supabase, { workspaceId } = {}) {
  logSuggestionScope('[sugestoes] songs query (client)', {
    table: 'public.suggestion_songs',
    sourceFilter: 'is_active=true',
    dataOrigin: 'global_catalog',
    workspaceContext: String(workspaceId || '').trim() || null,
  });

  const { data, error } = await buildSuggestionsBaseQuery(supabase)
    .eq('is_active', true);

  if (error) {
    console.error('[sugestoes] songs query failed; returning empty catalog fallback', {
      table: 'public.suggestion_songs',
      message: error?.message || 'unknown error',
      details: error?.details || null,
      hint: error?.hint || null,
      code: error?.code || null,
    });
    return [];
  }

  logSuggestionScope('[sugestoes] songs query result', {
    count: (data || []).length,
    table: 'public.suggestion_songs',
    dataOrigin: 'global_catalog',
  });

  return data || [];
}

// Catálogo editorial do admin dentro do workspace:
// - inclui apenas músicas do workspace atual.
// - não exclui inativas; o filtro de status é aplicado na UI.
export async function fetchAdminEditorialCatalog(supabase, { workspaceId } = {}) {
  const scopedWorkspaceId = requireWorkspaceId(workspaceId);
  if (!scopedWorkspaceId) return [];

  logSuggestionScope('[sugestoes] songs query (admin)', {
    table: 'public.suggestion_songs',
    sourceFilter: 'source_type IN (admin, imported)',
    dataOrigin: 'global_catalog_no_workspace_filter',
    workspaceId: scopedWorkspaceId,
  });

  const { data, error } = await buildSuggestionsBaseQuery(supabase)
    .in('source_type', ['admin', 'imported']);

  if (error) {
    if (isMissingWorkspaceColumnError(error)) {
      console.warn('[sugestoes] suggestion_songs.workspace_id missing; returning empty admin catalog to avoid cross-workspace leakage', {
        table: 'public.suggestion_songs',
        workspaceId: scopedWorkspaceId,
        message: error?.message || 'unknown error',
      });
      return [];
    }

    console.error('[sugestoes] admin songs query failed; returning empty catalog fallback', {
      table: 'public.suggestion_songs',
      message: error?.message || 'unknown error',
      details: error?.details || null,
      hint: error?.hint || null,
      code: error?.code || null,
      workspaceId: scopedWorkspaceId,
    });
    return [];
  }

  logSuggestionScope('[sugestoes] admin songs query result', {
    count: (data || []).length,
    table: 'public.suggestion_songs',
    dataOrigin: 'workspace_catalog_only',
    workspaceId: scopedWorkspaceId,
  });

  return (data || []).map((song) => stripCrossWorkspaceRelations(song, scopedWorkspaceId));
}

// Catálogo do cliente com curadoria opt-in por workspace. O acervo global anterior
// continua disponível para workspaces ainda não configurados.
export async function fetchConfiguredClientSuggestions(supabase, {workspaceId}) {
  if (!workspaceId) return [];
  const {data: settings, error: settingsError} = await supabase
    .from('suggestion_curated_catalog_settings')
    .select('legacy_enabled, curated_enabled').eq('workspace_id', workspaceId).maybeSingle();
  if (settingsError) throw settingsError;
  const legacy = !settings || settings.legacy_enabled
    ? await fetchClientSuggestionsCatalog(supabase, {workspaceId}) : [];
  if (!settings?.curated_enabled) return legacy;
  const entries = [];
  for (let offset=0; ; offset+=500) {
    const {data,error} = await supabase.from('suggestion_curated_entries')
      .select('song_id,title,artist,youtube_id,youtube_url,thumbnail_url,created_at,moment:suggestion_curated_moments(id,name,slug)')
      .eq('workspace_id',workspaceId).eq('is_active',true)
      .order('created_at',{ascending:false}).order('id').range(offset,offset+499);
    if (error) throw error;
    entries.push(...(data || []));
    if ((data || []).length < 500) break;
  }
  const genresBySong = new Map();
  for (let offset=0; ; offset+=500) {
    const {data,error} = await supabase.from('suggestion_curated_song_genres')
      .select('song_id,genres').eq('workspace_id',workspaceId)
      .order('song_id').range(offset,offset+499);
    if (error) throw error;
    for (const row of data || []) genresBySong.set(row.song_id,row.genres || []);
    if ((data || []).length < 500) break;
  }
  const {data: popularity, error: popularityError} = await supabase
    .rpc('curated_wedding_popularity', {p_workspace: workspaceId});
  if (popularityError) throw popularityError;
  const popularityBySong = new Map((popularity || []).map(row => [row.song_id, Number(row.wedding_count) || 0]));
  const curated = new Map();
  for (const e of entries) {
    if (!e.moment?.name) continue;
    const existing = curated.get(e.song_id);
    if (existing) {
      if (!existing.curated_moments.includes(e.moment.name)) existing.curated_moments.push(e.moment.name);
      continue;
    }
    curated.set(e.song_id, {
      id:e.song_id,title:e.title,artist:e.artist,youtube_id:e.youtube_id,youtube_url:e.youtube_url,
      thumbnail_url:e.thumbnail_url,moment:e.moment,curated_moments:[e.moment.name],curated_genres:genresBySong.get(e.song_id) || [],is_active:true,
      is_featured:false,is_recommended:false,description:null,
      wedding_count:popularityBySong.get(e.song_id) || 0,
    });
  }
  // Same song in both catalogs: keep the curated snapshot and merge moment labels.
  for (const e of legacy) {
    const current = curated.get(e.id);
    if (!current) { curated.set(e.id,e); continue; }
    if (e.moment?.name && !current.curated_moments.includes(e.moment.name)) current.curated_moments.push(e.moment.name);
    if (e.genre?.name && !current.curated_genres.includes(e.genre.name)) current.curated_genres.push(e.genre.name);
  }
  return [...curated.values()];
}
