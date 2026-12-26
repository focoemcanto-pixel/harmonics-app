-- Desfaz 20261226154106_member_song_study.sql. As marcas voltam a existir só no aparelho de cada membro.
begin;
drop function if exists public.member_song_study_put(uuid,jsonb);
drop table if exists public.member_song_study;
commit;
