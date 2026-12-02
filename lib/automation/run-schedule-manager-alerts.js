import {getSupabaseAdmin} from '@/lib/supabase-admin';
import {getChannel} from '@/lib/automation/get-channel';
import {acquireDispatchClaim,finishDispatchClaim} from '@/lib/automation/dispatch-claims';
import {safeLogDispatch} from '@/lib/automation/log-dispatch';
import {checkRecipientBeforeSend} from '@/lib/automation/recipient-guard';
import {sendWhatsAppMessage} from '@/lib/whatsapp/send-whatsapp-message';
import {EVENT_TYPE,targetContact,bahiaClock,selectStage,makeMessage} from './schedule-manager-policy.mjs';

function must(r){if(r.error)throw r.error;return r.data;}
const claimKey=(contactId,eventId,stage)=>'schedule-manager:'+contactId+':'+eventId+':'+stage;
const datePlus=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*86400000).toISOString().slice(0,10);
const horizonOf=r=>Math.max(1,Math.min(60,Number(r.days_before)||20));
async function all(query){
 const rows=[];
 for(let i=0;;i+=250){const chunk=must(await query().range(i,i+249));rows.push(...chunk);if(chunk.length<250)return rows;}
}
async function loadState(db,event,rule,contactId){
 const [musicians,invites,claims]=await Promise.all([
  db.from('event_musicians').select('musician_id,status,is_active').eq('event_id',event.id),
  db.from('invites').select('contact_id,status').eq('event_id',event.id),
  db.from('automation_dispatch_claims').select('dedupe_key,status,updated_at').eq('workspace_id',rule.workspace_id).in('dedupe_key',['new','reminder'].map(stage=>claimKey(contactId,event.id,stage)))
 ]);
 return {musicians:must(musicians),invites:must(invites),claims:must(claims).map(c=>({...c,stage:c.dedupe_key.split(':').pop()}))};
}
async function currentContact(db,rule,contactId){
 return must(await db.from('contacts').select('id,name,phone').eq('id',contactId).eq('workspace_id',rule.workspace_id).eq('is_active',true).eq('can_manage_schedules',true).eq('can_view_all_events',true).eq('contact_type','musician').maybeSingle());
}
export async function runScheduleManagerAlerts({now=new Date(),db=getSupabaseAdmin()}={}){
 const stats={rules:0,eligible:0,sent:0,skipped:0,failed:0};
 const rules=await all(()=>db.from('automation_rules').select('id,workspace_id,key,event_type,recipient_type,is_active,created_at,days_before,send_time,channel_id').eq('event_type',EVENT_TYPE).eq('is_active',true).order('id'));
 const today=bahiaClock(now).date;
 for(const rule of rules){
  stats.rules++;
  try{
   const contactId=targetContact(rule);
   if(!contactId){stats.skipped++;continue;}
   const contact=await currentContact(db,rule,contactId);
   if(!contact){stats.skipped++;continue;}
   const guard=await checkRecipientBeforeSend({supabase:db,workspaceId:rule.workspace_id,recipient:contact.phone,now});
   if(!guard.ok){stats.skipped++;continue;}
   const channel=await getChannel(rule.workspace_id,rule.channel_id||null);
   if(!channel||channel.workspace_id!==rule.workspace_id){stats.failed++;continue;}
   if(!Number.isFinite(Date.parse(rule.created_at)))throw Error('Data de ativação inválida.');
   const eventColumns='id,workspace_id,status,created_at,event_date,event_time,client_name,location_name';
   const events=await all(()=>db.from('events').select(eventColumns).eq('workspace_id',rule.workspace_id).ilike('status','confirmado').gte('event_date',today).or('created_at.gte.'+new Date(rule.created_at).toISOString()+',event_date.lte.'+datePlus(today,horizonOf(rule))).order('id'));
   const states=new Map();
   for(let i=0;i<events.length;i+=80){
    const ids=events.slice(i,i+80).map(e=>e.id);
    for(const id of ids)states.set(id,{musicians:[],invites:[],claims:[]});
    const [musicians,invites,claims]=await Promise.all([
     all(()=>db.from('event_musicians').select('id,event_id,musician_id,status,is_active').in('event_id',ids).order('id')),
     all(()=>db.from('invites').select('id,event_id,contact_id,status').in('event_id',ids).order('id')),
     all(()=>db.from('automation_dispatch_claims').select('id,entity_id,dedupe_key,status,updated_at').eq('workspace_id',rule.workspace_id).eq('event_type',EVENT_TYPE).in('entity_id',ids).order('id'))
    ]);
    for(const m of musicians)states.get(m.event_id)?.musicians.push(m);
    for(const inv of invites)states.get(inv.event_id)?.invites.push(inv);
    for(const claim of claims){
     const stage=claim.dedupe_key.split(':').pop();
     if(claim.dedupe_key===claimKey(contactId,claim.entity_id,stage))states.get(claim.entity_id)?.claims.push({...claim,stage});
    }
   }
   let sentThisRun=0;
   for(const event of events){
    if(sentThisRun>=10)break;
    const state=states.get(event.id);
    const stage=selectStage({event,rule,...state,now});
    if(!stage)continue;
    stats.eligible++;
    // Re-read status, permission and roster just before acquiring the send claim.
    const [fresh,liveRule,liveContact]=await Promise.all([
     db.from('events').select(eventColumns).eq('workspace_id',rule.workspace_id).eq('id',event.id).maybeSingle(),
     db.from('automation_rules').select('id,workspace_id,key,event_type,recipient_type,is_active,created_at,days_before,send_time,channel_id').eq('id',rule.id).eq('workspace_id',rule.workspace_id).maybeSingle(),
     currentContact(db,rule,contactId)
    ]);
    const e=must(fresh),r=must(liveRule);
    if(!e||!r||targetContact(r)!==contactId||!liveContact||liveContact.phone!==contact.phone||r.channel_id!==rule.channel_id){stats.skipped++;continue;}
    const latest=await loadState(db,e,r,contactId);
    const current=selectStage({event:e,rule:r,...latest,now:new Date()});
    if(!current||current.stage!==stage.stage){stats.skipped++;continue;}
    const dedupeKey=claimKey(contactId,e.id,current.stage);
    const claim=await acquireDispatchClaim({supabase:db,workspaceId:r.workspace_id,dedupeKey,eventType:EVENT_TYPE,ruleId:r.id,entityType:'event',entityId:e.id});
    // Unlike legacy callers, this workflow never sends without a durable claim.
    if(!claim.acquired||!claim.claimId){stats.skipped++;continue;}
    const message=makeMessage(liveContact,e,current);
    const logBase={workspaceId:r.workspace_id,ruleId:r.id,channelId:channel.id,entityId:e.id,entityType:'event',eventId:e.id,recipientType:'member',recipient:guard.digits,renderedMessage:message,source:EVENT_TYPE,metadata:{stage:current.stage,daysUntil:current.days,contactId,dedupeKey}};
    sentThisRun++;
    let providerResponse;
    try{
     providerResponse=await sendWhatsAppMessage({to:guard.digits,message,channel,workspaceId:r.workspace_id});
    }catch(error){
     // A network timeout can mean the provider accepted the message. Retain the
     // claim in sending, log the failure, and require manual review rather than spam.
     const reason=String(error?.message||'Falha de envio').slice(0,500);
     await safeLogDispatch({...logBase,status:'failed',errorMessage:reason,metadata:{...logBase.metadata,manualReview:true}});
     stats.failed++;continue;
    }
    const log=await safeLogDispatch({...logBase,status:'sent',providerResponse,errorMessage:null});
    await finishDispatchClaim({supabase:db,claimId:claim.claimId,status:'sent',logId:log?.logId});
    stats.sent++;
   }
  }catch(error){stats.failed++;console.error('[schedule-manager-alerts]',rule.id,error?.message||'Erro');}
 }
 return stats;
}
