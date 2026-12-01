-- Etapa 1: curadoria por workspace, sem alterar o acervo legado.
-- O corte de leitura sera feito somente apos a integracao e homologacao.
begin;

create table public.suggestion_curated_catalog_settings (
  workspace_id uuid primary key references public.workspaces(id) on delete cascade,
  legacy_enabled boolean not null default false,
  curated_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

-- A musica continua usando seu ID original (favoritos e repertoire_items).
-- A associacao editorial permite reutiliza-la em momentos diferentes sem duplicar
-- suggestion_songs nem alterar suas referencias historicas.
create table public.suggestion_curated_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  song_id uuid not null references public.suggestion_songs(id) on delete restrict,
  moment_id uuid not null references public.suggestion_moments(id) on delete restrict,
  title text not null check (btrim(title) <> ''),
  artist text,
  youtube_url text,
  youtube_id text,
  thumbnail_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(workspace_id, song_id, moment_id)
);

create index suggestion_curated_entries_workspace_active_idx
  on public.suggestion_curated_entries(workspace_id, is_active, moment_id);

-- A API usa service_role depois de validar o administrador e o workspace.
-- Nenhum identificador de evento, nome de cliente ou nota privada e copiado.
alter table public.suggestion_curated_catalog_settings enable row level security;
alter table public.suggestion_curated_entries enable row level security;
revoke all on public.suggestion_curated_catalog_settings, public.suggestion_curated_entries from public, anon, authenticated;
grant select, insert, update, delete on public.suggestion_curated_catalog_settings, public.suggestion_curated_entries to service_role;

commit;
