import {songKey,clean} from './session.mjs';
const norm=v=>clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
const vid=v=>/^[\w-]{11}$/.test(v||'')?v:null;
export function makeMusicIndex(entries=[],aliases=[]){
 const songs=new Map(),byVideo=new Map(),byTitle=new Map();
 const add=(map,k,id)=>{if(!k)return;if(!map.has(k))map.set(k,new Set());map.get(k).add(id);};
 for(const e of entries){
  if(!e.song_id||!norm(e.title))continue;
  if(!songs.has(e.song_id))songs.set(e.song_id,{titles:new Set(),artists:new Set(),videos:new Set(),legacy:new Set()});
  const s=songs.get(e.song_id);
  s.titles.add(norm(e.title));if(norm(e.artist))s.artists.add(norm(e.artist));
  s.legacy.add(songKey({title:e.title,artist:e.artist}));
  add(byTitle,norm(e.title),e.song_id);
  if(vid(e.youtube_id)){s.videos.add(e.youtube_id);add(byVideo,e.youtube_id,e.song_id);}
 }
 for(const e of aliases)if(songs.has(e.song_id)&&vid(e.youtube_id)){songs.get(e.song_id).videos.add(e.youtube_id);add(byVideo,e.youtube_id,e.song_id);}
 return {songs,byVideo,byTitle};
}
export function materialKeys(track,index){
 const exact=songKey(track),v=vid(track.videoId);
 let id=null;
 if(v){
  const ids=index.byVideo.get(v);
  if(ids?.size===1)id=[...ids][0];
  else if(!ids&&track.suggestionId&&index.songs.has(track.suggestionId))id=track.suggestionId;
 }else if(track.suggestionId&&index.songs.has(track.suggestionId))id=track.suggestionId;
 else{
  const artist=norm(track.artist);
  const ids=[...(index.byTitle.get(norm(track.title))||[])].filter(k=>{
   const a=index.songs.get(k).artists;
   return !artist||!a.size||a.has(artist);
  });
  if(ids.length===1)id=ids[0];
 }
 if(!id){
  // Outside the curated catalog, exact title AND artist can identify an entry
  // across manual additions and references. Title alone is not enough for an
  // unknown video, especially for covers, medleys and homonyms.
  const title=norm(track.title),artist=norm(track.artist);
  const titleIds=index.byTitle.get(title);
  if(title&&artist&&!titleIds?.size&&!index.byVideo.get(v)?.size&&!track.suggestionId){
   const canonical=songKey({title:track.title,artist:track.artist});
   return {canonical,keys:[...new Set([canonical,exact])]};
  }
  return {canonical:exact,keys:[exact]};
 }
 const s=index.songs.get(id),canonical='song:'+id;
 // Canonical edits take priority; legacy material remains discoverable without copying.
 const keys=[canonical,exact,...[...s.videos].map(v=>'yt:'+v)];
 for(const k of s.legacy){
  const t=k.slice(6).split('|')[0];
  if(index.byTitle.get(t)?.size===1)keys.push(k);
 }
 if(index.byTitle.get(norm(track.title))?.size===1){
  keys.push(songKey({title:track.title,artist:track.artist}));
  keys.push(songKey({title:track.title}));
 }
 return {canonical,keys:[...new Set(keys)]};
}
export function collectMaterials(tracks,index,rows){
 const saved=new Map();
 for(const r of rows){if(!saved.has(r.song_key))saved.set(r.song_key,{});saved.get(r.song_key)[r.kind]=r.body;}
 const result={};
 for(const t of tracks){
  const out={};
  for(const k of materialKeys(t,index).keys)for(const [kind,body] of Object.entries(saved.get(k)||{}))if(!(kind in out))out[kind]=body;
  if(Object.keys(out).length)result[songKey(t)]=out;
 }
 return result;
}
