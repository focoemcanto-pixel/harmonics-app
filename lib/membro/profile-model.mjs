import { authorizedEvents, localDay } from './home-model.mjs';

// Personal trajectory is never the synthetic global agenda. A confirmed invitation
// for a past date indicates a scheduled participation, not proof of attendance.
export function buildMemberProfile({member,events=[],repertorios=[],scaleRows=[],now=new Date()}={}){
  const today=localDay(now);
  const ownRoster=new Map();
  // Admin profile.id is an auth ID, not a contact ID. Don't guess a contact mapping.
  if(member?.id&&!member.isAdmin)for(const r of scaleRows||[]){
    if(String(r.musician_id)===String(member.id)&&r.is_active!==false&&['confirmed','pending','declined'].includes(String(r.status).toLowerCase()))ownRoster.set(String(r.event_id),String(r.status).toLowerCase());
  }
  const personal=authorizedEvents(events).flatMap(item=>{
    const roster=ownRoster.get(String(item.eventId));
    if(roster)return [{...item,inviteStatus:roster}];
    if(!item.isGlobalAgenda||item.isPersonalInvite)return [item];
    return [];
  });
  const confirmed=personal.filter(i=>i.inviteStatus==='confirmed');
  const previous=confirmed.filter(i=>i.eventDate<today||i.isDone);
  const upcoming=confirmed.filter(i=>i.eventDate>=today&&!i.isDone);
  const ready=new Set((repertorios||[]).map(i=>String(i.eventId)));
  const year=today.slice(0,4);
  const months=Array.from({length:12},(_,i)=>previous.filter(e=>e.eventDate.startsWith(year+'-'+String(i+1).padStart(2,'0'))).length);
  return {year,months,previous:[...previous].reverse(),upcoming,yearCount:months.reduce((a,b)=>a+b,0),pending:personal.filter(i=>i.inviteStatus==='pending'&&!i.isDone&&i.eventDate>=today).length,repertoireCount:upcoming.filter(i=>ready.has(String(i.eventId))).length};
}
