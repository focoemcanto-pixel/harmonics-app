-- Only server-side administrator calls this function. No delete or overwrite.
create or replace function public.import_empty_repertoire_draft(p_workspace uuid,p_event uuid,p_draft jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare
 c public.repertoire_config%rowtype;
 token_id uuid;
 r jsonb;
 n integer:=0;
 exit_count integer:=0;
 exit_row jsonb;
begin
 if jsonb_typeof(p_draft->'rows') is distinct from 'array' then raise exception 'Lista inválida.'; end if;
 if jsonb_array_length(p_draft->'rows') not between 1 and 60 or length(coalesce(p_draft->>'notes',''))>16000 then raise exception 'Limite de importação excedido.'; end if;
 -- Serialize with other writes during this short transaction; never delete rows.
 lock table public.repertoire_items,public.repertoire_config in share row exclusive mode;
 perform 1 from public.events where id=p_event and workspace_id=p_workspace and lower(status)='confirmado' for update;
 if not found then raise exception 'Evento indisponível.'; end if;
 if exists(select 1 from public.repertoire_items where event_id=p_event) or exists(select 1 from public.event_live_sessions where event_id=p_event) then raise exception 'Já existe repertório ou sessão Live. Nada foi alterado.'; end if;
 select * into c from public.repertoire_config where event_id=p_event;
 if found and (c.is_locked or upper(c.status) not in ('NAO_INICIADO','NAO_ENVIADO','RASCUNHO','EM_EDICAO','LIBERADO') or c.submitted_at is not null or nullif(trim(concat_ws('',c.ante_room_style,c.ante_room_notes,c.antesala_style,c.antesala_notes,c.reception_duration,c.reception_genres,c.reception_artists,c.reception_notes,c.receptivo_duration::text,c.receptivo_genres,c.receptivo_artists,c.receptivo_notes,c.exit_song,c.exit_reference,c.exit_notes,c.exit_song_name,c.exit_reference_link,c.desired_songs,c.general_notes,c.preferred_artists,c.repertoire_pdf_url)),'') is not null or coalesce(cardinality(c.selected_styles),0)>0) then raise exception 'Já existe conteúdo ou configuração bloqueada. Nada foi alterado.'; end if;
 if c.repertoire_token_id is not null then
  select id into token_id from public.repertoire_tokens where id=c.repertoire_token_id and event_id=p_event and workspace_id=p_workspace and status='open' and (expires_at is null or expires_at>now());
  if token_id is null then raise exception 'Token de repertório indisponível. Revise o acesso do cliente.'; end if;
 else
  select id into token_id from public.repertoire_tokens where event_id=p_event and workspace_id=p_workspace and status='open' and (expires_at is null or expires_at>now()) order by created_at desc limit 1;
  if token_id is null then
   insert into public.repertoire_tokens(event_id,workspace_id,token,status) values(p_event,p_workspace,replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-',''),'open') returning id into token_id;
  end if;
 end if;
 for r in select value from jsonb_array_elements(p_draft->'rows') loop
  if coalesce(r->>'section','') not in ('cortejo','cerimonia','saida') or coalesce(length(trim(r->>'title')),0) not between 1 and 240 or coalesce(length(trim(r->>'moment')),0) not between 1 and 200 or length(coalesce(r->>'notes',''))>3000 or length(coalesce(r->>'artist',''))>160 or (coalesce(r->>'videoId','')<>'' and r->>'videoId' !~ '^[A-Za-z0-9_-]{11}$') then raise exception 'Linha inválida.'; end if;
  n:=n+1;
  if r->>'section'='saida' then exit_count:=exit_count+1;exit_row:=r;end if;
  if exit_count>1 then raise exception 'Somente uma saída é suportada.';end if;
  insert into public.repertoire_items(event_id,workspace_id,repertoire_token_id,section,item_order,who_enters,moment,label,song_name,artists,notes,type,reference_video_id,reference_link,reference_title,reference_channel)
  values(p_event,p_workspace,token_id,r->>'section',n,case when r->>'section'='cortejo' then r->>'moment' end,r->>'moment',r->>'moment',r->>'title',nullif(r->>'artist',''),nullif(r->>'notes',''),case when r->>'section'='cortejo' then 'entrada' else r->>'section' end,nullif(r->>'videoId',''),case when coalesce(r->>'videoId','')<>'' then 'https://www.youtube.com/watch?v='||(r->>'videoId') end,nullif(left(r->>'referenceTitle',300),''),nullif(left(r->>'referenceChannel',200),''));
 end loop;
 insert into public.repertoire_config(event_id,repertoire_token_id,status,is_locked,general_notes,exit_song,exit_reference,exit_reference_video_id,exit_reference_title,exit_reference_channel,exit_notes,last_saved_at,updated_at)
 values(p_event,token_id,'RASCUNHO',false,nullif(p_draft->>'notes',''),exit_row->>'title',case when coalesce(exit_row->>'videoId','')<>'' then 'https://www.youtube.com/watch?v='||(exit_row->>'videoId') end,nullif(exit_row->>'videoId',''),nullif(left(exit_row->>'referenceTitle',300),''),nullif(left(exit_row->>'referenceChannel',200),''),nullif(exit_row->>'notes',''),now(),now())
 on conflict(event_id) do update set repertoire_token_id=excluded.repertoire_token_id,status=excluded.status,is_locked=false,general_notes=excluded.general_notes,exit_song=excluded.exit_song,exit_reference=excluded.exit_reference,exit_reference_video_id=excluded.exit_reference_video_id,exit_reference_title=excluded.exit_reference_title,exit_reference_channel=excluded.exit_reference_channel,exit_notes=excluded.exit_notes,last_saved_at=excluded.last_saved_at,updated_at=excluded.updated_at;
 return n;
end;
$$;
revoke all on function public.import_empty_repertoire_draft(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.import_empty_repertoire_draft(uuid,uuid,jsonb) to service_role;
