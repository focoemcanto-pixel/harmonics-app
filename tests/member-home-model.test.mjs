import test from 'node:test';
import assert from 'node:assert/strict';
import {buildHome,greeting,searchEvents,localDay} from '../lib/membro/home-model.mjs';
import {clearHomeSnapshot,isHomeSnapshotAuthorized,makeHomeSnapshot,readHomeSnapshot,writeHomeSnapshot} from '../lib/membro/home-snapshot.mjs';
const now=new Date('2026-12-03T01:00:00Z');
const e=(eventId,eventDate,extra={})=>({eventId,eventDate,eventTime:'16:00',clientName:'Casamento '+eventId,locationName:'Salão da Bahia',...extra});
const past=e('past','2026-04-05'),future=e('Ana','2026-12-05'),later=e('João','2026-12-12'),same=e('Maria','2026-12-12'),done=e('done','2026-12-04',{isDone:true}),cancel=e('cancel','2026-12-03',{eventStatus:'Cancelado'}),earlier=e('today','2026-12-02');
const agendaItems=[later,past,future,same,done,cancel,earlier,{...future,id:'duplicate'}];
test('Bahia date and personal greeting',()=>{assert.equal(localDay(now),'2026-12-02');assert.equal(greeting('Heber Santos',now),'Boa noite, Heber!');assert.equal(greeting('Ana',new Date('2026-12-02T12:00:00Z')),'Bom dia, Ana!');assert.equal(greeting('Ana',new Date('2026-12-02T18:00:00Z')),'Boa tarde, Ana!');assert.equal(greeting('',now),'Boa noite!');});
test('next future, distinct events, completed and canceled excluded from upcoming',()=>{const m=buildHome({agendaItems,now});assert.equal(m.next.eventId,'Ana');assert.equal(m.events.length,6);assert.equal(m.upcoming.length,3);assert.equal(m.monthCount,5);assert.equal(m.week[0].date,'2026-11-30');assert.equal(m.week[5].events[0].eventId,'Ana');});
test('search past date, Brazilian dates, ISO, accent-insensitive names, location and multiple same day',()=>{const m=buildHome({agendaItems,now});assert.equal(searchEvents(m.events,'05/04')[0].eventId,'past');assert.equal(searchEvents(m.events,'5/12/26')[0].eventId,'Ana');assert.equal(searchEvents(m.events,'2026-12-12').length,2);assert.equal(searchEvents(m.events,'12/12').length,2);assert.equal(searchEvents(m.events,'joao')[0].eventId,'João');assert.equal(searchEvents(m.events,'salao').length,6);assert.equal(searchEvents(m.events,'cancel').length,0);});
test('study only for authorized future events in existing repertoire list',()=>{const m=buildHome({agendaItems,repertorios:[past,future,e('unauthorized','2026-12-05')],now});assert.deepEqual(m.study.map(i=>i.eventId),['Ana']);});
test('operational metrics only authorized profiles and global rows',()=>{const global={...future,isGlobalAgenda:true,formation:'Trio',instruments:'Voz, piano e violino'};const admin=buildHome({agendaItems:[global,later],member:{isAdmin:true},now});assert.deepEqual(admin.attention.empty.map(i=>i.eventId),['Ana']);assert.equal(admin.attention.pending.length,1);assert.equal(buildHome({agendaItems:[global],member:{id:'ordinary',canManageSchedules:true},now}).attention,null);assert.equal(buildHome({agendaItems:[future],member:{isAdmin:true},now}).attention,null);});
test('review separate from pending and ready, no double-counting',()=>{const global={...future,isGlobalAgenda:true,repertoireConfig:{status:'REVISAO_SOLICITADA'}};const ready={...later,isGlobalAgenda:true,repertoireConfig:{status:'FINALIZADO'}};const m=buildHome({agendaItems:[global,ready],member:{isAdmin:true},now});assert.equal(m.attention.review.length,1);assert.equal(m.attention.pending.length,0);});
test('empty and invalid date safe',()=>{assert.equal(buildHome({agendaItems:[e('bad','2026-02-30')],now}).next,null);assert.deepEqual(searchEvents([],'12/12'),[]);});

