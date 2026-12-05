import {getChannel} from '@/lib/automation/get-channel';
import {validateChannelConfig} from '@/lib/whatsapp/channel-config';
import {acquireDispatchClaim,finishDispatchClaim} from '@/lib/automation/dispatch-claims';
import {safeLogDispatch} from '@/lib/automation/log-dispatch';
import {checkRecipientBeforeSend} from '@/lib/automation/recipient-guard';
import {sendWhatsAppMessage} from '@/lib/whatsapp/send-whatsapp-message';

const TYPE='live_started_client';
const must=r=>{if(r.error)throw r.error;return r.data;};
const clock=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Bahia',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const localDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit'});
const day=iso=>{const p=Object.fromEntries(localDate.formatToParts(new Date(iso)).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day;};

// Called only after the authenticated leader wins the versioned ready -> live update.
// Explicit workspace opt-in; never replay past events or send during rehearsal.
export async function notifyLiveStarted({db,event,session}){
 const workspaceId=event.workspace_id;
 const dedupeKey=TYPE+':'+event.id;
 const base={workspaceId,entityType:'event',entityId:event.id,eventId:event.id,recipientType:'client',source:TYPE,metadata:{eventType:TYPE,dedupeKey,startedAt:session.started_at,scheduledAt:session.scheduled_at}};
 let logBase=base;
 try{
  if(session.status!=='live'||!session.started_at||day(session.started_at)!==event.event_date)return 'skipped';
  const rules=must(await db.from('automation_rules').select('id,channel_id').eq('workspace_id',workspaceId).eq('event_type',TYPE).eq('recipient_type','client').eq('is_active',true).limit(2));
  if(!rules.length)return 'disabled';
  if(rules.length!==1)throw Error('Mais de uma regra de início ativa.');
  const rule=rules[0];logBase={...base,ruleId:rule.id};
  const fresh=must(await db.from('events').select('id,workspace_id,status,event_date,client_name,whatsapp_phone,client_contact_id').eq('id',event.id).eq('workspace_id',workspaceId).maybeSingle());
  if(!fresh||String(fresh.status).toLowerCase()!=='confirmado'||fresh.event_date!==event.event_date)return 'skipped';
  let phone=fresh.whatsapp_phone;
  if(!phone){
   const pre=must(await db.from('precontracts').select('client_phone').eq('event_id',event.id).eq('workspace_id',workspaceId).order('created_at',{ascending:false}).limit(1).maybeSingle());
   phone=pre?.client_phone;
  }
  if(!phone&&fresh.client_contact_id){
   const contact=must(await db.from('contacts').select('phone').eq('id',fresh.client_contact_id).eq('workspace_id',workspaceId).maybeSingle());
   phone=contact?.phone;
  }
  const guard=await checkRecipientBeforeSend({supabase:db,workspaceId,recipient:phone});
  if(!guard.ok){await safeLogDispatch({...logBase,recipient:guard.digits,status:'skipped',errorMessage:guard.message});return 'skipped';}
  const channel=await getChannel(workspaceId,rule.channel_id||null);
  if(!channel||channel.workspace_id!==workspaceId||!validateChannelConfig(channel).isValid)throw Error('Canal WhatsApp indisponível.');
  const name=String(fresh.client_name||'').trim();
  const scheduled=session.scheduled_at&&Number.isFinite(Date.parse(session.scheduled_at))?clock.format(new Date(session.scheduled_at)):null;
  const actual=clock.format(new Date(session.started_at));
  const message='🔴 *Harmonics News Live*\n\nO Harmonics Live acaba de começar! 🎶\n\n'+(name?'*Evento:* '+name+'\n':'')+(scheduled?'🗓️ *Horário previsto:* '+scheduled+'\n':'')+'🟢 *Início da apresentação musical:* '+actual+'\n\nÉ uma alegria fazer parte desse momento especial. Desejamos uma celebração inesquecível! 💜\n\nEquipe Harmonics';
  logBase={...logBase,channelId:channel.id,recipient:guard.digits,renderedMessage:message};
  const claim=await acquireDispatchClaim({supabase:db,workspaceId,dedupeKey,eventType:TYPE,ruleId:rule.id,entityType:'event',entityId:event.id});
  if(!claim.acquired||!claim.claimId)return 'skipped';
  let response;
  try{response=await sendWhatsAppMessage({to:guard.digits,message,channel,workspaceId});}
  catch(error){
   // Ambiguous provider failures must not trigger automatic duplicate sends.
   await safeLogDispatch({...logBase,status:'failed',errorMessage:String(error?.message||'Falha de envio').slice(0,500),metadata:{...base.metadata,manualReview:true}});
   return 'failed';
  }
  const log=await safeLogDispatch({...logBase,status:'sent',providerResponse:response});
  await finishDispatchClaim({supabase:db,claimId:claim.claimId,status:'sent',logId:log?.logId});
  return 'sent';
 }catch(error){
  await safeLogDispatch({...logBase,status:'failed',errorMessage:String(error?.message||'Falha no aviso de início').slice(0,500)});
  return 'failed';
 }
}
