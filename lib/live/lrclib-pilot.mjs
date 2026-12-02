// Metadata-only LRCLIB pilot. No lyrics are fetched or persisted here.
import {clean} from './session.mjs';
const norm=v=>clean(v,300).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const version=v=>/\b(ao vivo|live|acustic[oa]|acoustic|cover|instrumental|medley|playback|remix|karaoke)\b/.test(norm(v));
export function searchSignature(track){
 let title=clean(track.title,240),artist=clean(track.artist,160);
 // Only strip unambiguous presentation tags; retain live/cover/medley information.
 title=title.replace(/\s*[\[(](?:official (?:music )?video|v[ií]deo oficial|clipe oficial|official audio|[aá]udio oficial|lyric video|official lyric video|visualizer)[\])]\s*$/i,'').trim();
 return {title,artist,duration:typeof track.durationSeconds==='number'&&track.durationSeconds>0?track.durationSeconds:null,versionSensitive:version(track.title)};
}
export function rankVersions(track,records){
 const s=searchSignature(track),title=norm(s.title),artist=norm(s.artist);
 if(!Array.isArray(records))throw Error('Resposta inesperada da LRCLIB.');
 const tokens=title.split(' ').filter(Boolean);
 return records.slice(0,20).filter(r=>r&&Number.isSafeInteger(r.id)&&r.id>0&&typeof r.trackName==='string'&&typeof r.artistName==='string'&&!r.instrumental&&(r.hasPlainLyrics===true||r.hasSyncedLyrics===true)).map(r=>{
  const rt=norm(r.trackName),ra=norm(r.artistName);
  const exactTitle=rt===title;
  const exactArtist=!!artist&&ra===artist;
  const overlap=tokens.length?tokens.filter(x=>rt.split(' ').includes(x)).length/tokens.length:0;
  const duration=Number.isFinite(r.duration)&&r.duration>0?r.duration:null;
  const durationDelta=s.duration&&duration?Math.abs(s.duration-duration):null;
  const versionSensitive=s.versionSensitive||version(r.trackName)||version(r.albumName);
  const score=(exactTitle?65:Math.round(overlap*35))+(exactArtist?25:0)+(durationDelta!==null&&durationDelta<=2?10:0)-(artist&&!exactArtist?15:0)-(versionSensitive?5:0);
  return {id:r.id,title:clean(r.trackName,240),artist:clean(r.artistName,160),album:clean(r.albumName,240),duration,hasPlainLyrics:r.hasPlainLyrics===true,hasSyncedLyrics:r.hasSyncedLyrics===true,score,match:exactTitle&&exactArtist&&!versionSensitive&&(durationDelta===null||durationDelta<=2)?'title_artist':'review',durationDelta};
 }).filter(r=>r.score>=20).sort((a,b)=>b.score-a.score||a.id-b.id).slice(0,5);
}
export async function lookupVersions(track,fetcher=fetch,apiKey=''){
 const sig=searchSignature(track);
 if(!sig.title)return [];
 const url='https://lrclib.net/api/v2/search?track_name='+encodeURIComponent(sig.title)+(sig.artist?'&artist_name='+encodeURIComponent(sig.artist):'');
 const res=await fetcher(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000),headers:{Accept:'application/json','User-Agent':'Harmonics Live/1.0 (https://app.bandaharmonics.com)',...(apiKey?{'Lrclib-Api-Key':apiKey}:{})}});
 if(res.status===429||res.status===503){const err=Error('LRCLIB solicitou uma pausa. Tente mais tarde.');err.status=res.status;err.retryAfter=Math.max(1,Math.min(3600,Number(res.headers.get('retry-after'))||60));throw err;}
 if(!res.ok||!res.headers.get('content-type')?.toLowerCase().includes('application/json'))throw Error('LRCLIB indisponível.');
 const declared=Number(res.headers.get('content-length')||0);
 if(declared>250000)throw Error('Resposta acima do limite.');
 const reader=res.body?.getReader();if(!reader)throw Error('Resposta vazia.');
 const decoder=new TextDecoder();let size=0,raw='';
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>250000){await reader.cancel();throw Error('Resposta acima do limite.');}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
 return rankVersions(track,JSON.parse(raw));
}
