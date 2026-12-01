-- Private, event-scoped operational state. All access through authenticated server routes.
create table public.event_live_sessions (
 event_id uuid primary key references public.events(id) on delete cascade,
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 status text not null default 'ready' check (status in ('ready','live','finished')),
 version integer not null default 0 check(version>=0),
 original_tracks jsonb not null check(jsonb_typeof(original_tracks)='array'),
 tracks jsonb not null check(jsonb_typeof(tracks)='array'),
 current_track_id text,
 scheduled_at timestamptz,
 started_at timestamptz,
 finished_at timestamptz,
 audit_log jsonb not null default '[]'::jsonb check(jsonb_typeof(audit_log)='array'),
 updated_at timestamptz not null default now(),
 check ((status='ready' and started_at is null and finished_at is null) or
 (status='live' and started_at is not null and finished_at is null) or
 (status='finished' and started_at is not null and finished_at>=started_at))
);
alter table public.event_live_sessions enable row level security;
revoke all on public.event_live_sessions from public,anon,authenticated;
grant select,insert,update on public.event_live_sessions to service_role;
create index event_live_sessions_workspace_status_idx on public.event_live_sessions(workspace_id,status);
create table public.live_song_materials (
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 song_key text not null,
 kind text not null check(kind in ('lyrics','chords','notes')),
 body text not null check(length(body)<=30000),
 updated_by uuid not null,
 updated_at timestamptz not null default now(),
 primary key(workspace_id,song_key,kind)
);
alter table public.live_song_materials enable row level security;
revoke all on public.live_song_materials from public,anon,authenticated;
grant select,insert,update on public.live_song_materials to service_role;
