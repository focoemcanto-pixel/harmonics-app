import test from 'node:test';
import assert from 'node:assert/strict';
import {EVENT_TYPE,targetContact,selectStage,isUnstaffed,makeMessage,bahiaClock} from '../lib/automation/schedule-manager-policy.mjs';
const rule={workspace_id:'w',event_type:EVENT_TYPE,recipient_type:'member',is_active:true,key:'schedule_manager_alerts:11111111-1111-4111-8111-111111111111',created_at:'2026-12-01T22:00:00Z',days_before:20,send_time:'09:00'};
const now=new Date('2026-12-02T12:05:00Z');
const event={id:'e',workspace_id:'w',status:'Confirmado',created_at:'2026-12-02T00:00:00Z',event_date:'2027-01-01',event_time:'17:00',client_name:'Evento de teste'};
const stage=(e=event,extra={})=>selectStage({event:e,rule,now,...extra});
test('new confirmed event is eligible immediately, even outside the 20 day window',()=>assert.equal(stage().stage,'new'));
test('old event enters reminder window at 20 days, including catch-up if a cron was missed',()=>{
 const old={...event,created_at:'2026-11-01T00:00:00Z'};
 assert.equal(stage({...old,event_date:'2026-12-23'}),null);
 assert.equal(stage({...old,event_date:'2026-12-22'}).stage,'reminder');
 assert.equal(stage({...old,event_date:'2026-12-20'}).days,18);
});
test('no reminder after a new notice sent inside the 20-day window',()=>{
 const e={...event,event_date:'2026-12-20'};
 assert.equal(stage(e,{claims:[{stage:'new',status:'sent',updated_at:'2026-12-02T12:00:00Z'}]}),null);
});
test('new alert outside window does not suppress the later reminder',()=>{
 const e={...event,event_date:'2026-12-22'};
 assert.equal(stage(e,{claims:[{stage:'new',status:'sent',updated_at:'2026-12-01T22:00:00Z'}]}).stage,'reminder');
});
test('active musician or valid invite suppresses alerts; declined and removed do not',()=>{
 assert.equal(stage(event,{musicians:[{status:'pending',musician_id:'m',is_active:true}]}),null);
 assert.equal(stage(event,{invites:[{status:'confirmed',contact_id:'m'}]}),null);
 assert.equal(isUnstaffed([{status:'declined',musician_id:'m',is_active:true}],[{status:'pending',contact_id:'m'}]),true);
});
test('cancelled, draft, other workspace and past events are excluded',()=>{
 for(const e of [{...event,status:'Cancelado'},{...event,status:'Rascunho'},{...event,workspace_id:'other'},{...event,event_date:'2026-12-01'}])assert.equal(stage(e),null);
});
test('reminders respect local time and any existing claim prevents repeat',()=>{
 const e={...event,created_at:'2026-11-01T00:00:00Z',event_date:'2026-12-22'};
 assert.equal(stage(e,{now:new Date('2026-12-02T11:59:00Z')}),null);
 assert.equal(stage(e,{claims:[{stage:'reminder',status:'sending'}]}),null);
 assert.equal(stage(event,{claims:[{stage:'new',status:'sending'}]}),null);
 assert.equal(bahiaClock(now).time,'09:05');
});
test('recipient must be an active configured member and message includes actual date',()=>{
 assert.equal(targetContact(rule),'11111111-1111-4111-8111-111111111111');
 assert.equal(targetContact({...rule,is_active:false}),null);
 assert.match(makeMessage({name:'Músico teste'},event,stage()),/01\/01\/2027 às 17:00/);
});
