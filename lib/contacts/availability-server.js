import { UUID, exactEmailPattern, ownAvatarContact } from '@/lib/contacts/avatar-policy.mjs';
import { getUserFromCookieSession } from '@/lib/auth/cookie-access-token';
import { validDay, blockFor } from './availability-policy.mjs';

import { memberAvailabilityEnabled } from './availability-config.mjs';
export const availabilityEnabled=memberAvailabilityEnabled;

// Same verified contact-identity policy as the avatar endpoint, not a client-supplied ID.
export async function resolveOwnAvailabilityContact(db,request,{write=false}={}){
  const workspaceId=new URL(request.url).searchParams.get('workspace')||'';
  if(!UUID.test(workspaceId))return {status:403};
  const bearer=request.headers.get('authorization')||'';
  let user,error;
  if(bearer.startsWith('Bearer ')){
    const r=await db.auth.getUser(bearer.slice(7).trim());user=r.data?.user;error=r.error;
  }else if(!write){({user,error}=await getUserFromCookieSession(db,request));}
  if(error||!user?.id||!user.email||!user.email_confirmed_at)return {status:401};
  const [w,c]=await Promise.all([
    db.from('workspaces').select('id,status').eq('id',workspaceId).maybeSingle(),
    db.from('contacts').select('id,workspace_id,email,is_active,contact_type').eq('workspace_id',workspaceId).eq('is_active',true).ilike('email',exactEmailPattern(user.email)).in('contact_type',['musician','staff']).limit(2)
  ]);
  if(w.error||c.error)throw Error('Falha ao validar contato.');
  const contact=ownAvatarContact(user,w.data,c.data);
  return contact?{contact}:{status:403};
}
export async function blocksOnDate(db,{workspaceId,date,contactIds}){
  if(!validDay(date))throw Error('Data do evento inválida para verificar disponibilidade.');
  const ids=[...new Set(contactIds||[])];
  if(!ids.length)return [];
  if(ids.some(id=>!UUID.test(String(id))))throw Error('Contato inválido.');
  // Verify every target against the event workspace, even for service-role calls.
  const {data:contacts,error}=await db.from('contacts').select('id').eq('workspace_id',workspaceId).eq('is_active',true).neq('contact_type','client').in('id',ids);
  if(error)throw error;
  if((contacts||[]).length!==ids.length)throw Error('Contato não autorizado neste workspace.');
  const {data,error:blockError}=await db.from('contact_availability_blocks').select('id,contact_id,start_date,end_date').in('contact_id',ids).lte('start_date',date).gte('end_date',date).order('start_date');
  if(blockError)throw blockError;
  return data||[];
}
export async function attachAvailability(db,event,contacts){
  if(!availabilityEnabled())return contacts;
  const rows=await blocksOnDate(db,{workspaceId:event.workspace_id,date:event.event_date,contactIds:contacts.map(c=>c.id)});
  const byId=new Map();
  for(const b of rows)if(!byId.has(b.contact_id))byId.set(b.contact_id,b);
  return contacts.map(c=>({...c,availability_block:blockFor(event.event_date,[byId.get(c.id)])}));
}
export async function confirmedConflicts(db,contact,start,end){
  const {data:events,error}=await db.from('events').select('id,event_date,client_name,status').eq('workspace_id',contact.workspace_id).gte('event_date',start).lte('event_date',end);
  if(error)throw error;
  const eligible=(events||[]).filter(e=>!['cancelled','canceled','cancelado','deleted','archived','arquivado'].includes(String(e.status||'').toLowerCase()));
  if(!eligible.length)return [];
  const ids=eligible.map(e=>e.id);
  const [r,i]=await Promise.all([
    db.from('event_musicians').select('event_id,status,is_active').eq('musician_id',contact.id).in('event_id',ids),
    db.from('invites').select('event_id,status').eq('contact_id',contact.id).in('event_id',ids)
  ]);
  if(r.error||i.error)throw r.error||i.error;
  const roster=new Map((r.data||[]).map(row=>[row.event_id,row]));
  const confirmed=new Set((r.data||[]).filter(row=>row.is_active!==false&&row.status==='confirmed').map(row=>row.event_id));
  for(const row of i.data||[])if(!roster.has(row.event_id)&&row.status==='confirmed')confirmed.add(row.event_id);
  return eligible.filter(e=>confirmed.has(e.id)).map(e=>({id:e.id,date:e.event_date,name:e.client_name||'Evento'}));
}
