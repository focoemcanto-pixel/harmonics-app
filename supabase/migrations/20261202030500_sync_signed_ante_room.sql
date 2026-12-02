-- Project contracted guest reception only after the signature has become effective.
-- Existing legacy events without an explicit service are deliberately not changed.
create or replace function public.sync_signed_ante_room()
returns trigger language plpgsql security invoker set search_path='' as $$
declare spec jsonb; prior jsonb; specs jsonb; mins integer; additional numeric;
begin
 if new.status is distinct from 'signed' or new.signed_at is null or new.event_id is null then return new; end if;
 if tg_op='UPDATE' then
  if old.status is not distinct from new.status and old.signed_at is not distinct from new.signed_at and old.raw_payload->'precontract_snapshot'->'service_specs' is not distinct from new.raw_payload->'precontract_snapshot'->'service_specs' then return new; end if;
  if jsonb_typeof(old.raw_payload->'precontract_snapshot'->'service_specs')='array' then
   select x into prior from jsonb_array_elements(old.raw_payload->'precontract_snapshot'->'service_specs') x where lower(x->>'kind') in ('antesala','antessala') limit 1;
  end if;
 end if;
 specs:=new.raw_payload->'precontract_snapshot'->'service_specs';
 if jsonb_typeof(specs) is distinct from 'array' then return new; end if;
 select x into spec from jsonb_array_elements(specs) x where lower(x->>'kind') in ('antesala','antessala') limit 1;
 if spec is null and prior is null then return new; end if;
 if spec is not null then
  mins:=(spec->>'duration_minutes')::integer;
  additional:=coalesce((spec->>'price_amount')::numeric,0);
  if mins is null or mins not between 1 and 1440 or additional not between 0 and 1000000 then raise exception 'Antessala contratada inválida'; end if;
 end if;
 update public.events set has_antesala=spec is not null,antesala_enabled=spec is not null,
  antesala_duration_minutes=mins,antesala_price_increment=coalesce(additional,0),
  antesala_requested_by_client=false,antesala_request_status=case when spec is not null then 'approved' else null end
 where id=new.event_id and workspace_id=new.workspace_id;
 return new;
end;
$$;
revoke all on function public.sync_signed_ante_room() from public,anon,authenticated;
grant execute on function public.sync_signed_ante_room() to service_role;
create trigger sync_signed_ante_room
 after insert or update of status,signed_at,raw_payload on public.contracts
 for each row execute function public.sync_signed_ante_room();
