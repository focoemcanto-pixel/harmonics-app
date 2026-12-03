-- Already applied via Supabase migration API on 2026-12-03; exact migration history version.
begin;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('contact-avatars','contact-avatars',false,262144,array['image/jpeg']::text[]);
create policy contact_avatar_server_only on storage.objects as restrictive for all to anon,authenticated using (bucket_id <> 'contact-avatars') with check (bucket_id <> 'contact-avatars');
create table public.contact_availability_blocks (
 id uuid primary key default gen_random_uuid(),
 contact_id uuid not null references public.contacts(id) on delete cascade,
 start_date date not null,
 end_date date not null,
 created_at timestamptz not null default now(),
 constraint contact_availability_block_range check(end_date>=start_date and end_date-start_date<=365),
 constraint contact_availability_block_unique unique(contact_id,start_date,end_date)
);
alter table public.contact_availability_blocks enable row level security;
revoke all on public.contact_availability_blocks from public,anon,authenticated;
grant select,insert,update,delete on public.contact_availability_blocks to service_role;
commit;
