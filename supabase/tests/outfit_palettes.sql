-- Prova local (banco descartável). Depois de supabase/local/*.sql, do esquema storage mínimo e da migração 20261226154107.
begin;
insert into workspaces(id,key,name,slug) values ('00000000-0000-4000-8000-00000000a001','ws-a','A','ws-a'),('00000000-0000-4000-8000-00000000b001','ws-b','B','ws-b');
insert into events(id,workspace_id,client_name,event_date,status) values ('00000000-0000-4000-8000-00000000a003','00000000-0000-4000-8000-00000000a001','Evento A','2094-05-20','confirmado'),('00000000-0000-4000-8000-00000000b003','00000000-0000-4000-8000-00000000b001','Evento B','2094-05-20','confirmado');
set local role service_role;
do $$
declare wa uuid:='00000000-0000-4000-8000-00000000a001'; wb uuid:='00000000-0000-4000-8000-00000000b001'; ea uuid:='00000000-0000-4000-8000-00000000a003'; eb uuid:='00000000-0000-4000-8000-00000000b003'; p uuid; r uuid;
begin
 insert into outfit_palettes(workspace_id,name,colors) values(wa,'Preto total','[{"name":"Preto","hex":"#141414"}]') returning id into p;
 begin insert into outfit_palettes(workspace_id,name,colors) values(wa,' preto TOTAL ','[{"name":"Preto","hex":"#141414"}]'); raise exception 'NOME REPETIDO ACEITO'; exception when unique_violation then null; end;
 insert into outfit_palettes(workspace_id,name,colors) values(wb,'Preto total','[{"name":"Preto","hex":"#141414"}]');
 insert into event_outfits(event_id,workspace_id,palette_id) values(ea,wa,p);
 begin insert into event_outfits(event_id,workspace_id,palette_id) values(eb,wb,p); raise exception 'PALETA DE OUTRO WORKSPACE ACEITA'; exception when foreign_key_violation then null; end;
 begin insert into event_outfits(event_id,workspace_id,palette_id) values(eb,wa,p); raise exception 'EVENTO DE OUTRO WORKSPACE ACEITO'; exception when check_violation then null; end;
 insert into outfit_references(workspace_id,palette_id,kind) values(wa,p,'masculino') returning id into r;
 begin insert into outfit_references(workspace_id,palette_id,kind) values(wa,p,'masculino'); raise exception 'PEDIDO DUPLICADO ACEITO'; exception when unique_violation then null; end;
 begin update outfit_references set status='approved' where id=r; raise exception 'APROVOU SEM IMAGEM'; exception when check_violation then null; end;
 update outfit_references set status='pending',storage_path='x' where id=r;
 begin update outfit_references set status='approved' where id=r; raise exception 'APROVOU SEM RESPONSÁVEL'; exception when check_violation then null; end;
 update outfit_references set status='approved',decided_by=wa,decided_at=now() where id=r;
 update outfit_palettes set name='Preto' where id=p; assert (select status from outfit_references where id=r)='approved','renomear não derruba a imagem';
 update outfit_palettes set colors='[{"name":"Azul","hex":"#1E2B4A"}]' where id=p; assert (select status from outfit_references where id=r)='outdated','mudar a cor tira a imagem do ar';
end $$;
reset role;
do $$ declare r text; t text; begin
 foreach r in array array['anon','authenticated'] loop foreach t in array array['outfit_palettes','event_outfits','outfit_references'] loop
  execute format('set local role %I',r);
  begin execute format('select 1 from public.%I',t); raise exception 'LEITURA ABERTA % %',r,t; exception when insufficient_privilege then null; end;
  begin execute format('delete from public.%I',t); raise exception 'ESCRITA ABERTA % %',r,t; exception when insufficient_privilege then null; end;
  reset role;
 end loop; end loop;
 assert (select bool_and(relrowsecurity) from pg_class where oid in ('outfit_palettes'::regclass,'event_outfits'::regclass,'outfit_references'::regclass)),'RLS ligada';
 assert not (select public from storage.buckets where id='outfit-references'),'bucket privado';
end $$;
rollback;
\echo outfit_palettes: OK
