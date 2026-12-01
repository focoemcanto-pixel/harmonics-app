import {clean,songKey} from './session.mjs';
import {materialKeys} from './material-memory.mjs';
const norm=v=>clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
const video=v=>/^[\w-]{11}$/.test(v||'')?v:'';
const kinds=['lyrics','chords'];
const MAX_BYTES=2_000_000;
export function providerConfig(env,workspaceId){
 if(!env.LIVE_AUTHORIZED_CATALOG_URL||env.LIVE_AUTHORIZED_CATALOG_WORKSPACE!==workspaceId)return null;
 try{
  const url=new URL(env.LIVE_AUTHORIZED_CATALOG_URL);
  if(url.protocol!=='https:'||url.username||url.password||url.hash)return null;
  return {url:url.href,token:env.LIVE_AUTHORIZED_CATALOG_TOKEN||''};
 }catch{return null;}
}
export function sourceCandidates(payload,tracks,index,materials){
 if(!payload||payload.schema!=='harmonics-authorized-music-v1'||!Array.isArray(payload.songs)||payload.songs.length>5000)throw Error('Catálogo autorizado inválido.');
 const grouped=new Map();
 for(const r of payload.songs){
  if(!r||!clean(r.title)||!clean(r.rights?.evidence,1000)||r.rights?.permanentStorage!==true||r.rights?.commercialTeamUse!==true)continue;
  const license=clean(r.rights.license,160);
  const provider=clean(r.rights.provider,160);
  if(!license||!provider)continue;
  const v=video(r.videoId);
  let matches;
  if(v){
   const ids=index.byVideo.get(v);
   matches=tracks.filter(t=>t.videoId===v||(ids?.size===1&&materialKeys(t,index).canonical==='song:'+([...ids][0])));
  }else{
   if(!norm(r.artist))continue;
   matches=tracks.filter(t=>norm(t.title)===norm(r.title)&&norm(t.artist)===norm(r.artist));
  }
  const identities=new Map(matches.map(t=>[materialKeys(t,index).canonical,t]));
  if(identities.size!==1)continue;
  const [key,t]=[...identities][0];
  for(const kind of kinds){
   if(materials?.[songKey(t)]?.[kind])continue;
   const body=typeof r[kind]==='string'?r[kind].trim():'';
   if(!body||body.length>30000)continue;
   const k=key+'|'+kind;
   const candidate={trackId:t.id,title:t.title,artist:t.artist,kind,body,source:provider+' · '+license,rightsEvidence:clean(r.rights.evidence,1000)};
   const group=grouped.get(k)||[];
   if(!group.some(c=>c.body===body))group.push(candidate);
   grouped.set(k,group);
  }
 }
 // Conflicting versions are not silently picked; the reviewer must use another import path.
 return [...grouped.values()].filter(g=>g.length===1).map(g=>g[0]).slice(0,100);
}
export async function fetchAuthorizedCatalog(config,fetcher=fetch){
 const response=await fetcher(config.url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),headers:{Accept:'application/json',...(config.token?{Authorization:'Bearer '+config.token}:{})}});
 if(!response.ok||!response.headers.get('content-type')?.toLowerCase().includes('application/json'))throw Error('Fonte autorizada indisponível.');
 const declared=Number(response.headers.get('content-length')||0);
 if(declared>MAX_BYTES)throw Error('Catálogo autorizado excede o limite.');
 if(!response.body)throw Error('Catálogo vazio.');
 const reader=response.body.getReader();
 const decoder=new TextDecoder();let bytes=0,text='';
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>MAX_BYTES){await reader.cancel();throw Error('Catálogo autorizado excede o limite.');}text+=decoder.decode(value,{stream:true});}
  text+=decoder.decode();
 }finally{reader.releaseLock();}
 return JSON.parse(text);
}
