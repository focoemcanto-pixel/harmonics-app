export const clean = (v, max=240) => String(v ?? '').trim().slice(0,max);
const norm = v => clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
const order = ['antessala','cortejo','cerimonia','saida','receptivo'];
export function songKey(track) {
  if (/^[\w-]{11}$/.test(track.videoId || '')) return 'yt:'+track.videoId;
  if (track.suggestionId) return 'song:'+track.suggestionId;
  return 'title:'+norm(track.title)+'|'+norm(track.artist);
}
// Only open an explicit HTTP(S) reference from the event, not a guessed search.
export function trackReference(track) {
  const raw=clean(track?.reference,1000);
  if(raw){try{const u=new URL(raw);if(['http:','https:'].includes(u.protocol))return u.href;}catch{}}
  return /^[\w-]{11}$/.test(track?.videoId||'')?'https://www.youtube.com/watch?v='+track.videoId:'';
}
export function buildTracks(rows) {
  return [...rows].sort((a,b)=>{
    const rank=x=>{const i=order.indexOf(norm(x.section));return i<0?99:i;};
    return rank(a)-rank(b)||(Number(a.item_order)||0)-(Number(b.item_order)||0)||String(a.id).localeCompare(String(b.id));
  }).filter(r=>clean(r.song_name)).map(r=>({
    id:r.id,title:clean(r.song_name),artist:clean(r.artists),moment:clean(r.who_enters||r.moment||r.label||r.section),section:clean(r.section),
    key:clean(r.musical_key,12),videoId:clean(r.reference_video_id,20),suggestionId:r.suggestion_song_id||null,
    reference:clean(r.reference_link,1000),notes:clean(r.notes,3000),source:'planned'
  }));
}
export function transition(s, command, actor, now, newId) {
  if (s.status==='finished') throw new Error('Sessão encerrada.');
  const tracks=s.tracks.map(t=>({...t}));
  const patch={tracks,current_track_id:s.current_track_id,version:s.version+1,updated_at:now};
  const action=command.action;
  let detail={};
  if(action==='start'){
    if(s.status!=='ready') throw new Error('A cerimônia já começou.');
    Object.assign(patch,{status:'live',started_at:now,current_track_id:tracks[0]?.id||null});
  }else if(action==='finish'){
    if(s.status!=='live') throw new Error('A cerimônia ainda não começou.');
    Object.assign(patch,{status:'finished',finished_at:now});
  }else if(action==='select'){
    if(!tracks.some(t=>t.id===command.trackId)) throw new Error('Música não encontrada.');
    patch.current_track_id=command.trackId;detail={trackId:command.trackId};
  }else if(action==='move'){
    const i=tracks.findIndex(t=>t.id===command.trackId);
    const dir=Number(command.direction);
    if(![-1,1].includes(dir)||i<0||i+dir<0||i+dir>=tracks.length) throw new Error('Posição inválida.');
    [tracks[i],tracks[i+dir]]=[tracks[i+dir],tracks[i]];
    detail={trackId:command.trackId,from:i,to:i+dir};
  }else if(action==='add'){
    const title=clean(command.title);
    if(!title||tracks.length>=300) throw new Error('Informe uma música válida.');
    const t={id:newId,title,artist:clean(command.artist),moment:clean(command.moment)||'Entrada adicional',section:'cerimonia',key:clean(command.key,12),videoId:'',reference:'',notes:'',source:'live'};
    const after=tracks.findIndex(t=>t.id===command.afterId);
    const i=after>=0?after:tracks.findIndex(t=>t.id===s.current_track_id);
    tracks.splice(i<0?tracks.length:i+1,0,t);
    if(!patch.current_track_id) patch.current_track_id=t.id;
    detail={trackId:t.id,title};
  }else throw new Error('Comando inválido.');
  patch.audit_log=[...s.audit_log,{action,actor,at:now,...(command.opId?{op:command.opId}:{}),...detail}];
  return patch;
}
export function timing(session, now=Date.now()) {
  const start=Date.parse(session?.started_at||'');
  const end=Date.parse(session?.finished_at||'');
  const scheduled=Date.parse(session?.scheduled_at||'');
  return {seconds:Number.isFinite(start)?Math.max(0,Math.floor(((Number.isFinite(end)?end:now)-start)/1000)):0,
    delay:Number.isFinite(start)&&Number.isFinite(scheduled)?Math.round((start-scheduled)/60000):null};
}
