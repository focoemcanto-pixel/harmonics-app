# Realtime do painel do membro — fase 1

## Contract
- One private channel for the authorized global agenda or personal contact. Never use user_metadata, public topics, or row payloads. Clients cannot publish in this namespace.
- Source of truth remains existing authorized dashboard reads. Notifications coalesce (1.2s debounce, minimum 5s between automatic refreshes), one refresh queue per authenticated identity. Reconcile on foreground, pageshow, online and subscription/reconnect; 2 minute disconnected fallback, 5–7 minute connected reconciliation, only while visible/online. No persistent data cache.
- New snapshots commit only after all reads complete. Timeout cannot commit a late result. Sign-out/account switch invalidates the old queue. Refresh failure does not erase a verified snapshot; explicit access denial does. Player code untouched. Scale modal revalidates while open but not while builder edits; repertoire editor/Live session are not hot-replaced.
- SQL uses database Broadcast with empty payload; statement triggers deduplicate changes per event/affected contact. Trigger failure emits warning rather than breaking business writes. No production SQL was applied.
- Client feature flag NEXT_PUBLIC_MEMBER_REALTIME_ENABLED=1 is OFF by default. Do not enable in production until isolated tests and review. No new dependencies, no new paid branch.
- Supabase organization plan verified Pro. Current quota consumption not measured; measure Realtime messages, concurrent connections, database latency and refresh request volume during homologation.

## Order and gates
1. Local disposable Supabase: execute candidate SQL, verify realtime.messages RLS and policies, schema grants, security advisors. Check migration syntax and actual trigger execution, including multi-row insert/update/delete, cascade, reassignment and unrelated tenant. Verify rollback and re-apply.
2. Two synthetic workspaces; admin, ordinary musician, delegated manager, inactive contact, anonymous and cross-tenant account. Attempt to join wrong topics and send client broadcasts; both denied. Confirm own invite, roster update, event edit, repertoire release and bulk items update reach only intended channels. Test revoke while connected, no sensitive payload, expiry/reconnect and deleted assignments. Audit existing dashboard API/RLS independently; feature grants no additional data read access.
3. With flag enabled in isolated build, Chromium and WebKit/iPhone: keep Home/Agenda/Requests open, send invite, change scale, release repertoire, background/foreground, network disconnect/reconnect, rapid bursts, logout/other account; player must continue during refresh; editor must not lose unsaved changes. Confirm no full page reload and no stale global roster after fallback.
4. Record metrics and quota. Compare baseline, validate full npm test and build. Only then generate migration via existing Supabase migration workflow and apply with explicit rollout. Turn flag on only after database policy and trigger verification. Rollback: turn flag off, deploy last stable version if needed, then run scoped rollback SQL. Never use production writes as tests.

Candidate SQL files are intentionally under docs, not executable migrations.
