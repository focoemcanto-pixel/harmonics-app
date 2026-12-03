import {NextResponse} from 'next/server';
import {getSupabaseAdmin} from '@/lib/supabase-admin';
import {localDay} from '@/lib/membro/home-model.mjs';
import {UUID} from '@/lib/contacts/avatar-policy.mjs';
import {validateBlock} from '@/lib/contacts/availability-policy.mjs';
import {availabilityEnabled,resolveOwnAvailabilityContact,confirmedConflicts} from '@/lib/contacts/availability-server';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const reply=(body,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(error,status)=>reply({ok:false,error},status);
async function withContact(request,write,fn){
  if(!availabilityEnabled())return fail('Disponibilidade ainda não habilitada.',404);
  try{
    const db=getSupabaseAdmin(),auth=await resolveOwnAvailabilityContact(db,request,{write});
    if(!auth.contact)return fail('Acesso exclusivo ao titular do contato ativo.',auth.status||403);
    return await fn(db,auth.contact);
  }catch(error){console.warn('[MEMBER_AVAILABILITY]',error?.code||'operation_failed');return fail('Não foi possível atualizar a disponibilidade. Tente novamente.',503);}
}
export async function GET(request){
  return withContact(request,false,async(db,contact)=>{
    const {data,error}=await db.from('contact_availability_blocks').select('id,start_date,end_date').eq('contact_id',contact.id).gte('end_date',localDay()).order('start_date');
    if(error)throw error;
    return reply({ok:true,blocks:data||[]});
  });
}
export async function POST(request){
  return withContact(request,true,async(db,contact)=>{
    const body=await request.json().catch(()=>null),start=body?.start_date,end=body?.end_date;
    if(!validateBlock(start,end,localDay()))return fail('Informe um dia ou período futuro válido de até 366 dias.',400);
    const conflicts=await confirmedConflicts(db,contact,start,end);
    if(conflicts.length&&body?.acknowledgeExisting!==true)return reply({ok:false,code:'EXISTING_COMMITMENTS',error:'Há eventos confirmados neste período. Eles não serão cancelados.',conflicts},409);
    const {data,error}=await db.from('contact_availability_blocks').upsert({contact_id:contact.id,start_date:start,end_date:end},{onConflict:'contact_id,start_date,end_date'}).select('id,start_date,end_date').single();
    if(error)throw error;
    return reply({ok:true,block:data,conflicts});
  });
}
export async function DELETE(request){
  return withContact(request,true,async(db,contact)=>{
    const id=new URL(request.url).searchParams.get('id')||'';
    if(!UUID.test(id))return fail('Bloqueio inválido.',400);
    const {error}=await db.from('contact_availability_blocks').delete().eq('contact_id',contact.id).eq('id',id);
    if(error)throw error;
    return reply({ok:true});
  });
}
