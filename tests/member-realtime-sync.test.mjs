import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRefreshQueue,createSyncScheduler,memberSyncTopic,SYNC_DEBOUNCE_MS,SYNC_MIN_INTERVAL_MS} from '../lib/membro/realtime-sync.mjs';
const w='11111111-1111-4111-8111-111111111111',c='22222222-2222-4222-8222-222222222222';
test('one scoped topic, invalid IDs rejected',()=>{assert.equal(memberSyncTopic({workspaceId:w,contactId:c,globalAgenda:false}),'harmonics:member-sync:v1:'+w+':contact:'+c);assert.equal(memberSyncTopic({workspaceId:w,globalAgenda:true}),'harmonics:member-sync:v1:'+w+':agenda');assert.equal(memberSyncTopic({workspaceId:w}),null);assert.equal(memberSyncTopic({workspaceId:'bad',contactId:c,globalAgenda:true}),null);});
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
test('refreshes serialize and coalesce while request is active',async()=>{const q=createRefreshQueue(),gate=deferred(),calls=[];const first=q.request(async valid=>{calls.push('first');await gate.promise;if(valid())calls.push('commit');});await Promise.resolve();q.request(async()=>calls.push('discarded'));const last=q.request(async()=>calls.push('last'));gate.resolve();await Promise.all([first,last]);assert.deepEqual(calls,['first','commit','last']);await q.request(async()=>calls.push('after'));assert.equal(calls.at(-1),'after');});
test('signout/account switch invalidates pending and late commits',async()=>{const q=createRefreshQueue(),gate=deferred(),calls=[];const p=q.request(async valid=>{await gate.promise;if(valid())calls.push('old');});await Promise.resolve();q.request(async()=>calls.push('queued'));q.invalidate();gate.resolve();await p;assert.deepEqual(calls,[]);await q.request(async valid=>{if(valid())calls.push('new');});assert.deepEqual(calls,['new']);});
function clock(){let t=0,seq=0,timers=new Map();return {now:()=>t,schedule:(fn,delay)=>{const id=++seq;timers.set(id,{fn,at:t+delay});return id;},cancel:id=>timers.delete(id),count:()=>timers.size,advance:async ms=>{t+=ms;for(const [id,x] of [...timers])if(x.at<=t){timers.delete(id);await x.fn();}}};}
test('burst debounce and rate cap',async()=>{const time=clock();let runs=0;const s=createSyncScheduler({...time,refresh:async()=>{runs++;}});for(let i=0;i<100;i++)s.signal();assert.equal(time.count(),1);await time.advance(SYNC_DEBOUNCE_MS-1);assert.equal(runs,0);await time.advance(1);assert.equal(runs,1);for(let i=0;i<100;i++)s.signal();await time.advance(SYNC_MIN_INTERVAL_MS-1);assert.equal(runs,1);await time.advance(1);assert.equal(runs,2);s.close();s.signal();assert.equal(time.count(),0);});
test('hidden/offline pauses work, foreground catches up',async()=>{const time=clock();let visible=false,runs=0;const s=createSyncScheduler({...time,visible:()=>visible,refresh:async()=>{runs++;}});s.signal();assert.equal(time.count(),0);visible=true;s.signal();assert.equal(time.count(),1);visible=false;s.pause();await time.advance(10000);assert.equal(runs,0);visible=true;s.signal();await time.advance(SYNC_DEBOUNCE_MS);assert.equal(runs,1);s.close();});
test('notification during request schedules follow-up, no overlap',async()=>{const time=clock(),gate=deferred();let runs=0;const s=createSyncScheduler({...time,refresh:async()=>{runs++;if(runs===1)await gate.promise;}});s.signal();const inflight=time.advance(SYNC_DEBOUNCE_MS);await Promise.resolve();s.signal();assert.equal(time.count(),0);gate.resolve();await inflight;assert.equal(time.count(),1);await time.advance(SYNC_MIN_INTERVAL_MS);assert.equal(runs,2);s.close();});
test('subscription private, authenticated, cleaned up and guarded by feature flag',()=>{const h=readFileSync(new URL('../lib/membro/use-member-realtime.js',import.meta.url),'utf8'),p=readFileSync(new URL('../app/membro/MemberDashboard.js',import.meta.url),'utf8');assert.ok(h.includes('await supabase.realtime.setAuth()'));assert.ok(h.includes('config:{private:true}'));assert.ok(h.includes("event:'invalidate'"));assert.ok(h.includes('removeChannel(channel)'));assert.ok(h.includes('visibilitychange'));assert.ok(p.includes("NEXT_PUBLIC_MEMBER_REALTIME_ENABLED === '1'"));assert.ok(p.includes('if (!active()) return;'));assert.ok(p.includes('onAccessDowngrade'));assert.ok(p.includes('if (!background) { setLoadingData(true)'));assert.ok(p.includes("import MembroPlayerModal from '../../components/membro/MembroPlayerModal'"));});
test('SQL candidate only sends empty private signals, validates namespace and has no client-send grant',()=>{const s=readFileSync(new URL('../docs/saas/realtime/member-sync-v1.candidate.sql',import.meta.url),'utf8');assert.ok(s.includes('auth.uid() is not null'));assert.ok(s.includes("w.status='active'"));assert.ok(s.includes("realtime.send('{}'::jsonb,signal_event"));assert.ok(s.includes('as restrictive for insert to authenticated,anon'));assert.ok(s.includes('for each statement'));assert.ok(!s.includes('alter publication'));assert.ok(!s.includes('using (true)'));});

test('a full invalidation subsumes repertoire changes in the same burst', async () => {
  const time = clock();
  const sections = [];
  const scheduler = createSyncScheduler({ ...time, refresh: async section => sections.push(section) });
  scheduler.signal('repertoire');
  scheduler.signal('repertoire');
  await time.advance(SYNC_DEBOUNCE_MS);
  scheduler.signal('repertoire');
  scheduler.signal();
  scheduler.signal('repertoire');
  await time.advance(SYNC_MIN_INTERVAL_MS);
  assert.deepEqual(sections, ['repertoire', 'all']);
});

test('pending full refresh takes precedence over a later partial request', async () => {
  const queue = createRefreshQueue();
  const gate = deferred();
  const calls = [];
  const running = queue.request(() => gate.promise, 'repertoire');
  await Promise.resolve();
  const full = queue.request(() => calls.push('all'));
  queue.request(() => calls.push('repertoire'), 'repertoire');
  gate.resolve();
  await Promise.all([running, full]);
  assert.deepEqual(calls, ['all']);
});
