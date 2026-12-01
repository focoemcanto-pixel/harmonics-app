// Authorized local files only. Suggestions are reviewed before any server write.
import {clean,songKey} from './session.mjs';
const norm=v=>clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
const kinds=['lyrics','chords'];
const body=v=>typeof v==='string'?v.replace(/\r\n?/g,'\n').trim():'';
const safeBody=v=>{const b=body(v);if(b.length>30000)throw new Error('Material excede 30 mil caracteres.');return b;};
const video=v=>/^[\w-]{11}$/.test(v||'')?v:'';
export function readMusicFile(name,text,defaultKind='lyrics'){
 if(typeof text!=='string'||text.length>2000000)throw new Error('Arquivo muito grande.');
 const ext=name.split('.').pop().toLowerCase();
 const filename=name.replace(/\.[^.]+$/,'').trim();
 const [first,...rest]=filename.split(' - ');
 const title=first.trim(),artist=rest.join(' - ').trim();
 if(ext==='json'){
  const parsed=JSON.parse(text);const rows=Array.isArray(parsed)?parsed:Array.isArray(parsed?.songs)?parsed.songs:[parsed];
  if(rows.length>300)throw new Error('Até 300 músicas por arquivo.');
  return rows.flatMap(r=>{
   if(!r||typeof r!=='object'||!clean(r.title))return [];
   return kinds.flatMap(kind=>{const value=safeBody(r[kind]);return value?[{title:clean(r.title),artist:clean(r.artist),videoId:video(r.videoId),kind,body:value,source:name}]:[];});
  });
 }
 if(['cho','pro','chordpro','chopro','crd'].includes(ext)){
  const tag=keys=>{for(const line of text.split(/\r?\n/)){const m=line.match(/^\{\s*([^:}]+)\s*:\s*([^}]+)\}\s*$/);if(m&&keys.includes(m[1].trim().toLowerCase()))return clean(m[2]);}return '';};
  const value=safeBody(text.split(/\r?\n/).filter(l=>!/^\s*\{.*\}\s*$/.test(l)).join('\n'));
  return value?[{title:tag(['title','t'])||title,artist:tag(['artist','subtitle','st'])||artist,videoId:'',kind:'chords',body:value,source:name}]:[];
 }
 if(!['txt','lrc'].includes(ext))throw new Error('Formato não suportado.');
 const value=safeBody(ext==='lrc'?text.split(/\r?\n/).filter(l=>!/^\s*\[[a-z]+:.*\]\s*$/i.test(l)).map(l=>l.replace(/^(\[\d{1,3}:\d{2}(?:[.:]\d+)?\])+/,'')).join('\n'):text);
 return value?[{title,artist,videoId:'',kind:defaultKind==='chords'?'chords':'lyrics',body:value,source:name}]:[];
}
export function suggestTrack(candidate,tracks){
 const candidates=candidate.videoId?tracks.filter(t=>t.videoId===candidate.videoId):tracks.filter(t=>norm(t.title)===norm(candidate.title)&&(!norm(candidate.artist)||norm(t.artist)===norm(candidate.artist)));
 // Repeated occurrences of the same exact song are one material identity.
 const unique=new Map(candidates.map(t=>[songKey(t),t]));
 return unique.size===1?[...unique.values()][0].id:null;
}
export function preparationStats(tracks,materials){
 const unique=[...new Map(tracks.map(t=>[songKey(t),t])).values()];
 const count=kind=>unique.filter(t=>String(materials?.[songKey(t)]?.[kind]||'').trim()).length;
 return {total:unique.length,lyrics:count('lyrics'),chords:count('chords'),keys:tracks.filter(t=>String(t.key||'').trim()).length};
}
export function prepareBatch(items,tracks,index,materialKeys){
 if(!Array.isArray(items)||!items.length||items.length>100)throw new Error('Selecione de 1 a 100 materiais.');
 const records=new Map();
 for(const item of items){
  const track=tracks.find(t=>t.id===item.trackId);
  if(!track||!kinds.includes(item.kind)||typeof item.body!=='string'||!item.body.trim()||item.body.length>30000)throw new Error('Material inválido.');
  const identity=materialKeys(track,index);
  const k=identity.canonical+'|'+item.kind;
  const previous=records.get(k);
  if(previous&&previous.body!==item.body.trim())throw new Error('Existem duas versões da mesma música. Escolha apenas uma.');
  records.set(k,{song_key:identity.canonical,kind:item.kind,body:item.body.trim(),keys:identity.keys});
 }
 return [...records.values()];
}
