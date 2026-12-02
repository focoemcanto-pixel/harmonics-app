import {hydrateRoster} from './member-roster.mjs';
export async function hydrateMemberRoster(db,workspaceId,rows){
 const ids=[...new Set(rows.map(r=>r.musician_id||r.contact_id).filter(Boolean))];
 const contacts=[];
 for(let i=0;i<ids.length;i+=100){
  const {data,error}=await db.from('contacts').select('id,name,email,phone,tag').eq('workspace_id',workspaceId).in('id',ids.slice(i,i+100));
  if(error)throw error;
  contacts.push(...(data||[]));
 }
 return hydrateRoster(rows,contacts);
}
