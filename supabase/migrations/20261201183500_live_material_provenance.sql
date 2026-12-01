-- Additive migration. Historical materials retain unknown provenance.
alter table public.live_song_materials
 add column source_provenance jsonb;
alter table public.live_song_materials
 add constraint live_song_materials_source_provenance_object
 check (source_provenance is null or (jsonb_typeof(source_provenance)='object' and octet_length(source_provenance::text)<=12000));
create or replace function public.preserve_live_material_provenance()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if old.source_provenance is not null and new.source_provenance is null then
  new.source_provenance := old.source_provenance;
 end if;
 if old.body is distinct from new.body and new.source_provenance is not null then
  new.source_provenance := new.source_provenance || jsonb_build_object('edited_after_approval',true,'last_edit_at',new.updated_at);
 end if;
 return new;
end;
$$;
revoke all on function public.preserve_live_material_provenance() from public,anon,authenticated;
grant execute on function public.preserve_live_material_provenance() to service_role;
create trigger preserve_live_material_provenance
 before update on public.live_song_materials for each row
 execute function public.preserve_live_material_provenance();
