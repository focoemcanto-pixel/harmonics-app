-- Disable the client feature flag first; this reverses only the new realtime objects.
begin;
do $$
declare t text;
begin
  foreach t in array array['events','invites','event_musicians','repertoire_config','repertoire_items','precontracts','contracts'] loop
    execute format('drop trigger if exists harmonics_rt_insert_v1 on public.%I',t);
    execute format('drop trigger if exists harmonics_rt_update_v1 on public.%I',t);
    execute format('drop trigger if exists harmonics_rt_delete_v1 on public.%I',t);
  end loop;
end;
$$;
drop policy if exists harmonics_member_sync_receive_v1 on realtime.messages;
drop policy if exists harmonics_member_sync_boundary_v1 on realtime.messages;
drop policy if exists harmonics_member_sync_no_client_send_v1 on realtime.messages;
drop trigger if exists harmonics_rt_access_update_v1 on public.contacts;
drop trigger if exists harmonics_rt_access_delete_v1 on public.contacts;
drop trigger if exists harmonics_rt_access_update_v1 on public.workspace_members;
drop trigger if exists harmonics_rt_access_delete_v1 on public.workspace_members;
drop trigger if exists harmonics_rt_access_update_v1 on public.workspaces;
drop function if exists harmonics_realtime.invalidate_access();
drop function if exists harmonics_realtime.invalidate_statement();
drop function if exists harmonics_realtime.emit_event(uuid,uuid,uuid[],text);
drop function if exists harmonics_realtime.may_receive(text);
drop schema if exists harmonics_realtime;
commit;
