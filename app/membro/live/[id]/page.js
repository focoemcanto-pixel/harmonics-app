'use client';
import {useEffect,useRef,useState,useCallback} from 'react';
import {useParams} from 'next/navigation';
import Link from 'next/link';
import LyricsBrowserOverlay from '@/components/membro/LyricsBrowserOverlay';
import LiveFocusReader from '@/components/membro/LiveFocusReader';
import LivePreparation from '@/components/membro/LivePreparation';
import {supabase} from '@/lib/supabase';
import {MemberAnimatedStartup} from '@/components/membro/MemberStartupShell';
import {useGlobalPlayer} from '@/components/player/GlobalPlayerProvider';
import MiniPlayerBar from '@/components/membro/MiniPlayerBar';
import MembroPlayerModal from '@/components/membro/MembroPlayerModal';
import {extractYoutubeId} from '@/lib/membro/membro-invites';
import {songKey,timing,trackReference} from '@/lib/live/session.mjs';
import {Play,Square,ChevronLeft,ChevronRight,ChevronUp,ChevronDown,Plus,NotebookPen,Radio,Music2,ArrowLeft,WifiOff,Maximize,Clock3,Sun,Moon,Search,ListMusic,Type,ArrowDownToLine,Pause,BookOpen} from 'lucide-react';

