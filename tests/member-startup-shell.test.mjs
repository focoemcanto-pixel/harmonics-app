import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shouldShowMemberStartup} from '../lib/membro/startup-performance.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const page=read('app/membro/MemberDashboard.js'),layout=read('app/membro/layout.js'),shell=read('components/membro/MemberStartupShell.js'),api=read('app/api/membro/global-dashboard/route.js');
test('same neutral shell during hydration and pre-auth, no unverified identity',()=>{assert.ok(layout.includes('fallback={<MemberStartupShell />}'));assert.ok(page.includes('if (!sessionChecked) {\n    return <MemberStartupShell />;'));assert.ok(shell.includes('return <MemberAnimatedStartup memberName={memberName}/>;'));const abertura=readFileSync(new URL('../components/membro/cortejo/CortejoAbertura.js',import.meta.url),'utf8');const css=readFileSync(new URL('../components/membro/cortejo/cortejo.css',import.meta.url),'utf8');assert.ok(shell.includes('<CortejoAbertura'));assert.ok(abertura.includes('aria-busy={!error}'));assert.ok(css.includes('@media (prefers-reduced-motion:reduce){:where(.am-root,.am-ab) .am-ab-cena,:where(.am-root,.am-ab) .am-ab-c,:where(.am-root,.am-ab) .am-ab-fio i{animation:none}}'));assert.ok(!abertura.includes('supabase')&&!abertura.includes('memberName'));assert.ok(shell.includes('aria-busy="true"'));assert.ok(!shell.includes('supabase'));});
test('authenticated Home remains accessible after a failed full request',()=>{assert.ok(page.includes('shouldShowMemberStartup({loadingData,bootError,homeSnapshot,syncError,isDemo:isMemberPanelDemoGuide})'));assert.ok(page.includes('setLoadingData(Boolean(restoredHome))'));assert.ok(page.includes('Esta seção ainda não está disponível.'));assert.ok(page.includes("loadingData && (activeTab !== 'home' || !homeSnapshot)"));assert.ok(page.includes("(!loadingData || homeSnapshot) && visitedTabs.has('home')"));assert.ok(page.includes('homeSnapshot?.home.agendaItems ?? agendaItems'));assert.ok(page.includes("memberPerfMark('shell')"));assert.ok(page.includes("memberPerfMark('ready')"));});
test('heavy modal components defer loading; player kept eager and original demo condition retained',()=>{assert.ok(page.includes("dynamic(() => import('../../components/membro/MembroEscalaModal')"));assert.ok(page.includes("dynamic(() => import('../../components/membro/MembroRepertorioResumoModal')"));assert.ok(page.includes('(scaleModalOpen || scaleModalMounted) &&'));assert.ok(page.includes('(repertorioResumoOpen || repertoireModalMounted) &&'));assert.ok(page.includes("import MembroPlayerModal from '../../components/membro/MembroPlayerModal'"));assert.ok(page.includes('isMemberPanelDemoGuide && !loadingData'));});
test('identity reads overlap without changing admin precedence',()=>{assert.ok(page.indexOf('const contactPromise = Promise.resolve')<page.indexOf(".from('profiles')"));assert.ok(page.indexOf("profile?.role === 'admin'")<page.indexOf('await contactPromise'));assert.ok(page.includes('/api/membro/global-dashboard?accessOnly=1'));assert.ok(page.includes('await resolveMemberFromSession(session)'));});
test('API retains authorization and uses canonical event instead of redundant nested query',()=>{assert.ok(api.indexOf('if (!auth.ok)')<api.indexOf('let eventsQuery'));assert.ok(api.includes('scales: await hydrateMemberRoster'));assert.ok(api.includes('const scales = scalesResult.scales;'));assert.ok(!api.includes('events (*)'));assert.ok(api.includes('...effectiveInvite,\n          events: event,'));});

test('startup gate waits only for a cold full load, releases verified cached Home after failure',()=>{
 const base={loadingData:true,bootError:'',homeSnapshot:null,syncError:''};
 assert.equal(shouldShowMemberStartup(base),true);
 assert.equal(shouldShowMemberStartup({...base,homeSnapshot:{},syncError:''}),true);
 assert.equal(shouldShowMemberStartup({...base,homeSnapshot:{},syncError:'timeout'}),false);
 assert.equal(shouldShowMemberStartup({...base,syncError:'timeout'}),true);
 assert.equal(shouldShowMemberStartup({...base,bootError:'access denied'}),false);
 assert.equal(shouldShowMemberStartup({...base,loadingData:false}),false);
 assert.equal(shouldShowMemberStartup({...base,homeSnapshot:{},syncError:'timeout',isDemo:true}),true);
});
