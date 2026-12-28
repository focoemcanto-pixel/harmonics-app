import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { requireScheduleManagerAccess } from '@/lib/api/require-schedule-manager-access';
import { resolveUserFromRequest } from '@/lib/api/require-workspace-access';
import { buildTracks, transition, clean } from '@/lib/live/session.mjs';
import {isOpId,resolveQueued} from '@/lib/live/offline-queue.mjs';
import {notifyLiveStarted} from '@/lib/automation/notify-live-started';
import {makeMusicIndex,materialKeys,collectMaterials} from '@/lib/live/material-memory.mjs';
import { randomUUID } from 'node:crypto';
import {prepareBatch} from '@/lib/live/preparation.mjs';
import {lookupVersions} from '@/lib/live/lrclib-pilot.mjs';
import {providerConfig,sourceCandidates,fetchAuthorizedCatalog} from '@/lib/live/authorized-source.mjs';

export const dynamic='force-dynamic';
export const runtime='nodejs';
const reply=(data,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(message,status=400)=>reply({ok:false,error:message},status);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function must(r){if(r.error)throw r.error;return r.data;}
async function access(db,req,event,verifiedAuth){
  const manager=await requireScheduleManagerAccess({supabase:db,request:req,logPrefix:'[LIVE]',verifiedAuth});
  if(manager.ok&&manager.workspaceId===event.workspace_id)return {userId:manager.userId,canControl:true,role:'Líder'};
  const user=verifiedAuth.user;
  if(!user?.id||!user.email)return null;
  const email=user.email.trim().toLowerCase().replace(/[\\%_]/g,c=>'\\'+c);
  const contacts=must(await db.from('contacts').select('id,email,contact_type').eq('workspace_id',event.workspace_id).eq('is_active',true).ilike('email',email));
  const ids=contacts.filter(c=>c.contact_type!=='client').map(c=>c.id);
  if(!ids.length)return null;
  const rows=must(await db.from('event_musicians').select('musician_id,role,status,is_active').eq('event_id',event.id).in('musician_id',ids));
  const scale=rows.find(r=>r.status==='confirmed'&&r.is_active!==false);
  if(scale)return {userId:user.id,canControl:false,role:scale.role||'Músico'};
  // A declined/removed scale overrides an older invitation.
  if(rows.length)return null;
  const invite=must(await db.from('invites').select('suggested_role_name').eq('event_id',event.id).in('contact_id',ids).eq('status','confirmed').limit(1));
  return invite.length?{userId:user.id,canControl:false,role:invite[0].suggested_role_name||'Músico'}:null;
}
async function load(req,ctx){
  const {id}=await ctx.params;
  if(!uuid.test(id))return {error:fail('Evento inválido.',404)};
  const db=getSupabaseAdmin();
  const verifiedAuth=await resolveUserFromRequest({supabase:db,request:req,logPrefix:'[LIVE]'});
  if(verifiedAuth.error && (verifiedAuth.error.status===0 || verifiedAuth.error.status>=500)){
    return {error:fail('Validação de acesso temporariamente indisponível.',503)};
  }
  if(verifiedAuth.error||!verifiedAuth.user?.id)return {error:fail('Sessão expirada. Entre novamente.',401)};
  const event=must(await db.from('events').select('id,workspace_id,client_name,event_date,event_time,status').eq('id',id).maybeSingle());
  if(!event||['cancelado','cancelled','canceled','deleted','archived','arquivado'].includes(String(event.status).toLowerCase()))return {error:fail('Evento indisponível.',404)};
  const auth=await access(db,req,event,verifiedAuth);
  if(!auth)return {error:fail('Acesso exclusivo aos integrantes da escala e responsáveis.',403)};
  const session=must(await db.from('event_live_sessions').select('*').eq('event_id',id).eq('workspace_id',event.workspace_id).maybeSingle());
  return {db,event,auth,session};
}
async function snapshot(db,event){
  const rows=must(await db.from('repertoire_items').select('id,item_order,song_name,artists,who_enters,moment,label,section,musical_key,reference_video_id,reference_link,notes,suggestion_song_id').eq('event_id',event.id).eq('workspace_id',event.workspace_id).order('item_order').limit(300));
  const tracks=buildTracks(rows);
  const scheduled=event.event_date&&event.event_time?new Date(event.event_date+'T'+event.event_time+'-03:00'):null;
  return {event_id:event.id,workspace_id:event.workspace_id,status:'ready',version:0,original_tracks:tracks,tracks,current_track_id:tracks[0]?.id||null,scheduled_at:scheduled&&!isNaN(+scheduled)?scheduled.toISOString():null,started_at:null,finished_at:null,audit_log:[]};
}
const catalogCache=new Map();
const lrclibCache=new Map();
let lrclibBusy=false,lrclibNextAt=0;
async function getMusicIndex(db,workspaceId,force=false){
  const cached=catalogCache.get(workspaceId);
  if(!force&&cached&&cached.until>Date.now())return cached.index;
  async function all(table,columns,active){
    let out=[];
    for(let from=0;;from+=500){
      let q=db.from(table).select(columns).eq('workspace_id',workspaceId);
      if(active)q=q.eq('is_active',true);
      const rows=must(await q.order(active?'id':'youtube_id').range(from,from+499));
      out.push(...rows);if(rows.length<500)return out;
    }
  }
  const [entries,aliases]=await Promise.all([all('suggestion_curated_entries','id,song_id,title,artist,youtube_id',true),all('suggestion_curated_reference_aliases','song_id,youtube_id',false)]);
  const index=makeMusicIndex(entries,aliases);
  if(catalogCache.size>=32&&!catalogCache.has(workspaceId))catalogCache.delete(catalogCache.keys().next().value);
  catalogCache.set(workspaceId,{index,until:Date.now()+60000});
  return index;
}
async function readMaterials(db,event,s,index){
  const keys=[...new Set(s.tracks.flatMap(t=>materialKeys(t,index).keys))];
  const saved=[];
  for(let i=0;i<keys.length;i+=40){
    const rows=must(await db.from('live_song_materials').select('song_key,kind,body').eq('workspace_id',event.workspace_id).in('song_key',keys.slice(i,i+40)));
    saved.push(...rows);
  }
  return collectMaterials(s.tracks,index,saved);
}
async function refreshTrackMetadata(db,event,session){
  if(!session)return snapshot(db,event);
  const rows=must(await db.from('repertoire_items').select('id,notes,reference_link,reference_video_id,musical_key').eq('event_id',event.id).eq('workspace_id',event.workspace_id).limit(300));
  const metadata=new Map(rows.map(r=>[r.id,r]));
  // tom do repertório (editado no estudo ou no painel) chega ao Live já aberto, como notas e referência
  return {...session,tracks:session.tracks.map(t=>{const r=metadata.get(t.id);return r?{...t,notes:r.notes||'',reference:r.reference_link||'',videoId:r.reference_video_id||'',key:clean(r.musical_key,12)}:t;})};
}
async function view({db,event,auth,session},extra={}){
  const [s,index,config]=await Promise.all([
    refreshTrackMetadata(db,event,session),getMusicIndex(db,event.workspace_id),
    db.from('repertoire_config').select('general_notes,ante_room_notes,reception_notes,exit_notes,desired_songs').eq('event_id',event.id).maybeSingle()
  ]);
  const c=must(config)||{},tracks=s.tracks;
  const materials=await readMaterials(db,event,s,index);
  const {audit_log,original_tracks,workspace_id,...publicState}=s;
  return reply({ok:true,event:{id:event.id,title:event.client_name,date:event.event_date,time:event.event_time},session:{...publicState,tracks},instructions:c,persisted:!!session,canControl:auth.canControl,role:auth.role,materials,authorizedSourceEnabled:auth.canControl&&!!providerConfig(process.env,event.workspace_id),serverNow:new Date().toISOString(),...extra});
}
export async function GET(req,ctx){
  try {
    const x=await load(req,ctx);
    if(x.error)return x.error;
    const knownVersion=req.nextUrl.searchParams.get('knownVersion');
    if(knownVersion!==null&&String(x.session?.version??0)===knownVersion){
      return reply({ok:true,unchanged:true,canControl:x.auth.canControl,role:x.auth.role,serverNow:new Date().toISOString()});
    }
    return await view(x);
  }
  catch(e){console.error('[LIVE_GET]',e);return fail('Não foi possível carregar a performance.',500);}
}
export async function POST(req,ctx){
  try{
    const x=await load(req,ctx);if(x.error)return x.error;
    const {db,event,auth}=x;let {session}=x;
    const body=await req.json().catch(()=>({}));
    if(body.action==='lrclib_versions'){
      if(!auth.canControl)return fail('Apenas o responsável pode consultar versões.',403);
      const s=await refreshTrackMetadata(db,event,session);
      const track=s.tracks.find(t=>t.id===body.trackId);
      if(!track)return fail('Música não encontrada.',404);
      const key=JSON.stringify([track.title,track.artist,track.durationSeconds||null]);
      const cached=lrclibCache.get(key);
      if(cached&&cached.until>Date.now())return reply({ok:true,versions:cached.versions,cached:true});
      if(lrclibBusy||Date.now()<lrclibNextAt)return reply({ok:false,error:'Aguarde a pausa da consulta LRCLIB.',retryAfter:Math.max(1,Math.ceil((lrclibNextAt-Date.now())/1000))},429);
      lrclibBusy=true;
      try{
        const versions=await lookupVersions(track,fetch,process.env.LRCLIB_API_KEY||'');
        if(lrclibCache.size>=500)lrclibCache.delete(lrclibCache.keys().next().value);
        lrclibCache.set(key,{versions,until:Date.now()+3600000});
        return reply({ok:true,versions});
      }catch(e){
        if(e.retryAfter){lrclibNextAt=Date.now()+e.retryAfter*1000;return reply({ok:false,error:e.message,retryAfter:e.retryAfter},429);}
        return fail('Não foi possível consultar LRCLIB. Tente mais tarde.',502);
      }finally{lrclibBusy=false;lrclibNextAt=Math.max(lrclibNextAt,Date.now()+350);}
    }
    if(body.action==='suggest_materials'){
      if(!auth.canControl)return fail('Apenas o responsável pode consultar a fonte.',403);
      const config=providerConfig(process.env,event.workspace_id);
      if(!config)return fail('Nenhuma fonte autorizada configurada.',503);
      const s=await refreshTrackMetadata(db,event,session);
      const index=await getMusicIndex(db,event.workspace_id);
      const materials=await readMaterials(db,event,s,index);
      try{
        const catalog=await fetchAuthorizedCatalog(config);
        return reply({ok:true,candidates:sourceCandidates(catalog,s.tracks,index,materials)});
      }catch(e){console.error('[LIVE_AUTHORIZED_SOURCE]',e.message);return fail('Não foi possível consultar a fonte autorizada.',502);}
    }
    if(body.action==='material_batch'){
      if(!auth.canControl)return fail('Apenas o responsável pode aprovar o acervo.',403);
      if(body.authorized!==true)return fail('Confirme a autorização de uso do material.');
      const source=await refreshTrackMetadata(db,event,session);
      const index=await getMusicIndex(db,event.workspace_id,true);
      let batch;try{batch=prepareBatch(body.items,source.tracks,index,materialKeys);}catch(e){return fail(e.message);}
      if(batch.reduce((sum,r)=>sum+r.body.length,0)>2000000)return fail('Lote muito grande.');
      const keys=[...new Set(batch.flatMap(r=>r.keys))];
      const existing=[];
      for(let i=0;i<keys.length;i+=40){
        existing.push(...must(await db.from('live_song_materials').select('song_key,kind').eq('workspace_id',event.workspace_id).in('song_key',keys.slice(i,i+40))));
      }
      if(batch.some(r=>existing.some(e=>e.kind===r.kind&&r.keys.includes(e.song_key))))return fail('Algum material já está salvo. Atualize a preparação; edite pelo caderninho se precisar substituir.',409);
      const now=new Date().toISOString();
      const inserted=await db.from('live_song_materials').insert(batch.map(({keys,...r})=>({...r,workspace_id:event.workspace_id,updated_by:auth.userId,updated_at:now})));
      if(inserted.error?.code==='23505')return fail('Outro dispositivo salvou um material. Atualize e confira novamente.',409);
      must(inserted);
      return view(x);
    }
    if(body.action==='material'){
      const source=await refreshTrackMetadata(db,event,session);
      const track=source.tracks.find(t=>t.id===body.trackId);
      if(!track||!['lyrics','chords','notes'].includes(body.kind)||typeof body.text!=='string'||!body.text.trim()||body.text.length>30000)return fail('Material inválido.');
      if(!auth.canControl)return fail('Apenas o responsável pode editar o acervo compartilhado.',403);
      must(await db.from('live_song_materials').upsert({workspace_id:event.workspace_id,song_key:materialKeys(track,await getMusicIndex(db,event.workspace_id,true)).canonical,kind:body.kind,body:body.text,updated_by:auth.userId,updated_at:new Date().toISOString()},{onConflict:'workspace_id,song_key,kind'}));
      return view(x);
    }
    if(!auth.canControl)return fail('Apenas o responsável pode controlar a sessão.',403);
    if(body.opId!==undefined&&!isOpId(body.opId))return fail('Comando inválido.');
    const queued=body.queued===true;
    if(queued&&!body.opId)return fail('Comando inválido.');
    // O aparelho pode repetir o envio quando a resposta se perde: a mesma ação nunca vale duas vezes.
    if(body.opId&&session?.audit_log?.some(e=>e.op===body.opId))return view(x,{repeated:true});
    if(!session){
      if(!queued&&body.version!==0)return fail('Roteiro alterado. Atualize a sessão.',409);
      const seed=await snapshot(db,event);
      const inserted=await db.from('event_live_sessions').insert(seed).select('*').single();
      if(inserted.error?.code==='23505')return fail('Sessão criada em outro dispositivo. Atualize.',409);
      session=must(inserted);
    }
    if(!queued&&body.version!==session.version)return fail('Roteiro alterado em outro dispositivo. Atualize.',409);
    // Ação feita sem rede: vale o horário em que aconteceu; a que perdeu o sentido é descartada sem erro.
    const late=queued?resolveQueued(session,body,auth.userId):null;
    if(late&&!late.at)return view({...x,session},late.done?{repeated:true}:{ignored:late.ignored});
    const when=late?.at||new Date().toISOString();
    let patch;try{patch=transition(session,body,auth.userId,when,body.opId||randomUUID());if(late)patch.updated_at=new Date().toISOString();}catch(e){return fail(e.message,409);}
    const updated=must(await db.from('event_live_sessions').update(patch).eq('event_id',event.id).eq('workspace_id',event.workspace_id).eq('version',session.version).select('*').maybeSingle());
    if(!updated)return fail('Roteiro alterado em outro dispositivo. Atualize.',409);
    // "Acaba de começar" só faz sentido perto do início: um envio atrasado não avisa o cliente.
    if(body.action==='start'&&Date.now()-Date.parse(updated.started_at)<=10*60*1000) await notifyLiveStarted({db,event,session:updated});
    // Track selection does not change material or repertoire. The client already
    // has those in memory; return only authoritative state for this hot path.
    if(body.action==='select'&&body.compact===true){
      const {audit_log,original_tracks,workspace_id,...publicState}=updated;
      return reply({ok:true,compact:true,session:publicState,persisted:true,serverNow:new Date().toISOString()});
    }
    return view({...x,session:updated});
  }catch(e){console.error('[LIVE_POST]',e);return fail('Não foi possível salvar a operação.',500);}
}