test('today includes each authorized event in chronological order, including one that already started', () => {
  const now = new Date('2032-06-17T18:30:00Z');
  const early = e('early', '2032-06-17', {eventTime:'13:00',isDone:true});
  const late = e('late', '2032-06-17', {eventTime:'19:30'});
  const cancelled = e('cancelled', '2032-06-17', {eventStatus:'cancelled'});
  const tomorrow = e('tomorrow', '2032-06-18');
  const model = buildHome({ agendaItems:[late,tomorrow,early,cancelled,late], now });
  assert.deepEqual(model.todayEvents.map(item => item.eventId), ['early','late']);
  assert.equal(model.next.eventId, 'late');
  assert.equal(buildHome({agendaItems:[tomorrow],now}).next.eventId, 'tomorrow');
});

test('local Home retains display fields but omits contracts, raw scales, and private repertoire contents', () => {
  const event = e('local', '2032-06-17', {isGlobalAgenda:true,
    contractInfo:{publicToken:'example-secret-token'}, bandNotes:'example-private-notes',
    repertoireConfig:{status:'FINALIZADO', repertoire_pdf_url:'example-private-url'},
  });
  const home = makeHomeSnapshot({ agendaItems:[event], repertorios:[event], scaleRows:[],
    member:{isAdmin:true}, resumo:{pendentes:0,confirmados:1,repertorios:1} });
  assert.equal(home.agendaItems[0].eventId, 'local');
  assert.equal(home.agendaItems[0].homeCoverage.state, 'empty');
  assert.deepEqual(home.repertorios, [{eventId:'local'}]);
  assert.doesNotMatch(JSON.stringify(home), /example-secret-token|example-private/);
});

test('local Home rejects a different account, workspace, contact, or permission and expires after five minutes', () => {
  const map = new Map();
  const storage = {getItem:key=>map.get(key),setItem:(key,value)=>map.set(key,value),removeItem:key=>map.delete(key)};
  const scope = {userId:'account-a',memberId:'contact-a',globalAgenda:true};
  const entry = {...scope,workspaceId:'workspace-a',home:{agendaItems:[],repertorios:[],resumo:{pendentes:0}}};
  writeHomeSnapshot(storage, entry, 100);
  assert.equal(readHomeSnapshot(storage, scope, 101).workspaceId, 'workspace-a');
  for (const mismatch of [{userId:'account-b'},{memberId:'contact-b'},{workspaceId:'workspace-b'},{globalAgenda:false}]) {
    writeHomeSnapshot(storage, entry, 100);
    assert.equal(readHomeSnapshot(storage, {...scope,...mismatch}, 101), null);
    assert.equal(map.size, 0);
  }
  writeHomeSnapshot(storage, entry, 100);
  assert.equal(readHomeSnapshot(storage, scope, 45 * 60_000 + 100).workspaceId, 'workspace-a'); // retomada em 45 min
  writeHomeSnapshot(storage, entry, 100);
  assert.equal(readHomeSnapshot(storage, scope, 60 * 60_000 + 101), null);
  writeHomeSnapshot(storage, entry, 100);
  clearHomeSnapshot(storage);
  assert.equal(readHomeSnapshot(storage, scope, 101), null);
});

test('the cached Home cannot restore a revoked event', () => {
  const entry = { home: { agendaItems: [{eventId: 'event-a'}, {eventId: 'event-b'}] } };
  assert.equal(isHomeSnapshotAuthorized(entry, ['event-b', 'event-a']), true);
  assert.equal(isHomeSnapshotAuthorized(entry, ['event-b']), false);
  assert.equal(isHomeSnapshotAuthorized(entry, undefined), false);
});
