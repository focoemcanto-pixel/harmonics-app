-- Candidate SQL for isolated homologation only. Do not apply to production yet.
-- Uses Broadcast invalidation (not Postgres Changes). No record contents leave DB.
-- Apply and rollback in one isolated test DB before generating the production migration.
begin;
create schema if not exists harmonics_realtime;
revoke all on schema harmonics_realtime from public, anon, authenticated;
grant usage on schema harmonics_realtime to authenticated;

create or replace function harmonics_realtime.may_receive(target_topic text)
returns boolean language sql stable security definer set search_path=pg_catalog
as $$
  select auth.uid() is not null and (
    exists (
      select 1 from public.workspace_members wm
      join public.workspaces w on w.id=wm.workspace_id and w.status='active'
      where wm.user_id=auth.uid() and wm.status='active'
        and lower(coalesce(wm.role,'')) in ('owner','admin','administrador')
        and target_topic='harmonics:member-sync:v1:'||w.id::text||':agenda'
    ) or exists (
      select 1 from public.contacts c
      join public.workspaces w on w.id=c.workspace_id and w.status='active'
      join auth.users u on u.id=auth.uid() and u.email_confirmed_at is not null
        and lower(trim(u.email))=lower(trim(c.email))
      where c.is_active=true and c.contact_type in ('musician','staff')
        and (
          target_topic='harmonics:member-sync:v1:'||w.id::text||':contact:'||c.id::text
          or (c.can_view_all_events=true and target_topic='harmonics:member-sync:v1:'||w.id::text||':agenda')
        )
        and not exists (
          select 1 from public.contacts other
          where other.workspace_id=c.workspace_id and other.id<>c.id
            and other.is_active=true and other.contact_type in ('musician','staff')
            and lower(trim(other.email))=lower(trim(c.email))
        )
    )
  );
$$;
revoke all on function harmonics_realtime.may_receive(text) from public,anon,authenticated;
grant execute on function harmonics_realtime.may_receive(text) to authenticated;

-- Only authenticated receivers; no INSERT policy for this feature. No broad USING(true).
create policy harmonics_member_sync_receive_v1 on realtime.messages
  for select to authenticated
  using (extension='broadcast' and harmonics_realtime.may_receive(realtime.topic()));
-- Defense in depth: unrelated future permissive policies must not widen this namespace.
create policy harmonics_member_sync_boundary_v1 on realtime.messages
  as restrictive for select to authenticated
  using (coalesce(realtime.topic(),'') not like 'harmonics:member-sync:v1:%'
    or (extension='broadcast' and harmonics_realtime.may_receive(realtime.topic())));
create policy harmonics_member_sync_no_client_send_v1 on realtime.messages
  as restrictive for insert to authenticated,anon
  with check (coalesce(realtime.topic(),'') not like 'harmonics:member-sync:v1:%'
    and coalesce(topic,'') not like 'harmonics:member-sync:v1:%');

-- Called only from DB trigger. Invalidation contains no event ID, name, or row data.
create or replace function harmonics_realtime.emit_event(target_event uuid, target_workspace uuid, direct_contact uuid)
returns void language plpgsql security definer set search_path=pg_catalog
as $$
declare wid uuid; cid uuid; root text;
begin
  wid:=target_workspace;
  if wid is null then select workspace_id into wid from public.events where id=target_event; end if;
  -- Event deletion cascades may no longer find the parent; notify the removed contact only.
  if wid is null and direct_contact is not null then
    select workspace_id into wid from public.contacts where id=direct_contact;
    if wid is not null then
      perform realtime.send('{}'::jsonb,'invalidate','harmonics:member-sync:v1:'||wid::text||':contact:'||direct_contact::text,true);
    end if;
    return;
  end if;
  if wid is null then return; end if;
  root:='harmonics:member-sync:v1:'||wid::text;
  perform realtime.send('{}'::jsonb,'invalidate',root||':agenda',true);
  for cid in
    select distinct c.id from public.contacts c
    where c.workspace_id=wid and c.is_active=true and c.contact_type in ('musician','staff')
      and (
        c.id=direct_contact
        or exists (select 1 from public.invites i where i.event_id=target_event and i.contact_id=c.id and coalesce(i.status,'')<>'removed')
        or exists (select 1 from public.event_musicians em where em.event_id=target_event and em.musician_id=c.id and coalesce(em.is_active,true))
      )
      -- Managers receive the agenda channel, not duplicated fanout by default;
      -- retain their personal channel for permitted fallback.
  loop
    perform realtime.send('{}'::jsonb,'invalidate',root||':contact:'||cid::text,true);
  end loop;
end;
$$;
revoke all on function harmonics_realtime.emit_event(uuid,uuid,uuid) from public,anon,authenticated;

-- Each trigger uses statement transition tables to deduplicate a bulk edit/import.
-- OLD and NEW audiences both receive invalidation, including reassignment/removal.
create or replace function harmonics_realtime.invalidate_statement()
returns trigger language plpgsql security definer set search_path=pg_catalog
as $$
declare source_sql text; change record;
begin
  if tg_table_schema<>'public' or tg_table_name not in ('events','invites','event_musicians','repertoire_config','repertoire_items','precontracts','contracts') then
    return null;
  end if;
  source_sql:=case tg_op
    when 'INSERT' then 'select to_jsonb(r) as j from new_rows r'
    when 'DELETE' then 'select to_jsonb(r) as j from old_rows r'
    when 'UPDATE' then 'select to_jsonb(r) as j from old_rows r union all select to_jsonb(r) as j from new_rows r'
  end;
  for change in execute
    'select distinct '||
      case when tg_table_name='events' then '(j->>''id'')::uuid' else '(j->>''event_id'')::uuid' end||
      ' as event_id, (j->>''workspace_id'')::uuid as workspace_id, '||
      case when tg_table_name='invites' then '(j->>''contact_id'')::uuid'
           when tg_table_name='event_musicians' then '(j->>''musician_id'')::uuid'
           else 'null::uuid' end||
      ' as direct_contact from ('||source_sql||') changed where '||
      case when tg_table_name='events' then 'j->>''id'' is not null' else 'j->>''event_id'' is not null' end
  loop
    -- Do not trust workspace columns of related rows; resolve actual event workspace.
    perform harmonics_realtime.emit_event(change.event_id,
      case when tg_table_name='events' then change.workspace_id else null end,change.direct_contact);
  end loop;
  return null;
exception when others then
  -- Realtime is an auxiliary feature: a delivery error must not abort core writes.
  raise warning 'harmonics realtime invalidation failed: %',sqlstate;
  return null;
end;
$$;
revoke all on function harmonics_realtime.invalidate_statement() from public,anon,authenticated;
do $$
declare t text;
begin
  foreach t in array array['events','invites','event_musicians','repertoire_config','repertoire_items','precontracts','contracts'] loop
    execute format('create trigger harmonics_rt_insert_v1 after insert on public.%I referencing new table as new_rows for each statement execute function harmonics_realtime.invalidate_statement()',t);
    execute format('create trigger harmonics_rt_update_v1 after update on public.%I referencing old table as old_rows new table as new_rows for each statement execute function harmonics_realtime.invalidate_statement()',t);
    execute format('create trigger harmonics_rt_delete_v1 after delete on public.%I referencing old table as old_rows for each statement execute function harmonics_realtime.invalidate_statement()',t);
  end loop;
end;
$$;
commit;
