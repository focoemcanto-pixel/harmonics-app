export const EVENT_TYPE='repertoire_ready_member';
export const RULE_KEY='repertoire_ready_member_auto';
export const TEMPLATE_KEY='repertoire_ready_member_whatsapp';
export const FINAL_STATUSES=['FINALIZADO','ENVIADO','CONCLUIDO','ENVIADO_TRANCADO'];
const state=v=>String(v||'').trim().toLowerCase();
export const dedupeKey=(eventId,contactId)=>'repertoire-ready:'+eventId+':'+contactId;
export function isReady(config){return FINAL_STATUSES.includes(String(config?.status||'').toUpperCase());}
export function eventAvailable(event,today,time){
 return state(event?.status)==='confirmado'&&event?.event_date>=today&&!(event.event_date===today&&event.event_time&&String(event.event_time).slice(0,5)<=time);
}
export function eligible({event,config,scale,invites,rule,today,time,hasContent,claimed=false}){
 if(!rule?.is_active||rule.event_type!==EVENT_TYPE||rule.recipient_type!=='member'||event?.workspace_id!==rule.workspace_id||!eventAvailable(event,today,time)||!isReady(config)||!hasContent||claimed)return false;
 if(!scale?.musician_id||scale.is_active===false||!['confirmed','pending'].includes(state(scale.status)))return false;
 // The member dashboard is invite-backed. Wait for the scale save to finish syncing.
 if(!invites.some(i=>i.contact_id===scale.musician_id&&['confirmed','pending'].includes(state(i.status))))return false;
 const start=Date.parse(rule.created_at);
 if(!Number.isFinite(start))return false;
 return [config.submitted_at||config.updated_at,scale.created_at,scale.confirmed_at,scale.updated_at].some(x=>Number.isFinite(Date.parse(x))&&Date.parse(x)>=start);
}
export function studyContext(event,contact){
 const url='https://app.bandaharmonics.com/membro?repertoireEventId='+encodeURIComponent(event.id);
 return {nome_membro:String(contact.name||'').trim().split(/\s+/)[0]||'Músico',evento_nome:event.client_name||'Evento',evento_data:String(event.event_date||'').split('-').reverse().join('/'),evento_horario:String(event.event_time||'').slice(0,5),evento_local:event.location_name||'',link_painel_membro:url};
}
