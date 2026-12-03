// All-day dates in the event's calendar, not UTC instants.
export function validDay(day){
  if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
  const t=Date.parse(day+'T00:00:00Z');
  return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===day;
}
export function validateBlock(start,end,today){
  if(!validDay(start)||!validDay(end)||!validDay(today)||start<today||end<start)return false;
  return (Date.parse(end+'T00:00:00Z')-Date.parse(start+'T00:00:00Z'))/86400000<=365;
}
export function dateInBlock(day,block){
  return validDay(day)&&validDay(block?.start_date)&&validDay(block?.end_date)&&block.start_date<=day&&day<=block.end_date;
}
export function blockFor(day,blocks=[]){
  return (blocks||[]).find(b=>dateInBlock(day,b))||null;
}
const active=r=>r?.is_active!==false&&['pending','confirmed','backup'].includes(String(r?.status||'pending').toLowerCase());
export function newlyAssigned(current=[],next=[]){
  const existing=new Set(current.filter(active).map(r=>String(r.musician_id)));
  return [...new Set(next.filter(active).map(r=>String(r.musician_id)))].filter(id=>!existing.has(id));
}
export function availabilityText(block){
  if(!block)return 'Sem bloqueio declarado';
  const format=d=>d.split('-').reverse().join('/');
  return 'Indisponível · '+format(block.start_date)+(block.start_date===block.end_date?'':' a '+format(block.end_date));
}
