create table if not exists public.suggestion_curated_reference_aliases (
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 youtube_id text not null check(youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
 song_id uuid not null references public.suggestion_songs(id) on delete cascade,
 primary key(workspace_id,youtube_id)
);
alter table public.suggestion_curated_reference_aliases enable row level security;
revoke all on public.suggestion_curated_reference_aliases from public,anon,authenticated;
grant select,insert,update,delete on public.suggestion_curated_reference_aliases to service_role;

create or replace function public.curated_wedding_popularity(p_workspace uuid)
returns table(song_id uuid,wedding_count bigint)
language sql stable security invoker set search_path=public as $$
 with active as (
   select distinct e.song_id,e.youtube_id,e.title from public.suggestion_curated_entries e
   where e.workspace_id=p_workspace and e.is_active
 ), refs as (
   select a.youtube_id,a.song_id from active a where a.youtube_id is not null
   union all
   select a.youtube_id,a.song_id from public.suggestion_curated_reference_aliases a
   where a.workspace_id=p_workspace and exists(select 1 from active x where x.song_id=a.song_id)
 ), unique_refs as (
   select r.youtube_id,min(r.song_id::text)::uuid as song_id from refs r group by r.youtube_id having count(distinct r.song_id)=1
 ), titles as (
   select lower(trim(a.title)) as title,min(a.song_id::text)::uuid as song_id
   from active a group by lower(trim(a.title)) having count(distinct a.song_id)=1
 ), history as (
   select r.event_id,r.song_name,case when r.reference_video_id ~ '^[A-Za-z0-9_-]{11}$' then r.reference_video_id
   else substring(r.reference_link from '(?:[?&]v=|youtu\.be/|youtube\.com/(?:shorts|embed|live)/)([A-Za-z0-9_-]{11})') end as ref
   from public.repertoire_items r join public.events e on e.id=r.event_id and e.workspace_id=r.workspace_id
   where r.workspace_id=p_workspace and e.event_date < (now() at time zone 'America/Bahia')::date
   and lower(trim(e.event_type)) like '%casamento%' and lower(trim(e.status))='confirmado'
 ), matched as (
   select h.event_id,coalesce(r.song_id,t.song_id) as song_id
   from history h left join unique_refs r on r.youtube_id=h.ref
   left join titles t on h.ref is null and lower(trim(h.song_name))=t.title
 )
 select m.song_id,count(distinct m.event_id) from matched m where m.song_id is not null group by m.song_id;
$$;
revoke all on function public.curated_wedding_popularity(uuid) from public,anon,authenticated;
grant execute on function public.curated_wedding_popularity(uuid) to service_role;
