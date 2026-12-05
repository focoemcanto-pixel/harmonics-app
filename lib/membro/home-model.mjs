import { canSeeScaleCoverage, scaleCoverage } from '../escalas/coverage-policy.mjs';
import { isReady } from '../automation/repertoire-ready-policy.mjs';

const TZ='America/Bahia';
const normalize=value=>String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const validDate=value=>/^\d{4}-\d{2}-\d{2}$/.test(String(value||''))&&!Number.isNaN(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
function localParts(now){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
  const get=type=>parts.find(p=>p.type===type)?.value;
  return {day:[get('year'),get('month'),get('day')].join('-'),time:get('hour')+':'+get('minute'),hour:Number(get('hour'))};
}
export const localDay=(now=new Date())=>localParts(now).day;
export function greeting(name,now=new Date()){
  const {hour}=localParts(now);
  const first=String(name||'').trim().split(/\s+/)[0];
  return (hour<12?'Bom dia':hour<18?'Boa tarde':'Boa noite')+(first?', '+first:'')+'!';
}
export function dayOffset(day,offset){
  const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);
}
const key=item=>String(item?.eventId||'');
const cancelled=item=>['cancelled','canceled','cancelado','deleted','arquivado','archived'].includes(normalize(item?.eventStatus));
const time=item=>/^\d{2}:\d{2}/.test(item.eventTime||'')?item.eventTime.slice(0,5):'23:59';
export function homeScaleCoverage(item,scaleRows,member){
  if(!canSeeScaleCoverage(member))return null;
  return item.homeCoverage===undefined?scaleCoverage(item,scaleRows,member):item.homeCoverage;
}
export function authorizedEvents(items=[]){
  const map=new Map();
  for(const item of Array.isArray(items)?items:[]){
    if(!key(item)||!validDate(item.eventDate)||cancelled(item))continue;
    if(!map.has(key(item))||item.isPersonalInvite===true)map.set(key(item),item);
  }
  return [...map.values()].sort((a,b)=>(a.eventDate+'T'+time(a)).localeCompare(b.eventDate+'T'+time(b)));
}
export function searchEvents(items,query){
  const q=normalize(query);
  if(!q)return [];
  const dateMatch=q.match(/^(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2}|\d{4}))?$/);
  const iso=/^\d{4}-\d{2}-\d{2}$/.test(q);
  return items.filter(item=>{
    const [y,m,d]=item.eventDate.split('-');
    if(iso)return item.eventDate===q;
    if(dateMatch)return +d===+dateMatch[1]&&+m===+dateMatch[2]&&(!dateMatch[3]||y.endsWith(dateMatch[3]));
    return [item.clientName,item.locationName,item.eventDate,d+'/'+m+'/'+y].some(value=>normalize(value).includes(q));
  });
}
export function buildHome({agendaItems=[],repertorios=[],scaleRows=[],member,now=new Date()}={}){
  const {day:today,time:currentTime}=localParts(now),events=authorizedEvents(agendaItems);
  const todayEvents=events.filter(item=>item.eventDate===today);
  const upcoming=events.filter(item=>!item.isDone&&(item.eventDate>today||(item.eventDate===today&&time(item)>=currentTime)));
  const repertoireIds=new Set((Array.isArray(repertorios)?repertorios:[]).map(key));
  const study=upcoming.filter(item=>repertoireIds.has(key(item)));
  const monday=dayOffset(today,-((new Date(today+'T12:00:00Z').getUTCDay()+6)%7));
  const week=Array.from({length:7},(_,i)=>{const date=dayOffset(monday,i);return {date,events:events.filter(item=>item.eventDate===date)};});
  const attention=canSeeScaleCoverage(member)&&events.some(i=>i.isGlobalAgenda)?{empty:[],partial:[],pending:[],review:[]}:null;
  if(attention)for(const item of upcoming){
    if(!item.isGlobalAgenda)continue;
    const coverage=homeScaleCoverage(item,scaleRows,member);
    if(coverage?.state==='empty'||coverage?.state==='partial')attention[coverage.state].push(item);
    const status=String(item.repertoireConfig?.status||'').trim().toUpperCase();
    if(['AGUARDANDO_REVISAO','REVISAO_SOLICITADA','REVIEW_REQUESTED'].includes(status))attention.review.push(item);
    else if(!isReady(item.repertoireConfig)&&!repertoireIds.has(key(item))&&!(item.repertoireConfig?.is_locked&&item.repertoireConfig?.submitted_at))attention.pending.push(item);
  }
  return {today,todayEvents,events,upcoming,next:upcoming[0]||null,study,week,attention,monthCount:events.filter(item=>item.eventDate.slice(0,7)===today.slice(0,7)).length};
}
