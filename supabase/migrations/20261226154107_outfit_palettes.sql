-- Trajes: paletas/combinações do workspace, vínculo com o evento e referências visuais com aprovação.
-- Aplicada em 26/12/2026 com autorização do proprietário (só o banco; o portal novo segue sem publicar, PR #921).
-- RLS ligada, sem política e sem grant para anon/authenticated: só as rotas autenticadas do servidor leem e gravam.
begin;
create table public.outfit_palettes (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 name text not null check(length(btrim(name)) between 2 and 60),
 colors jsonb not null check(jsonb_typeof(colors)='array' and jsonb_array_length(colors) between 1 and 5),
 mens_items jsonb not null default '[]'::jsonb check(jsonb_typeof(mens_items)='array' and jsonb_array_length(mens_items)<=6),
 womens_note text not null default '' check(length(womens_note)<=300),
 is_active boolean not null default true,
 created_by uuid,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(id,workspace_id)
);
create unique index outfit_palettes_name_idx on public.outfit_palettes(workspace_id,lower(btrim(name))) where is_active;
create table public.event_outfits (
 event_id uuid primary key references public.events(id) on delete cascade,
 workspace_id uuid not null,
 palette_id uuid not null,
 mode text not null default 'obrigatorio' check(mode in ('obrigatorio','referencia')),
 instructions text not null default '' check(length(instructions)<=1000),
 updated_by uuid,
 updated_at timestamptz not null default now(),
 foreign key(palette_id,workspace_id) references public.outfit_palettes(id,workspace_id) on delete cascade
);
create index event_outfits_palette_idx on public.event_outfits(palette_id,workspace_id);
-- requested: na fila do gerador · pending: imagem pronta, esperando aprovação · approved: visível aos membros
-- rejected: recusada · outdated: a combinação mudou depois da imagem
create table public.outfit_references (
 id uuid primary key default gen_random_uuid(),
 workspace_id uuid not null,
 palette_id uuid not null,
 kind text not null check(kind in ('masculino','feminino')),
 status text not null default 'requested' check(status in ('requested','pending','approved','rejected','outdated')),
 storage_path text,
 source text not null default 'gerada' check(source in ('gerada','enviada')),
 requested_by uuid,
 decided_by uuid,
 decided_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 foreign key(palette_id,workspace_id) references public.outfit_palettes(id,workspace_id) on delete cascade,
 check(status not in ('pending','approved') or storage_path is not null),
 check(status<>'approved' or (decided_by is not null and decided_at is not null))
);
create index outfit_references_palette_idx on public.outfit_references(palette_id,workspace_id,status);
create unique index outfit_references_one_request_idx on public.outfit_references(palette_id,kind) where status='requested';
alter table public.outfit_palettes enable row level security;
alter table public.event_outfits enable row level security;
alter table public.outfit_references enable row level security;
revoke all on public.outfit_palettes,public.event_outfits,public.outfit_references from public,anon,authenticated;
grant select,insert,update,delete on public.outfit_palettes,public.event_outfits,public.outfit_references to service_role;

-- O traje só pode apontar para paleta do MESMO workspace do evento.
create function public.event_outfits_same_workspace() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 if not exists(select 1 from public.events e where e.id=new.event_id and e.workspace_id=new.workspace_id) then
  raise exception 'Evento de outro workspace' using errcode='23514';
 end if;
 return new;
end $$;
revoke all on function public.event_outfits_same_workspace() from public,anon,authenticated;
create trigger event_outfits_same_workspace before insert or update on public.event_outfits for each row execute function public.event_outfits_same_workspace();

-- Mudou cor ou peça: a imagem deixa de representar a combinação e sai do ar até nova aprovação.
create function public.outfit_palette_changed() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
 if new.colors is distinct from old.colors or new.mens_items is distinct from old.mens_items then
  update public.outfit_references set status='outdated',updated_at=now() where palette_id=new.id and status in ('requested','pending','approved');
 end if;
 return new;
end $$;
revoke all on function public.outfit_palette_changed() from public,anon,authenticated;
create trigger outfit_palette_changed after update on public.outfit_palettes for each row execute function public.outfit_palette_changed();

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('outfit-references','outfit-references',false,524288,array['image/webp','image/jpeg']::text[]);
create policy outfit_reference_server_only on storage.objects as restrictive for all to anon,authenticated using (bucket_id <> 'outfit-references') with check (bucket_id <> 'outfit-references');
commit;