const pill='min-h-11 rounded-xl border border-white/10 bg-white/[.045] px-3 py-2 font-semibold text-sm disabled:opacity-30 active:scale-[.98]';
const iconButton='inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[.045] text-white/80 disabled:opacity-30 active:scale-[.96]';
const timeLabel=sec=>[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(x=>String(x).padStart(2,'0')).join(':');
const clockLabel=v=>v?new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Bahia',hour:'2-digit',minute:'2-digit'}).format(new Date(v)):'—';
const readStored=(key)=>{try{return JSON.parse(sessionStorage.getItem(key)||'null');}catch{return null;}};
const writeStored=(key,value)=>{try{const next=JSON.stringify(value);if(sessionStorage.getItem(key)!==next)sessionStorage.setItem(key,next);}catch{}};
const types=[['lyrics','Letra'],['chords','Cifra'],['notes','Notas']];
export default function LivePage({eventId,routeActive=true,prepareRequested=false}={}){
 const params=useParams(),id=eventId||params?.id;
 const activeRef=useRef(routeActive);activeRef.current=routeActive;
 const {state:player,actions:playerActions}=useGlobalPlayer();
 const [playerOpen,setPlayerOpen]=useState(false);
 const [data,setData]=useState(null),[err,setErr]=useState(''),[connected,setConnected]=useState(false),[busy,setBusy]=useState(false),[now,setNow]=useState(Date.now()),[offset,setOffset]=useState(0);
 const [tab,setTab]=useState('lyrics'),[follow,setFollow]=useState(true),[localTrack,setLocalTrack]=useState(null),[font,setFont]=useState(26),[editing,setEditing]=useState(false),[draft,setDraft]=useState(''),[adding,setAdding]=useState(false),[title,setTitle]=useState(''),[artist,setArtist]=useState(''),[moment,setMoment]=useState(''),[confirm,setConfirm]=useState(''),[scrolling,setScrolling]=useState(false);
 const [browser,setBrowser]=useState(null),[resumeKey,setResumeKey]=useState('');
 const cacheKey=useRef(''),lastRefresh=useRef(0),restored=useRef(false);
 const [preparing,setPreparing]=useState(false);
 useEffect(()=>{if(routeActive&&prepareRequested)setPreparing(true);},[routeActive,prepareRequested]);
 useEffect(()=>{try{if(new URLSearchParams(window.location.search).get('prepare')==='1')setPreparing(true);}catch{}},[]);
 const [pendingTrack,setPendingTrack]=useState(null),[showTools,setShowTools]=useState(false),[showSetlist,setShowSetlist]=useState(false);
 const confirmed=useRef(null),desired=useRef(null),selecting=useRef(false),selectionGeneration=useRef(0),setlistRef=useRef(null),readerCardRef=useRef(null);
 const [focusReader,setFocusReader]=useState(false),[lightReader,setLightReader]=useState(false);
 useEffect(()=>{try{setLightReader(localStorage.getItem('harmonics:live-reader-theme')==='light');}catch{}},[]);
 const toggleReaderTheme=()=>setLightReader(v=>{try{localStorage.setItem('harmonics:live-reader-theme',v?'dark':'light');}catch{}return !v;});
 const inflight=useRef(false),mutating=useRef(false),generation=useRef(0),initialized=useRef(false),readRef=useRef(null),wake=useRef(null);
 const request=useCallback(async(body)=>{
  const {data:{session}}=await supabase.auth.getSession();
  const r=await fetch('/api/membro/live/'+encodeURIComponent(id),{cache:'no-store',method:body?'POST':'GET',headers:{...(session?.access_token?{Authorization:'Bearer '+session.access_token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
  const j=await r.json();if(!r.ok||!j.ok){const e=Error(j.error||'Falha na conexão.');e.status=r.status;throw e;}
  return j;
 },[id]);
 const accept=useCallback(j=>{
  const previous=confirmed.current;
  const byId=new Map((previous?.session?.tracks||[]).map(t=>[t.id,t]));
  const next=j.compact?{...previous,session:{...j.session,tracks:j.session.tracks.map(t=>({...t,...(byId.get(t.id)||{})}))},persisted:j.persisted,serverNow:j.serverNow}:j;
  const changed=!previous||JSON.stringify({...previous,serverNow:null})!==JSON.stringify({...next,serverNow:null});
  if(cacheKey.current&&changed)writeStored(cacheKey.current+':data',next);
  confirmed.current=next;if(changed)setData(next);setConnected(true);setOffset(Date.parse(j.serverNow)-Date.now());setErr('');
  if(!initialized.current){initialized.current=true;setTab(/voz|cant|vocal|lider|líder/i.test(next.role)?'lyrics':'chords');}
 },[]);
 const refresh=useCallback(async()=>{
  if(!activeRef.current||inflight.current||mutating.current||document.visibilityState==='hidden')return;inflight.current=true;const seq=generation.current;
  try{const j=await request();if(seq===generation.current){lastRefresh.current=Date.now();accept(j);}}catch(e){if(seq===generation.current){setConnected(false);setErr(e.message);if(e.status===401||e.status===403){if(cacheKey.current){try{sessionStorage.removeItem(cacheKey.current+':data');}catch{}}confirmed.current=null;setData(null);}}}finally{inflight.current=false;}
 },[request,accept]);
 useEffect(()=>{
  let active=true;
  async function boot(){
   try{
    const {data:{session}}=await supabase.auth.getSession();
    if(!active)return;
    if(session?.user?.id&&session.expires_at*1000>Date.now()){
     const key='harmonics:live:v2:'+session.user.id+':'+id;
     cacheKey.current=key;
     const cached=readStored(key+':data'),ui=readStored(key+':ui');
     if(cached?.event?.id===id&&cached.session){
      confirmed.current=cached;setData(cached);setOffset(0);
      // Cached screen remains readable, but commands wait for verified connection.
      setConnected(false);initialized.current=true;
     }
     if(ui){setTab(['lyrics','chords','notes'].includes(ui.tab)?ui.tab:'lyrics');setFollow(ui.follow!==false);setLocalTrack(ui.localTrack||null);setFont(ui.font||26);setFocusReader(!!ui.focusReader);setBrowser(ui.browser||null);setPreparing(new URLSearchParams(window.location.search).get('prepare')==='1'||!!ui.preparing);setShowSetlist(!!ui.showSetlist);initialized.current=true;}
     restored.current=true;setResumeKey(key);
    }
   }catch{}
   if(active)refresh();
  }
  boot();
  const foreground=()=>{if(document.visibilityState==='visible'&&Date.now()-lastRefresh.current>3000)refresh();};
  const i=setInterval(()=>{if(activeRef.current&&document.visibilityState==='visible')refresh();},3000),t=setInterval(()=>{if(activeRef.current)setNow(Date.now());},500);
  window.addEventListener('focus',foreground);document.addEventListener('visibilitychange',foreground);
  return()=>{active=false;clearInterval(i);clearInterval(t);window.removeEventListener('focus',foreground);document.removeEventListener('visibilitychange',foreground);};
 },[id,refresh]);
 useEffect(()=>{if(routeActive){setNow(Date.now());void refresh();}},[routeActive,refresh]);
 useEffect(()=>{if(resumeKey&&restored.current)writeStored(resumeKey+':ui',{tab,follow,localTrack,font,focusReader,browser,preparing,showSetlist});},[resumeKey,tab,follow,localTrack,font,focusReader,browser,preparing,showSetlist]);
 useEffect(()=>{if(!routeActive||!scrolling)return;const i=setInterval(()=>readRef.current?.scrollBy(0,1),45);return()=>clearInterval(i);},[scrolling,routeActive]);
 useEffect(()=>{if(!routeActive)return;let active=true;const keep=async()=>{try{if(navigator.wakeLock&&document.visibilityState==='visible'){const w=await navigator.wakeLock.request('screen');if(active)wake.current=w;else await w.release();}}catch{}};keep();document.addEventListener('visibilitychange',keep);return()=>{active=false;document.removeEventListener('visibilitychange',keep);wake.current?.release().catch(()=>{});};},[routeActive]);
 const command=async(action,extra={})=>{
  if(!routeActive||!data||mutating.current||!connected)return false;
  mutating.current=true;generation.current++;setBusy(true);
  try{const result=await request({action,version:data.session.version,...extra});accept(result);
   if(action==='start'){setFollow(true);setLocalTrack(null);setPendingTrack(null);setBrowser(null);setPreparing(false);setEditing(false);setScrolling(false);const first=result.session.tracks[0];if(first&&cacheKey.current){try{sessionStorage.removeItem(cacheKey.current+':scroll:'+first.id+':'+tab);sessionStorage.removeItem(cacheKey.current+':focus:'+first.id+':'+tab);}catch{}}readRef.current?.scrollTo(0,0);readerCardRef.current?.scrollIntoView({block:'start'});}
   return true;}
  catch(e){setErr(e.message);setConnected(false);if(e.status===401||e.status===403){confirmed.current=null;setData(null);}return false;}
  finally{mutating.current=false;setBusy(false);}
 };
 const s=data?.session,tracks=s?.tracks||[],track=tracks.find(t=>t.id===(follow?(pendingTrack||s?.current_track_id):localTrack))||tracks[0],idx=tracks.findIndex(t=>t.id===track?.id);
 const material=track?data?.materials?.[songKey(track)]?.[tab]||'':'';
 const locked=!data?.canControl||s?.status==='finished'||busy||!connected;
 const times=timing(s,now+offset);
 const selectTrack=async(t)=>{
  if(!t||(!selecting.current&&mutating.current))return;
  desired.current=t.id;setPendingTrack(t.id);setEditing(false);
  if(selecting.current)return;
  selecting.current=true;mutating.current=true;generation.current++;setBusy(true);
  const seq=++selectionGeneration.current;
  try{
   while(desired.current&&seq===selectionGeneration.current){
    const target=desired.current,base=confirmed.current?.session;
    if(!base)break;
    if(target!==base.current_track_id){const result=await request({action:'select',version:base.version,trackId:target,compact:true});accept(result);}
    if(desired.current===target)desired.current=null;
   }
  }catch(e){setErr(e.message);setConnected(false);if(e.status===401||e.status===403){confirmed.current=null;setData(null);}}
  finally{desired.current=null;setPendingTrack(null);selecting.current=false;mutating.current=false;setBusy(false);}
 };
 const choose=async(t)=>{if(!t)return;if(data.canControl&&follow&&s.status!=='finished'&&connected){await selectTrack(t);}else{setFollow(false);setLocalTrack(t.id);}setEditing(false);};
 const navigate=dir=>{const base=follow&&desired.current?tracks.findIndex(t=>t.id===desired.current):idx;return choose(tracks[base+dir]);};
 const canNext=idx>=0&&idx<tracks.length-1&&(!busy||selecting.current);
 const expandReader=()=>{setScrolling(false);setFocusReader(true);};
 const browserItems=tracks.map(t=>({...t,subtitle:t.moment}));
 const livePlayer=player.currentTrack?.liveEventId===id;
 const openReference=t=>{
  const url=trackReference(t);if(!url)return;
  const videoId=extractYoutubeId(url);
  if(!/^[\w-]{11}$/.test(videoId||'')){window.open(url,'_blank','noopener,noreferrer');return;}
  const playlist=tracks.flatMap(row=>{
   const link=trackReference(row),vid=extractYoutubeId(link);
   return link&&/^[\w-]{11}$/.test(vid||'')?[{itemId:row.id,title:row.title,subtitle:row.moment,notes:row.notes,url:link,videoId:vid,liveEventId:id,eventTitle:data?.event?.title}]:[];
  });
  const index=playlist.findIndex(row=>row.itemId===t.id);
  if(index<0)return;
  if(livePlayer&&player.currentTrack?.itemId===t.id&&player.videoId===videoId){if(!player.isPlaying)playerActions.play();}
  else playerActions.replacePlaylist(playlist,{autoplay:true,startIndex:index});
  setPlayerOpen(false);
 };
 const goFirst=()=>{if(tracks[0]){choose(tracks[0]);readRef.current?.scrollTo(0,0);}};
 const scrollKey=resumeKey&&track?resumeKey+':scroll:'+track.id+':'+tab:'';
 const instructions=Object.entries({general_notes:'Orientações gerais da noiva',ante_room_notes:'Antessala',reception_notes:'Receptivo',exit_notes:'Saída',desired_songs:'Músicas desejadas'}).filter(([k])=>data?.instructions?.[k]?.trim());
 const browserIndex=browser?browserItems.findIndex(t=>t.id===browser.trackId):-1;
 const openBrowser=()=>{if(track&&tab!=='notes'){setScrolling(false);setBrowser({trackId:track.id,mode:tab});}};
 useEffect(()=>{setEditing(false);setScrolling(false);readRef.current?.scrollTo(0,scrollKey?readStored(scrollKey)||0:0);},[track?.id,tab,scrollKey]);
 const toggleFullscreen=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{}};
 if(!data)return <MemberAnimatedStartup live error={err} onRetry={refresh} onBack={()=>window.history.back()}/>;
 return <main className="min-h-[100dvh] bg-[#0a0810] text-[#f6f1ff] pb-[calc(92px+env(safe-area-inset-bottom))] lg:pb-[calc(24px+env(safe-area-inset-bottom))]">
  <header className="sticky top-0 z-20 border-b border-white/10 bg-[#100c19]/95 backdrop-blur-xl">
   <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pb-3 pt-[calc(12px+env(safe-area-inset-top))]">
    <Link href="/membro" scroll={false} aria-label="Voltar à escala" className="rounded-xl border border-white/10 p-3"><ArrowLeft size={20}/></Link>
    <div className="min-w-0 flex-1"><div className="flex items-center gap-2 text-[10px] tracking-[.28em] font-bold text-violet-300"><Radio size={14}/> HARMONICS LIVE</div><h1 className="truncate text-lg font-bold">{data?.event.title||'Performance'}</h1></div>
    <button aria-label="Tela cheia" onClick={toggleFullscreen} className="hidden sm:inline-flex rounded-xl border border-white/10 p-3"><Maximize size={18}/></button>
    <span className={'rounded-full px-3 py-2 text-xs font-bold '+(s?.status==='live'?'bg-emerald-400/15 text-emerald-300':'bg-white/5 text-white/60')}>{s?.status==='live'?'● AO VIVO':s?.status==='finished'?'Encerrado':'Preparação'}</span>
   </div>
  </header>
  <div className="mx-auto max-w-6xl px-3 py-3 md:p-6">
   {err&&<div role="alert" className="mb-4 flex items-center gap-2 rounded-2xl bg-amber-400/10 p-3 text-sm text-amber-200"><WifiOff size={18}/><span className="flex-1">{err} {data?'· exibindo último estado recebido':''}</span><button onClick={refresh} className="underline">Reconectar</button></div>}
   {!data?<div className="rounded-3xl bg-white/5 p-8 text-center text-white/60">{err?'Não foi possível abrir o Live.':'Carregando repertório e sessão…'}</div>:<>
   <section className="mb-3 overflow-hidden rounded-2xl border border-violet-400/15 bg-gradient-to-br from-[#21182f] to-[#13101c] p-3.5 md:p-5">
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-2 md:grid-cols-[1fr_1fr_auto]">
     <div><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.17em] text-violet-300"><Clock3 size={14}/> Tempo da cerimônia</div><div className="mt-1 text-[32px] md:text-5xl font-semibold tracking-tight tabular-nums">{timeLabel(times.seconds)}</div><div className="mt-1 text-xs text-white/50">{pendingTrack?'Sincronizando música…':connected?'Sincronizado com a escala':'Sem conexão · última atualização'}</div></div>
     <div className="col-span-2 row-start-2 grid grid-cols-3 gap-2 border-t border-white/5 pt-2 text-center md:col-span-1 md:row-start-auto md:border-0 md:pt-0"><div><div className="text-xs text-white/50">Previsto</div><div className="mt-0.5 text-base font-semibold tabular-nums">{clockLabel(s.scheduled_at)}</div></div><div><div className="text-xs text-white/50">Início real</div><div className="mt-0.5 text-base font-semibold tabular-nums">{clockLabel(s.started_at)}</div></div><div><div className="text-xs text-white/50">Atraso</div><div className="mt-0.5 text-base font-semibold text-amber-300 tabular-nums">{times.delay==null?'—':times.delay>0?'+'+times.delay+'m':times.delay===0?'0m':times.delay+'m'}</div></div></div>
     {data.canControl&&s.status!=='finished'&&<button disabled={locked} onClick={()=>setConfirm(s.status==='ready'?'start':'finish')} className={'col-start-2 row-start-1 md:col-start-auto md:row-start-auto flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold disabled:opacity-30 '+(s.status==='ready'?'bg-violet-600 shadow-lg shadow-violet-600/30':'border border-rose-300/30 bg-rose-400/10 text-rose-200')}>{s.status==='ready'?<><Play size={19} fill="currentColor"/> Iniciar</>:<><Square size={18}/> Finalizar</>}</button>}
    </div>
    {confirm&&<div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-black/20 p-3"><span className="flex-1 text-sm">{confirm==='start'?'Registrar o início oficial e voltar à primeira música do roteiro?':'Encerrar o cronômetro de toda a escala?'}</span><button className={pill} onClick={()=>setConfirm('')}>Cancelar</button><button disabled={locked} className="rounded-xl bg-violet-600 px-4 py-3 font-bold" onClick={async()=>{if(await command(confirm))setConfirm('');}}>Confirmar</button></div>}
   </section>
   {data.canControl&&s.status!=='live'&&<button type="button" onClick={()=>setPreparing(true)} className="mb-3 flex min-h-11 w-full items-center gap-2 rounded-xl border border-violet-300/20 bg-violet-500/10 px-3 py-2 text-left text-violet-100"><BookOpen size={18}/><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Preparar repertório</span><span className="block text-[11px] text-violet-200/65">Conferir letras, cifras e pendências</span></span><ChevronRight size={18}/></button>}
   {instructions.length>0&&<details className="mb-3 rounded-xl border border-amber-300/25 bg-amber-500/10 p-3"><summary className="cursor-pointer text-sm font-bold text-amber-200">Observações e orientações da noiva ({instructions.length})</summary>{instructions.map(([k,label])=><div key={k} className="mt-2"><p className="text-xs font-bold text-amber-200">{label}</p><p className="whitespace-pre-wrap break-words text-sm">{data.instructions[k]}</p></div>)}</details>}
   <div className="grid gap-3 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
    <section ref={readerCardRef} className="scroll-mt-20 overflow-hidden rounded-2xl border border-white/10 bg-[#14101e]">
     <div className="p-3.5 md:p-5"><div className="flex items-center justify-between gap-2 text-xs text-violet-300"><span className="uppercase font-bold tracking-wider">{track?.moment||'Roteiro'} · {idx+1}/{tracks.length}</span><span className="rounded-lg bg-violet-400/10 px-3 py-1.5 font-bold">{track?.key?'Tom '+track.key:'Tom —'}</span></div><h2 className="mt-2 text-[23px] md:text-3xl font-bold tracking-tight">{track?.title||'Sem músicas'}</h2><p className="mt-1 text-sm text-white/50">{track?.artist||data.role}</p>
     {track?.notes&&<div className="mt-2 rounded-xl border border-amber-300/25 bg-amber-400/10 p-3 text-sm text-amber-100"><p className="text-xs font-bold uppercase text-amber-200">Observação da noiva</p><p className="mt-1 whitespace-pre-wrap break-words">{track.notes}</p></div>}
     {trackReference(track)&&<button type="button" onClick={()=>openReference(track)} className={pill+' mt-2 inline-flex items-center gap-2 text-violet-200'}><Play size={16}/> Vídeo de referência</button>}
     <div className="mt-3 flex gap-1 rounded-xl bg-black/20 p-1">{types.map(([v,l])=><button key={v} onClick={()=>setTab(v)} className={'flex-1 min-h-10 rounded-lg px-2 py-2 text-sm font-semibold '+(tab===v?'bg-violet-500/25 text-violet-100':'bg-white/5 text-white/60')}>{l}</button>)}</div>
     <div className="mt-2 flex items-center gap-1.5">
       {track&&tab!=='notes'&&<button type="button" className={iconButton+' bg-violet-500/15 text-violet-200'} disabled={editing} onClick={expandReader} aria-label="Expandir leitura" title="Expandir leitura"><Maximize size={18}/></button>}
       {track&&tab!=='notes'&&<button type="button" className={iconButton} onClick={openBrowser} aria-label={tab==='chords'?'Buscar cifra':'Buscar letra'} title={tab==='chords'?'Buscar cifra':'Buscar letra'}><Search size={18}/></button>}
       {data.canControl&&track&&<button type="button" className={iconButton} disabled={!connected||busy} onClick={()=>{setDraft(material);setEditing(true);}} aria-label="Editar material" title="Editar material"><NotebookPen size={18}/></button>}
       {track&&tab!=='notes'&&!editing&&<button type="button" className={iconButton} onClick={toggleReaderTheme} aria-label={lightReader?'Leitura escura':'Leitura clara'} title={lightReader?'Leitura escura':'Leitura clara'}>{lightReader?<Moon size={18}/>:<Sun size={18}/>}</button>}
       <button type="button" className={iconButton+' ml-auto'} aria-expanded={showTools} onClick={()=>setShowTools(x=>!x)} aria-label="Opções de leitura" title="Opções de leitura"><Type size={19}/></button>
     </div>
     {showTools&&<div className="mt-2 flex items-center gap-2 rounded-xl bg-black/20 p-2"><button className={iconButton} onClick={()=>setFont(f=>Math.max(16,f-2))} aria-label="Diminuir fonte">A−</button><button className={iconButton} onClick={()=>setFont(f=>Math.min(52,f+2))} aria-label="Aumentar fonte">A+</button><span className="text-xs text-white/50">{font}px</span><button className={pill+' ml-auto flex items-center gap-2'} onClick={()=>setScrolling(x=>!x)}>{scrolling?<Pause size={16}/>:<ArrowDownToLine size={16}/>} {scrolling?'Pausar':'Rolar'}</button></div>}
     </div>
     <div ref={readRef} onScroll={e=>{if(routeActive&&scrollKey)writeStored(scrollKey,e.currentTarget.scrollTop);}} className={'min-h-[280px] max-h-[52dvh] overflow-y-auto border-y border-white/10 p-5 '+(lightReader&&!editing&&material&&tab!=='notes'?'bg-white text-[#171717]':'bg-[#0d0b13] text-[#f5f5f5]')}>
      {editing?<div className="space-y-3"><textarea aria-label="Material musical autorizado" value={draft} onChange={e=>setDraft(e.target.value)} className="min-h-56 w-full rounded-xl border border-white/15 bg-white/5 p-3 text-base" placeholder="Cole a letra, cifra ou anotação que tem autorização para armazenar."/><div className="flex gap-2"><button className={pill} onClick={()=>setEditing(false)}>Cancelar</button><button disabled={!draft.trim()||busy||!connected} className="rounded-xl bg-violet-600 px-4 py-3 font-bold disabled:opacity-30" onClick={async()=>{if(await command('material',{trackId:track.id,kind:tab,text:draft}))setEditing(false);}}>Salvar no acervo</button></div></div>:material?<div className={'whitespace-pre-wrap break-words leading-relaxed '+(tab==='chords'?'font-mono':'')} style={{fontSize:font}}>{material}</div>:<div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center"><Music2 className="text-violet-400" size={40}/><p className="font-semibold">Material ainda não cadastrado</p><p className="max-w-xs text-sm text-white/50">Consulte a referência externa ou salve um material autorizado para reutilizar em outros eventos.</p>{data.canControl&&track&&<button className={pill} onClick={()=>{setDraft('');setEditing(true);}}>Adicionar material</button>}</div>}
     </div>
     <div className={'fixed inset-x-0 bottom-0 z-30 items-center gap-2 border-t border-white/10 bg-[#14101e]/95 px-3 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] backdrop-blur lg:static lg:py-2.5 '+(editing||adding?'hidden lg:flex':'flex')}>
       <button className={iconButton} disabled={idx<=0||(busy&&!selecting.current)} onClick={()=>navigate(-1)} aria-label="Música anterior"><ChevronLeft size={22}/></button>
       <button className={iconButton} disabled={idx<=0||busy} onClick={goFirst} aria-label="Voltar à primeira música" title="Primeira música">|‹</button>
       <button className={iconButton+' lg:hidden'} onClick={()=>{setShowSetlist(true);setTimeout(()=>setlistRef.current?.scrollIntoView({block:'start',behavior:'smooth'}),50);}} aria-label="Ver roteiro"><ListMusic size={20}/></button>
       <button className="flex min-h-11 flex-1 min-w-0 items-center justify-between gap-2 rounded-xl bg-violet-600 px-3 py-2 text-left font-semibold disabled:opacity-30" disabled={!canNext} onClick={()=>navigate(1)}><span className="min-w-0"><span className="block text-[10px] uppercase tracking-wider text-violet-200">Próxima</span><span className="block truncate text-sm">{tracks[idx+1]?.title||'Fim do roteiro'}</span></span><ChevronRight size={20} className="shrink-0"/></button>
     </div>
    </section>
    <section ref={setlistRef} className="scroll-mt-20 rounded-2xl border border-white/10 bg-[#14101e] p-3.5">
     <div className="mb-2 flex items-center justify-between gap-2"><button type="button" onClick={()=>setShowSetlist(x=>!x)} aria-expanded={showSetlist} className="flex min-w-0 flex-1 items-center gap-2 text-left lg:pointer-events-none"><ListMusic size={19} className="text-violet-300"/><span><span className="block text-xs text-violet-300">Roteiro · {tracks.length} músicas</span><span className="block text-base font-semibold">Sequência ao vivo</span></span><ChevronDown size={17} className={"ml-auto lg:hidden "+(showSetlist?"rotate-180":"")}/></button>{data.canControl&&<button disabled={locked} onClick={()=>{setShowSetlist(true);setAdding(x=>!x);}} className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-600 disabled:opacity-30" aria-label="Adicionar música"><Plus/></button>}</div>
     <div className={showSetlist?"block":"hidden lg:block"}>
     <button className={pill+' mb-2 w-full text-xs'} onClick={()=>{setLocalTrack(track?.id);setFollow(f=>!f);}}>{follow?'● Acompanhando líder · tocar para navegar livre':'Navegação livre · voltar ao líder'}</button>
     {adding&&<div className="mb-3 space-y-2 rounded-2xl bg-white/5 p-3">{[[title,setTitle,'Nome da música'],[artist,setArtist,'Artista (opcional)'],[moment,setMoment,'Momento / entrada']].map(([v,set,p])=><input key={p} aria-label={p} placeholder={p} value={v} onChange={e=>set(e.target.value)} className="w-full rounded-xl border border-white/10 bg-black/20 p-3"/>)}<button disabled={locked||!title.trim()} className="w-full rounded-xl bg-violet-600 p-3 font-bold disabled:opacity-30" onClick={async()=>{if(await command('add',{title,artist,moment})){setAdding(false);setTitle('');setArtist('');setMoment('');}}}>Inserir após a atual</button></div>}
     <div className="space-y-2">{tracks.map((t,i)=><div key={t.id} className={'flex items-center gap-1 rounded-xl border p-1.5 '+(t.id===(pendingTrack||s.current_track_id)?'border-violet-400/40 bg-violet-500/15':'border-white/5 bg-white/[.025]')}><button onClick={()=>{choose(t);if(window.innerWidth<1024){setShowSetlist(false);readerCardRef.current?.scrollIntoView({block:'start'});}}} className="min-w-0 flex-1 p-2 text-left"><div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-violet-300">{i+1} · {t.moment||t.section}{t.id===s.current_track_id&&<Radio size={12}/>}</div><div className="mt-1 break-words font-semibold">{t.title}</div><div className="mt-1 text-xs text-white/50">{t.key||'Tom —'}{t.source==='live'?' · Adicionada ao vivo':''}{data.materials?.[songKey(t)]?.[tab]?' · Material salvo':''}</div></button>{data.canControl&&<div className="flex flex-col gap-1"><button aria-label={'Subir '+t.title} disabled={locked||i===0} className="flex h-10 w-11 items-center justify-center rounded-lg border border-white/10 disabled:opacity-20" onClick={()=>command('move',{trackId:t.id,direction:-1})}><ChevronUp size={16}/></button><button aria-label={'Descer '+t.title} disabled={locked||i===tracks.length-1} className="flex h-10 w-11 items-center justify-center rounded-lg border border-white/10 disabled:opacity-20" onClick={()=>command('move',{trackId:t.id,direction:1})}><ChevronDown size={16}/></button></div>}</div>)}</div>
     </div>
    </section>
   </div>
   </>}
  </div>
  {data?.canControl&&<LivePreparation open={routeActive&&preparing} tracks={tracks} onReference={openReference} instructions={data.instructions} materials={data.materials} busy={busy} connected={connected} serverError={err} sourceEnabled={data.authorizedSourceEnabled===true} onLookupVersions={async trackId=>{const r=await request({action:'lrclib_versions',trackId});return r.versions||[];}} onSuggest={async()=>{const r=await request({action:'suggest_materials'});return r.candidates||[];}} onClose={()=>setPreparing(false)} onSearch={(t,kind)=>setBrowser({trackId:t.id,mode:kind})} onApprove={items=>command('material_batch',{items,authorized:true})}/>}
  {routeActive&&focusReader&&!preparing&&!browser&&data&&track&&tab!=='notes'&&<LiveFocusReader track={track} material={material} kind={tab} font={font} light={lightReader} onTheme={toggleReaderTheme} onClose={()=>setFocusReader(false)} onNext={()=>navigate(1)} canNext={canNext} onPrev={()=>navigate(-1)} canPrev={idx>0&&(!busy||selecting.current)} onSearch={openBrowser} onReference={openReference} onFirst={goFirst} canFirst={idx>0&&!busy} resumeKey={resumeKey} instructions={data.instructions}/>}
  {browser&&browserIndex>=0&&<LyricsBrowserOverlay open items={browserItems} index={browserIndex} mode={browser.mode} storageKey="harmonics:live-music-browser" backLabel="Voltar ao Live" onReference={openReference} onIndexChange={i=>{const next=browserItems[i];if(next)setBrowser(b=>b?{...b,trackId:next.id}:null);}} onClose={()=>setBrowser(null)}/>}
  {livePlayer&&<><MiniPlayerBar key={player.currentTrack?.itemId} live showVideo={!player.hasUserUnlockedPlayback} isMiniPlayerVisible={routeActive&&!playerOpen} currentTrack={player.currentTrack} eventTitle={data.event.title} isPlaying={player.isPlaying} onExpand={()=>setPlayerOpen(true)} onCloseSession={()=>{setPlayerOpen(false);playerActions.closeSession();}} onPrev={()=>playerActions.prev()} onNext={()=>playerActions.next()} onTogglePlay={()=>player.isPlaying?playerActions.pause():playerActions.play()}/>
  <MembroPlayerModal live open={routeActive&&playerOpen} eventTitle={data.event.title} playlist={player.playlist} currentIndex={player.currentTrackIndex} isPlaying={player.isPlaying} onClose={()=>setPlayerOpen(false)} onSelectTrack={i=>playerActions.setTrack(i)} onPrev={()=>playerActions.prev()} onNext={()=>playerActions.next()} onTogglePlay={()=>player.isPlaying?playerActions.pause():playerActions.play()}/></>}
 </main>;
}
