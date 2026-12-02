const text=v=>String(v??'').trim();
const realName=v=>{const s=text(v);return s&&!/^(membro|m[uú]sico|sem nome|unknown)$/i.test(s)?s:'';};
export function activeScaleRow(r){return r?.is_active!==false&&!['removed','deleted','cancelled','canceled'].includes(text(r?.status).toLowerCase());}
export function rosterName(row){return [row?.contact?.name,row?.name,row?.full_name,row?.musician_name,row?.snapshot_name].map(realName).find(Boolean)||'';}
export function hydrateRoster(rows,contacts){
 const byId=new Map(contacts.map(c=>[String(c.id),c]));
 return rows.filter(activeScaleRow).map(r=>{
  const id=r.musician_id||r.contact_id||null;
  const c=byId.get(String(id))||null;
  const name=[c?.name,r.musician_name,r.snapshot_name].map(realName).find(Boolean)||'';
  return {id:r.id,event_id:r.event_id,musician_id:id,role:text(r.role||r.suggested_role_name||c?.tag),status:text(r.status)||'pending',notes:text(r.notes||r.message),name,musician_name:name,snapshot_name:text(r.snapshot_name),contact:c?{id:c.id,name:realName(c.name),phone:text(c.phone),email:text(c.email),tag:text(c.tag)}:null,musician_phone:text(c?.phone),musician_email:text(c?.email),contact_tag_text:text(c?.tag),confirmed_at:r.confirmed_at||null};
 });
}
export function rosterForEvent(rows,eventId){return rows.filter(r=>String(r.event_id)===String(eventId));}
export function mayReadOwnRoster(rows,invites,ids){
 const own=rows.filter(r=>ids.includes(r.musician_id));
 if(own.length)return own.some(r=>activeScaleRow(r)&&['confirmed','pending'].includes(text(r.status).toLowerCase()));
 return invites.some(r=>ids.includes(r.contact_id)&&['confirmed','pending'].includes(text(r.status).toLowerCase()));
}
