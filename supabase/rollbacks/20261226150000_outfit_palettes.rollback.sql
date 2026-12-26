-- Desfaz 20261226150000_outfit_palettes.sql. Apaga paletas, vínculos e referências. As imagens do bucket precisam ser
-- removidas antes pela API de Storage; o bucket só sai se estiver vazio.
begin;
drop table if exists public.outfit_references,public.event_outfits,public.outfit_palettes;
drop function if exists public.event_outfits_same_workspace();
drop function if exists public.outfit_palette_changed();
drop policy if exists outfit_reference_server_only on storage.objects;
delete from storage.buckets where id='outfit-references';
commit;
