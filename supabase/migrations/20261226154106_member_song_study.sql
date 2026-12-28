-- Músicas estudadas: marca pessoal de cada membro, por evento, sincronizada entre aparelhos.
-- Aplicada em 26/12/2026 com autorização do proprietário (só o banco; o portal novo segue sem publicar, PR #921).
-- Mesmo padrão de contact_availability_blocks: RLS ligada, sem política e sem grant para anon/authenticated;
-- só as rotas autenticadas do servidor (service_role) leem e gravam, sempre com o contato verificado da sessão.
-- A chave é a MÚSICA (título|artista), não repertoire_items.id: o repertório é apagado e recriado a cada envio do cliente.
begin;
create table public.member_song_study (
 contact_id uuid not null references public.contacts(id) on delete cascade,
 event_id uuid not null references public.events(id) on delete cascade,
 song_key text not null check(length(song_key) between 3 and 520),
 studied boolean not null,
 changed_at timestamptz not null,
 updated_at timestamptz not null default now(),
 primary key(contact_id,event_id,song_key)
);
create index member_song_study_event_idx on public.member_song_study(event_id);
alter table public.member_song_study enable row level security;
revoke all on public.member_song_study from public,anon,authenticated;
grant select,insert,update,delete on public.member_song_study to service_role;

-- Gravação em lote, idempotente: vale a mudança mais recente de cada música (desmarcar fica registrado, para não voltar
-- de outro aparelho). Relógio adiantado do aparelho é limitado ao do servidor. Eventos de outro workspace são ignorados.
create function public.member_song_study_put(p_contact_id uuid, p_items jsonb) returns integer
language sql volatile security invoker set search_path = '' as $$
 with novos as (
  select distinct on (i.event_id,i.song_key) i.event_id,i.song_key,i.studied,least(i.changed_at,now()) as changed_at
  from jsonb_to_recordset(p_items) as i(event_id uuid,song_key text,studied boolean,changed_at timestamptz)
  join public.contacts c on c.id=p_contact_id and c.is_active
  join public.events e on e.id=i.event_id and e.workspace_id=c.workspace_id
  order by i.event_id,i.song_key,i.changed_at desc
 ), gravados as (
  insert into public.member_song_study as m (contact_id,event_id,song_key,studied,changed_at)
  select p_contact_id,event_id,song_key,studied,changed_at from novos
  on conflict (contact_id,event_id,song_key) do update
   set studied=excluded.studied,changed_at=excluded.changed_at,updated_at=now()
   where excluded.changed_at>m.changed_at
  returning 1
 ) select count(*)::integer from gravados;
$$;
revoke all on function public.member_song_study_put(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.member_song_study_put(uuid,jsonb) to service_role;
commit;
