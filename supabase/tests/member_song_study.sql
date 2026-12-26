-- Prova local (banco descartável): service_role grava; anon/authenticated não leem nem gravam; a mudança mais recente vence.
-- Depois de aplicar supabase/local/*.sql e a migração 20261226140000. Falha = exceção.
begin;
insert into workspaces(id,key,name,slug) values ('00000000-0000-4000-8000-00000000a001','ws-a','A','ws-a'),('00000000-0000-4000-8000-00000000b001','ws-b','B','ws-b');
insert into contacts(id,workspace_id,name,contact_type,email) values ('00000000-0000-4000-8000-00000000a002','00000000-0000-4000-8000-00000000a001','Membro A','musician','a@example.test');
insert into events(id,workspace_id,client_name,event_date,status) values ('00000000-0000-4000-8000-00000000a003','00000000-0000-4000-8000-00000000a001','Evento A','2094-05-20','confirmado'),('00000000-0000-4000-8000-00000000b003','00000000-0000-4000-8000-00000000b001','Evento B','2094-05-20','confirmado');
create function pg_temp.put(ev text,k text,v boolean,t timestamptz) returns integer language sql as $$ select public.member_song_study_put('00000000-0000-4000-8000-00000000a002',jsonb_build_array(jsonb_build_object('event_id',ev,'song_key',k,'studied',v,'changed_at',t))) $$;
set local role service_role;
do $$
declare a text:='00000000-0000-4000-8000-00000000a003'; b text:='00000000-0000-4000-8000-00000000b003'; t0 timestamptz:=now()-interval '1 hour';
begin
 assert public.member_song_study_put('00000000-0000-4000-8000-00000000a002',jsonb_build_array(jsonb_build_object('event_id',a,'song_key','m:x|','studied',true,'changed_at',t0)))=1,'grava';
 assert public.member_song_study_put('00000000-0000-4000-8000-00000000a002',jsonb_build_array(jsonb_build_object('event_id',a,'song_key','m:x|','studied',true,'changed_at',t0)))=0,'repetir não muda nada';
 assert public.member_song_study_put('00000000-0000-4000-8000-00000000a002',jsonb_build_array(jsonb_build_object('event_id',a,'song_key','m:x|','studied',false,'changed_at',t0-interval '1 min')))=0,'mudança velha não vence';
 assert (select studied from member_song_study),'continua estudada';
 assert public.member_song_study_put('00000000-0000-4000-8000-00000000a002',jsonb_build_array(jsonb_build_object('event_id',a,'song_key','m:x|','studied',false,'changed_at',t0+interval '1 min')))=1,'mudança nova vence';
 assert not (select studied from member_song_study),'desmarcada fica registrada';
 assert public.member_song_study_put('00000000-0000-4000-8000-00000000a002',jsonb_build_array(jsonb_build_object('event_id',b,'song_key','m:x|','studied',true,'changed_at',t0)))=0,'evento de outro workspace é ignorado';
 perform public.member_song_study_put('00000000-0000-4000-8000-00000000a002',jsonb_build_array(jsonb_build_object('event_id',a,'song_key','m:futuro|','studied',true,'changed_at',now()+interval '9 days')));
 assert (select changed_at<=now() from member_song_study where song_key='m:futuro|'),'relógio adiantado é limitado';
 assert (select count(*) from member_song_study)=2,'duas linhas';
end $$;
reset role;
do $$
declare r text;
begin
 foreach r in array array['anon','authenticated'] loop
  execute format('set local role %I',r);
  begin perform 1 from public.member_song_study; raise exception 'LEITURA ABERTA para %',r; exception when insufficient_privilege then null; end;
  begin insert into public.member_song_study values ('00000000-0000-4000-8000-00000000a002','00000000-0000-4000-8000-00000000a003','m:y|',true,now()); raise exception 'ESCRITA ABERTA para %',r; exception when insufficient_privilege then null; end;
  begin perform public.member_song_study_put('00000000-0000-4000-8000-00000000a002','[]'::jsonb); raise exception 'FUNÇÃO ABERTA para %',r; exception when insufficient_privilege then null; end;
  reset role;
 end loop;
 assert (select relrowsecurity from pg_class where oid='public.member_song_study'::regclass),'RLS ligada';
end $$;
delete from events where id='00000000-0000-4000-8000-00000000a003';
do $$ begin assert (select count(*) from member_song_study)=0,'apagar o evento apaga as marcas'; end $$;
rollback;
\echo member_song_study: OK
