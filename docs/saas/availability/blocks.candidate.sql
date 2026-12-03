-- Candidate for isolated Supabase homologation. Not applied to production.
begin;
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
-- No client grant or policy. Access via authenticated, workspace-scoped server routes.
-- The contact FK is canonical; workspace is resolved through contacts, never duplicated.
commit;
