export const EVENT_TYPE='schedule_manager_alerts';
export const KEY_PREFIX='schedule_manager_alerts:';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function targetContact(rule){
 const id=String(rule.key||'').slice(KEY_PREFIX.length);
 return rule.event_type===EVENT_TYPE&&rule.recipient_type==='member'&&rule.is_active===true&&String(rule.key||'').startsWith(KEY_PREFIX)&&uuid.test(id)?id:null;
}
export function bahiaClock(now=new Date()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Bahia',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const value=t=>parts.find(p=>p.type===t)?.value;
 return {date:value('year')+'-'+value('month')+'-'+value('day'),time:value('hour')+':'+value('minute')};
}
export function daysUntil(date,today){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!/^\d{4}-\d{2}-\d{2}$/.test(today||''))return NaN;
 return (Date.parse(date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
}
export function isUnstaffed(musicians=[],invites=[]){
 const assigned=musicians.filter(m=>m.is_active!==false&&['pending','confirmed'].includes(String(m.status).toLowerCase()));
 if(assigned.length)return false;
 // A removed/declined scale overrides the older invite for the same musician.
 const prior=new Set(musicians.map(m=>m.musician_id));
 return !invites.some(i=>!prior.has(i.contact_id)&&['pending','confirmed'].includes(String(i.status).toLowerCase()));
}
export function selectStage({event,rule,musicians=[],invites=[],claims=[],now=new Date()}){
 const clock=bahiaClock(now),days=daysUntil(event.event_date,clock.date);
 if(String(event.status||'').toLowerCase()!=='confirmado'||event.workspace_id!==rule.workspace_id||!Number.isFinite(days)||days<0||!isUnstaffed(musicians,invites))return null;
 if(days===0&&event.event_time&&String(event.event_time).slice(0,5)<=clock.time)return null;
 const start=Date.parse(rule.created_at),created=Date.parse(event.created_at);
 const horizon=Math.max(1,Math.min(60,Number(rule.days_before)||20));
 const newClaim=claims.find(c=>c.stage==='new');
 const reminderClaim=claims.find(c=>c.stage==='reminder');
 const isNew=Number.isFinite(start)&&Number.isFinite(created)&&created>=start;
 // A new notice within the reminder window is already the reminder. Avoid two messages.
 if(isNew&&!newClaim)return {stage:'new',days,horizon};
 if(days>horizon||clock.time<(rule.send_time||'09:00')||clock.time>='18:00'||reminderClaim)return null;
 if(newClaim){
  if(newClaim.status!=='sent')return null; // ambiguous delivery: inspect logs, never duplicate automatically
  const sentDay=bahiaClock(new Date(newClaim.updated_at)).date;
  if(daysUntil(event.event_date,sentDay)<=horizon)return null;
 }
 return {stage:'reminder',days,horizon};
}
export function makeMessage(contact,event,stage){
 const first=String(contact.name||'').trim().split(/\s+/)[0]||'Olá';
 const date=String(event.event_date).split('-').reverse().join('/');
 const time=event.event_time?' às '+String(event.event_time).slice(0,5):'';
 const when=stage.days===0?'O evento é hoje.':stage.days===1?'Falta 1 dia para o evento.':'Faltam '+stage.days+' dias para o evento.';
 const heading=stage.stage==='new'?'Temos uma nova agenda confirmada, ainda sem escala montada.':'Lembrete: temos um evento próximo que ainda está sem escala montada.';
 return 'Olá, '+first+'! 🎵\n\n'+heading+'\n\n📅 '+date+time+'\nEvento: '+(event.client_name||'Evento confirmado')+(event.location_name?'\nLocal: '+event.location_name:'')+'\n\n'+when+'\nPor favor, acesse a área de escalas do Harmonics para montar a equipe:\nhttps://app.bandaharmonics.com/membro\n\nObrigado!';
}
