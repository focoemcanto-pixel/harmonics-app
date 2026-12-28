import {NextResponse} from 'next/server';
import {createServerClient} from '@supabase/ssr';
import {getSupabaseAdmin} from '@/lib/supabase-admin';
import {requireMemberAgendaAccess} from '@/lib/api/require-schedule-manager-access';
import {getUserFromCookieSession} from '@/lib/auth/cookie-access-token';
import {hydrateMemberRoster} from '@/lib/escalas/member-roster-server';
import {mayReadOwnRoster} from '@/lib/escalas/member-roster.mjs';
import {withRosterPhotos} from '@/lib/escalas/roster-photos.mjs';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const reply=(body,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const must=r=>{if(r.error)throw r.error;return r.data;};
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
async function verifiedUser(db,request){
 const bearer=request.headers.get('authorization')||'';
 if(bearer.startsWith('Bearer ')){const r=await db.auth.getUser(bearer.slice(7));return r.error?null:r.data?.user;}
 const client=createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{cookies:{getAll:()=>request.cookies.getAll(),setAll(){}}});
 const r=await getUserFromCookieSession(client,request);return r.error?null:r.user;
}
export async function GET(request){
 try{
  const db=getSupabaseAdmin();
  const eventId=new URL(request.url).searchParams.get('eventId')||'';
  if(!uuid.test(eventId))return reply({ok:false,error:'Informe o identificador do evento.'},400);
  const auth=await requireMemberAgendaAccess({supabase:db,request,logPrefix:'[MEMBER_ROSTER]'});
  const user=auth.ok?null:await verifiedUser(db,request);
  if(!auth.ok&&!user?.id)return reply({ok:false,error:'Sessão expirada.'},401);
  const event=must(await db.from('events').select('id,workspace_id,client_name,event_date,event_time').eq('id',eventId).maybeSingle());
  if(!event)return reply({ok:false,error:'Evento indisponível.'},404);
  const agendaAllowed=auth.ok&&auth.workspaceId===event.workspace_id;
  const [rows,invites]=await Promise.all([
   db.from('event_musicians').select('id,event_id,musician_id,musician_name,snapshot_name,role,status,notes,is_active,confirmed_at').eq('event_id',eventId).order('created_at').then(must),
   db.from('invites').select('id,event_id,contact_id,suggested_role_name,status').eq('event_id',eventId).then(must)
  ]);
  if(!agendaAllowed){
   const u=user||await verifiedUser(db,request);
   if(!u?.email)return reply({ok:false,error:'Acesso não autorizado.'},403);
   const email=u.email.trim().toLowerCase().replace(/[\\%_]/g,c=>'\\'+c);
   const contacts=must(await db.from('contacts').select('id,contact_type').eq('workspace_id',event.workspace_id).eq('is_active',true).ilike('email',email));
   const ids=contacts.filter(c=>c.contact_type!=='client').map(c=>c.id);
   if(!mayReadOwnRoster(rows,invites,ids))return reply({ok:false,error:'Acesso exclusivo aos membros da escala.'},403);
  }
  // Only use invitations when no actual roster has ever been written. Removed
  // participants must not reappear because a legacy invitation is still open.
  const source=rows.length?rows:invites.filter(i=>['confirmed','pending','declined'].includes(i.status));
  const lidos=await hydrateMemberRoster(db,event.workspace_id,source);
  // ?fotos=1: a mesma autorização acima libera a foto de cada colega da escala (URL assinada curta)
  const musicians=new URL(request.url).searchParams.get('fotos')==='1'?await withRosterPhotos(db,event.workspace_id,lidos):lidos;
  return reply({ok:true,event:{id:event.id,client_name:event.client_name,event_date:event.event_date,event_time:event.event_time},musicians});
 }catch(error){console.error('[MEMBER_ROSTER]',error?.code||'error');return reply({ok:false,error:'Não foi possível carregar a escala. Tente novamente.'},500);}
}
