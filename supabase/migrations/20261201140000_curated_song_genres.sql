-- Classificação musical por composição/referência e por workspace, sem duplicar momentos.
create table if not exists public.suggestion_curated_song_genres (
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  song_id uuid not null references public.suggestion_songs(id) on delete cascade,
  genres text[] not null default '{}',
  updated_at timestamptz not null default now(),
  primary key (workspace_id, song_id),
  check (genres <@ array['Gospel','Gospel Instrumental','Clássico','Clássico Instrumental','Instrumental','Romântico','Pop','MPB','Sertanejo','Samba e pagode','Trilha sonora','Rock','Jazz','Católico','Infantil','Outros']::text[])
);
alter table public.suggestion_curated_song_genres enable row level security;
revoke all on public.suggestion_curated_song_genres from public, anon, authenticated;
grant select, insert, update, delete on public.suggestion_curated_song_genres to service_role;
