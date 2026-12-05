# Realtime e abertura do painel do membro

## Contract
- One private channel for the authorized global agenda or personal contact. Never use user_metadata, public topics, or row payloads. Clients cannot publish in this namespace.
- Source of truth remains existing authorized dashboard reads. Signals coalesce over 250 ms, with at least 1 s between automatic refresh starts. One refresh queue per authenticated identity serializes work and prioritizes full refreshes over partial requests. The global agenda reads only repertoire data for a repertoire signal. Other changes and reconnection reconcile the authorized dashboard in place. The fallback runs every 2 minutes while disconnected, and connected reconciliation every 5–7 minutes, only while visible and online.
- The Home snapshot stores display fields locally for 5 minutes, capped at 128,000 characters. Restoration verifies user, member, workspace and current event access. For personal agenda, the existing invite response supplies verification while the other datasets load. Global agenda uses a scoped endpoint returning only authorized IDs. Private HTTP responses use `private, no-store`. Scope changes, logout, expired cache, and access denials clear the snapshot.
- New complete dashboards commit only after all reads complete. Timeout cannot commit a late result. Sign-out/account switch invalidates the old queue. Refresh failure does not erase a verified snapshot; explicit access denial does. Player code untouched. Scale modal revalidates while open but not while builder edits; repertoire editor/Live session are not hot-replaced.
- SQL uses private database Broadcast with an empty payload and separate agenda and repertoire events. Statement triggers deduplicate a bulk change by event and recipient. Permission change triggers request revalidation on the prior topics. Trigger failure emits warning rather than breaking business writes. No production SQL was applied.
- Client feature flag NEXT_PUBLIC_MEMBER_REALTIME_ENABLED=1 is OFF by default. Do not enable in production until isolated tests and review. No new dependencies, no new paid branch.
- No runtime dependency or paid service was added. Fan-out is one agenda signal plus one personal signal per distinct affected contact in each event per statement. Measure Realtime message quota, peak connections, write latency and request volume before rollout.

## Order and gates
1. Local disposable Supabase: execute candidate SQL, verify realtime.messages RLS and policies, schema grants, security advisors. Check migration syntax and actual trigger execution, including multi-row insert/update/delete, cascade, reassignment and unrelated tenant. Verify rollback and re-apply.
2. Two synthetic workspaces; admin, ordinary musician, delegated manager, inactive contact, anonymous and cross-tenant account. Attempt to join wrong topics and send client broadcasts; both denied. Confirm own invite, roster update, event edit, repertoire release and bulk items update reach only intended channels. Test revoke while connected, no sensitive payload, expiry/reconnect and deleted assignments. Audit existing dashboard API/RLS independently; feature grants no additional data read access.
3. With flag enabled in isolated build, Chromium and WebKit/iPhone: keep Home/Agenda/Requests open, send invite, change scale, release repertoire, background/foreground, network disconnect/reconnect, rapid bursts, logout/other account; player must continue during refresh; editor must not lose unsaved changes. Confirm no full page reload and no stale global roster after fallback.
4. Record metrics and quota. Compare baseline, validate full npm test and build. Only then generate migration via existing Supabase migration workflow and apply with explicit rollout. Turn flag on only after database policy and trigger verification. Rollback: turn flag off, deploy last stable version if needed, then run scoped rollback SQL. Never use production writes as tests.

Candidate SQL files are intentionally under docs, not executable migrations.


## Rollout and rollback

Apply the candidate only after isolated Supabase authorization, transport, and load checks pass. Use the current Supabase migration workflow. Enable `NEXT_PUBLIC_MEMBER_REALTIME_ENABLED=1` at build time on the verified Worker release. Check the installed PWA and an authenticated mobile session before expanding rollout. On rollback, deploy the last verified Worker with the flag off, then apply the scoped SQL rollback. Leave the original notification providers and the Harmonics Live/News Live flow on their existing release.

Supabase authorizes private channels when they join and caches the authorization. Revocation broadcasts use an empty payload to request a fresh guarded read, and data access remains subject to the existing authorization on every fetch. Hosted acceptance must cover revocation during an open connection, not just a new channel join.
