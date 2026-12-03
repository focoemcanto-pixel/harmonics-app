import { UUID } from './avatar-policy.mjs';
import { validDay } from './availability-policy.mjs';
import { memberAvailabilityEnabled } from './availability-config.mjs';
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

export async function workspaceBlocksOnDate(db,workspaceId,date){
  if(!validDay(date)||!UUID.test(String(workspaceId)))throw Error('Workspace ou data inválida.');
  const {data:contacts,error}=await db.from('contacts').select('id').eq('workspace_id',workspaceId).eq('is_active',true).neq('contact_type','client');
  if(error)throw error;
  const ids=(contacts||[]).map(c=>c.id);
  if(!ids.length)return [];
  const {data,error:blockError}=await db.from('contact_availability_blocks').select('id,contact_id,start_date,end_date').in('contact_id',ids).lte('start_date',date).gte('end_date',date);
  if(blockError)throw blockError;
  return data||[];
}
// Central dispatch guard. No external send on a blocked date or inconclusive read.
export async function guardDeclaredAvailability(db,inviteId,workspaceId){
  if(!memberAvailabilityEnabled())return {allow:true};
  try{
    const {data:invite,error}=await db.from('invites').select('contact_id,event:events(workspace_id,event_date)').eq('id',inviteId).maybeSingle();
    if(error||!invite?.contact_id||invite.event?.workspace_id!==workspaceId)return {allow:false,reason:'availability_unverified',message:'Não foi possível verificar a disponibilidade deste convite.'};
    const rows=await blocksOnDate(db,{workspaceId,date:invite.event.event_date,contactIds:[invite.contact_id]});
    return rows.length?{allow:false,reason:'declared_unavailable',message:'O músico declarou indisponibilidade nesta data.'}:{allow:true};
  }catch{return {allow:false,reason:'availability_unverified',message:'Não foi possível verificar a disponibilidade deste convite.'};}
}
