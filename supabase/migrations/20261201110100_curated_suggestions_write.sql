begin;

-- Serializa a curadoria para evitar duplicidades em catálogos com índices legados diferentes.
-- A chamada é exclusiva do backend service_role; o backend valida o item e o administrador.
create or replace function public.save_curated_repertoire_song(
  p_workspace uuid, p_title text, p_artist text, p_moment text, p_moment_key text,
  p_youtube_id text, p_youtube_url text, p_thumbnail_url text
) returns uuid
language plpgsql security invoker set search_path = public
as $$
declare
  v_song uuid;
  v_moment uuid;
  v_entry uuid;
begin
  if nullif(btrim(p_title),'') is null or nullif(btrim(p_moment),'') is null
     or nullif(btrim(p_moment_key),'') is null then
    raise exception 'Música e momento são obrigatórios';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('harmonics-curated-catalog', 0));

  select id into v_moment from public.suggestion_moments
    where slug = p_moment_key or lower(btrim(name)) = lower(btrim(p_moment))
    order by case when slug = p_moment_key then 0 else 1 end, id limit 1;
  if v_moment is null then
    insert into public.suggestion_moments(name, slug, is_active)
      values(p_moment, p_moment_key, true) returning id into v_moment;
  end if;

  -- A referência exata tem precedência. Não mesclar gravações diferentes.
  select id into v_song from public.suggestion_songs
    where (nullif(p_youtube_id,'') is not null and youtube_id = p_youtube_id)
      or (nullif(p_youtube_id,'') is null and nullif(youtube_id,'') is null
          and lower(btrim(title)) = lower(btrim(p_title))
          and lower(btrim(coalesce(artist,''))) = lower(btrim(coalesce(p_artist,''))))
    order by created_at, id limit 1;
  if v_song is null then
    insert into public.suggestion_songs(title, artist, youtube_id, youtube_url, thumbnail_url, source_type, is_active, is_featured)
      values(p_title, p_artist, p_youtube_id, p_youtube_url, p_thumbnail_url, 'imported', false, false)
      returning id into v_song;
  end if;

  insert into public.suggestion_curated_entries(workspace_id, song_id, moment_id, title, artist, youtube_id, youtube_url, thumbnail_url)
    values(p_workspace, v_song, v_moment, p_title, p_artist, p_youtube_id, p_youtube_url, p_thumbnail_url)
    on conflict(workspace_id,song_id,moment_id) do update set is_active = true, updated_at = now()
    returning id into v_entry;

  -- Somente o workspace que iniciou sua curadoria muda para o novo catálogo.
  -- Configurações existentes são preservadas.
  insert into public.suggestion_curated_catalog_settings(workspace_id)
    values(p_workspace) on conflict(workspace_id) do nothing;
  return v_entry;
end;
$$;

revoke all on function public.save_curated_repertoire_song(uuid,text,text,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.save_curated_repertoire_song(uuid,text,text,text,text,text,text,text) to service_role;
commit;
