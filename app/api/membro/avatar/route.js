import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { getUserFromCookieSession } from '@/lib/auth/cookie-access-token';
import { AVATAR_MAX_BYTES, AVATAR_MIME, UUID, exactEmailPattern, ownAvatarContact, normalizeAvatarJpeg } from '@/lib/contacts/avatar-policy.mjs';
import { contactAvatarStorage } from '@/lib/contacts/avatar-storage.mjs';

export const dynamic='force-dynamic';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const reply=(body,status=200)=>NextResponse.json(body,{status,headers});
const fail=(message,status)=>reply({ok:false,error:message},status);
async function authorize(request,write=false){
  const db=getSupabaseAdmin();
  const workspaceId=new URL(request.url).searchParams.get('workspace')||'';
  if(!UUID.test(workspaceId))return {response:fail('Workspace indisponível.',403)};
  const bearer=request.headers.get('authorization')||'';
  let user,error;
  if(bearer.startsWith('Bearer ')){
    const result=await db.auth.getUser(bearer.slice(7).trim());
    user=result.data?.user;error=result.error;
  }else if(!write){
    ({user,error}=await getUserFromCookieSession(db,request));
  }
  // Writes require an explicit verified bearer, never ambient cookies.
  if(error||!user?.id||!user.email||!user.email_confirmed_at)return {response:fail('Sessão expirada ou e-mail não confirmado.',401)};
  const [w,c]=await Promise.all([
    db.from('workspaces').select('id,status').eq('id',workspaceId).maybeSingle(),
    db.from('contacts').select('id,workspace_id,email,is_active,contact_type').eq('workspace_id',workspaceId).eq('is_active',true).ilike('email',exactEmailPattern(user.email)).in('contact_type',['musician','staff']).limit(2),
  ]);
  if(w.error||c.error)throw Error('identity lookup failed');
  const contact=ownAvatarContact(user,w.data,c.data);
  if(!contact)return {response:fail('Não existe um contato ativo e exclusivo vinculado à sua conta neste workspace.',403)};
  return {storage:contactAvatarStorage(db,contact)};
}
async function readBounded(request){
  const declared=Number(request.headers.get('content-length'));
  if(declared>AVATAR_MAX_BYTES)return null;
  const reader=request.body?.getReader();
  if(!reader)return null;
  const chunks=[];let length=0;
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      length+=value.byteLength;
      if(length>AVATAR_MAX_BYTES){await reader.cancel();return null;}
      chunks.push(value);
    }
  }finally{reader.releaseLock();}
  const bytes=new Uint8Array(length);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
  return bytes;
}
function missingObject(error){
  return /object not found|no such object|specified key does not exist/i.test(String(error?.message||'')) || error?.code==='NoSuchKey';
}
function unexpected(error){
  console.warn('[MEMBER_AVATAR]',error?.code||'operation_failed');
  return fail('Não foi possível acessar a foto agora. Tente novamente.',503);
}
export async function GET(request){
  try{
    const auth=await authorize(request);
    if(auth.response)return auth.response;
    const {data,error}=await auth.storage.download();
    if(error)return missingObject(error)?fail('Nenhuma foto cadastrada.',404):unexpected(error);
    if(!data||data.size>AVATAR_MAX_BYTES)return unexpected(null);
    return new Response(data,{headers:{...headers,'Content-Type':AVATAR_MIME}});
  }catch(error){return unexpected(error);}
}
export async function PUT(request){
  try{
    const auth=await authorize(request,true);
    if(auth.response)return auth.response;
    if(request.headers.get('content-type')!==AVATAR_MIME)return fail('Envie uma imagem JPEG.',415);
    const bytes=await readBounded(request);
    if(!bytes)return fail('A imagem excede 256 KB.',413);
    const normalized=normalizeAvatarJpeg(bytes);
    if(!normalized)return fail('Não foi possível validar a imagem JPEG. Selecione outra foto e confirme o enquadramento.',400);
    const {error}=await auth.storage.upload(normalized);
    if(error)return unexpected(error);
    return reply({ok:true});
  }catch(error){return unexpected(error);}
}
export async function DELETE(request){
  try{
    const auth=await authorize(request,true);
    if(auth.response)return auth.response;
    const {error}=await auth.storage.remove();
    if(error&&!missingObject(error))return unexpected(error);
    return reply({ok:true});
  }catch(error){return unexpected(error);}
}
