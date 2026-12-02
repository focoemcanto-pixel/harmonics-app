import {getSupabaseAdmin} from '@/lib/supabase-admin';
import {validateChannelConfig} from '@/lib/whatsapp/channel-config';
import {getChannel} from '@/lib/automation/get-channel';
import {acquireDispatchClaim,finishDispatchClaim} from '@/lib/automation/dispatch-claims';
import {safeLogDispatch} from '@/lib/automation/log-dispatch';
import {checkRecipientBeforeSend} from '@/lib/automation/recipient-guard';
import {sendWhatsAppMessage} from '@/lib/whatsapp/send-whatsapp-message';
import {renderTemplate} from '@/lib/automation/render-template';
import {bahiaClock} from './schedule-manager-policy.mjs';
import {EVENT_TYPE,RULE_KEY,FINAL_STATUSES,dedupeKey,eligible,studyContext} from './repertoire-ready-policy.mjs';

const ruleCols='id,workspace_id,key,event_type,recipient_type,is_active,created_at,template_id,channel_id';
const eventCols='id,workspace_id,status,event_date,event_time,client_name,location_name';
const scaleCols='id,event_id,musician_id,status,is_active,created_at,updated_at,confirmed_at';
const configCols='id,event_id,status,submitted_at,updated_at,repertoire_pdf_url';
const must=r=>{if(r.error)throw r.error;return r.data;};
async function all(make){const rows=[];for(let i=0;;i+=250){const part=must(await make().range(i,i+249));rows.push(...part);if(part.length<250)return rows;}}
const validRule=r=>r?.key===RULE_KEY&&r.event_type===EVENT_TYPE&&r.is_active===true&&r.recipient_type==='member'&&!!r.template_id;
const hasMusic=r=>!!(String(r.song_name||'').trim()||String(r.reference_link||'').trim()||String(r.reference_video_id||'').trim());
async function templateFor(db,rule){
 return must(await db.from('message_templates').select('id,body,channel,recipient_type,is_active').eq('workspace_id',rule.workspace_id).eq('id',rule.template_id).eq('is_active',true).eq('channel','whatsapp').eq('recipient_type','member').maybeSingle());
}
async function freshState(db,rule,eventId,contactId){
 const [ev,conf,roster,invites,member,items,claim]=await Promise.all([
  db.from('events').select(eventCols).eq('workspace_id',rule.workspace_id).eq('id',eventId).maybeSingle(),
  db.from('repertoire_config').select(configCols).eq('event_id',eventId).maybeSingle(),
  db.from('event_musicians').select(scaleCols).eq('event_id',eventId).eq('musician_id',contactId),
  db.from('invites').select('contact_id,status').eq('event_id',eventId).eq('contact_id',contactId),
  db.from('contacts').select('id,name,phone').eq('workspace_id',rule.workspace_id).eq('id',contactId).eq('is_active',true).eq('contact_type','musician').maybeSingle(),
  all(()=>db.from('repertoire_items').select('id,song_name,reference_link,reference_video_id').eq('event_id',eventId).eq('workspace_id',rule.workspace_id).order('id')),
  db.from('automation_dispatch_claims').select('id').eq('workspace_id',rule.workspace_id).eq('dedupe_key',dedupeKey(eventId,contactId)).maybeSingle()
 ]);
 const config=must(conf);
 return {event:must(ev),config,roster:must(roster),invites:must(invites),member:must(member),hasContent:items.some(hasMusic)||!!String(config?.repertoire_pdf_url||'').trim(),claimed:!!must(claim)};
}
export async function runRepertoireReadyAlerts({db=getSupabaseAdmin(),now=new Date()}={}){
 const stats={rules:0,eligible:0,sent:0,skipped:0,failed:0};
 const clock=bahiaClock(now);
 const rules=await all(()=>db.from('automation_rules').select(ruleCols).eq('key',RULE_KEY).eq('event_type',EVENT_TYPE).eq('is_active',true).order('id'));
 let attempts=0;
 for(const rule of rules){
  if(attempts>=5)break;
  stats.rules++;
  try{
   if(!validRule(rule))continue;
   const template=await templateFor(db,rule);
   const channel=await getChannel(rule.workspace_id,rule.channel_id||null);
   if(!template||!channel||channel.workspace_id!==rule.workspace_id||!validateChannelConfig(channel).isValid){stats.failed++;continue;}
   const events=await all(()=>db.from('events').select(eventCols).eq('workspace_id',rule.workspace_id).ilike('status','confirmado').gte('event_date',clock.date).order('event_date').order('id'));
   for(let i=0;i<events.length&&attempts<5;i+=60){
    const batch=events.slice(i,i+60),ids=batch.map(e=>e.id);
    const configs=await all(()=>db.from('repertoire_config').select(configCols).in('event_id',ids).in('status',FINAL_STATUSES).order('id'));
    const byEvent=new Map(configs.map(c=>[c.event_id,c]));
    const readyIds=[...byEvent.keys()];if(!readyIds.length)continue;
    const [scales,invites,claims,items]=await Promise.all([
     all(()=>db.from('event_musicians').select(scaleCols).in('event_id',readyIds).in('status',['confirmed','pending']).order('id')),
     all(()=>db.from('invites').select('id,event_id,contact_id,status').in('event_id',readyIds).in('status',['confirmed','pending']).order('id')),
     all(()=>db.from('automation_dispatch_claims').select('id,dedupe_key').eq('workspace_id',rule.workspace_id).eq('event_type',EVENT_TYPE).in('entity_id',readyIds).order('id')),
     all(()=>db.from('repertoire_items').select('id,event_id,song_name,reference_link,reference_video_id').eq('workspace_id',rule.workspace_id).in('event_id',readyIds).order('id'))
    ]);
    const claimed=new Set(claims.map(c=>c.dedupe_key));
    const contentIds=new Set(items.filter(hasMusic).map(x=>x.event_id));
    for(const e of batch){
     if(attempts>=5)break;
     const config=byEvent.get(e.id);if(!config)continue;
     for(const scale of scales.filter(s=>s.event_id===e.id)){
      if(attempts>=5)break;
      const key=dedupeKey(e.id,scale.musician_id);
      if(!eligible({event:e,config,scale,invites:invites.filter(v=>v.event_id===e.id),rule,today:clock.date,time:clock.time,hasContent:contentIds.has(e.id)||!!String(config.repertoire_pdf_url||'').trim(),claimed:claimed.has(key)}))continue;
      stats.eligible++;
      try{
       const liveRule=must(await db.from('automation_rules').select(ruleCols).eq('id',rule.id).eq('workspace_id',rule.workspace_id).maybeSingle());
       if(!validRule(liveRule)||liveRule.template_id!==rule.template_id||liveRule.channel_id!==rule.channel_id){stats.skipped++;continue;}
       const fresh=await freshState(db,liveRule,e.id,scale.musician_id),current=bahiaClock(new Date());
       if(!fresh.member||!fresh.roster.some(s=>eligible({...fresh,scale:s,rule:liveRule,today:current.date,time:current.time}))){stats.skipped++;continue;}
       const guard=await checkRecipientBeforeSend({supabase:db,workspaceId:rule.workspace_id,recipient:fresh.member.phone});
       if(!guard.ok){stats.skipped++;continue;}
       const latestTemplate=await templateFor(db,liveRule);if(!latestTemplate){stats.skipped++;continue;}
       const context=studyContext(fresh.event,fresh.member),message=renderTemplate(latestTemplate.body,context);
       if(!message.trim()||!message.includes(context.link_painel_membro)||/\{\{?\w+\}?\}/.test(message)){stats.failed++;continue;}
       const claim=await acquireDispatchClaim({supabase:db,workspaceId:rule.workspace_id,dedupeKey:key,eventType:EVENT_TYPE,ruleId:rule.id,entityType:'event',entityId:e.id});
       if(!claim.acquired||!claim.claimId){stats.skipped++;continue;}
       claimed.add(key);attempts++;
       const logBase={workspaceId:rule.workspace_id,ruleId:rule.id,templateId:latestTemplate.id,channelId:channel.id,entityId:e.id,entityType:'event',eventId:e.id,recipientType:'member',recipient:guard.digits,renderedMessage:message,source:EVENT_TYPE,metadata:{eventType:EVENT_TYPE,contactId:fresh.member.id,dedupeKey:key}};
       let response;
       try{response=await sendWhatsAppMessage({to:guard.digits,message,channel,workspaceId:rule.workspace_id});}
       catch(error){
        // A timeout is ambiguous; keep reservation, surface failure, no automatic replay.
        await safeLogDispatch({...logBase,status:'failed',errorMessage:String(error?.message||'Falha no envio').slice(0,500),metadata:{...logBase.metadata,manualReview:true}});
        stats.failed++;continue;
       }
       const log=await safeLogDispatch({...logBase,status:'sent',providerResponse:response,errorMessage:null});
       await finishDispatchClaim({supabase:db,claimId:claim.claimId,status:'sent',logId:log?.logId});
       stats.sent++;
      }catch(error){stats.failed++;console.error('[repertoire-ready-member]',error?.code||'failed');}
     }
    }
   }
  }catch(error){stats.failed++;console.error('[repertoire-ready-member]',error?.code||'failed');}
 }
 return stats;
}
