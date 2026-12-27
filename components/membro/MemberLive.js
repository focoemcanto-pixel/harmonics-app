'use client';
import {useContext,useEffect,useLayoutEffect,useRef,useState,useCallback} from 'react';
import MemberLink, {MemberNavigation} from './MemberLink';
import LyricsBrowserOverlay from '@/components/membro/LyricsBrowserOverlay';
import LiveFocusReader from '@/components/membro/LiveFocusReader';
import LivePreparation from '@/components/membro/LivePreparation';
import {supabase} from '@/lib/supabase';
import {MemberAnimatedStartup} from '@/components/membro/MemberStartupShell';
import {takeLiveSeed} from '@/lib/membro/live-prefetch.mjs';
import {PACK_MAX_AGE_MS,isDenied,liveOffline,refusalReason} from '@/lib/membro/live-offline.mjs';
import {QUEUEABLE,enqueue,makeOp,overlay} from '@/lib/live/offline-queue.mjs';
import {useGlobalPlayerControls} from '@/components/player/GlobalPlayerProvider';
import {clearLiveCheckpoint,clearLiveResume,isMemberStandalone,liveResumeKey,readLiveResume,restoreLiveCheckpoint,saveLiveCheckpoint,writeLiveResume} from '@/lib/membro/live-resume.mjs';
import PlayerHarmonics from '@/components/membro/player/PlayerHarmonics';
import {motorAtual} from '@/components/player/GlobalPlayerProvider';
import {faixaDoPlayer,instagramEmbed} from '@/lib/membro/referencia.mjs';
import {extractYoutubeId} from '@/lib/membro/membro-invites';
import {songKey,timing,trackReference} from '@/lib/live/session.mjs';
import {Play,Square,ChevronLeft,ChevronRight,ChevronUp,ChevronDown,Plus,NotebookPen,Radio,Music2,ArrowLeft,WifiOff,Maximize,Clock3,Sun,Moon,Search,ListMusic,Type,ArrowDownToLine,Pause,BookOpen,CircleAlert,Check,X} from 'lucide-react';

const pill='min-h-11 rounded-xl border border-white/10 bg-white/[.045] px-3 py-2 font-semibold text-sm disabled:opacity-30 active:scale-[.98]';
const iconButton='inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[.045] text-white/80 disabled:opacity-30 active:scale-[.96]';
const timeLabel=sec=>[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(x=>String(x).padStart(2,'0')).join(':');
const clockLabel=v=>v?new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Bahia',hour:'2-digit',minute:'2-digit'}).format(new Date(v)):'—';
const types=[['lyrics','Letra'],['chords','Cifra'],['notes','Notas']];
const POLL_INTERVAL = 3000;
const FULL_REFRESH_INTERVAL = 15_000;
const READ_TIMEOUT = 8000;
// Sem rede, a conferência vai espaçando para poupar bateria; a volta da conexão confere na hora.
const RETRY_STEPS = [3000, 6000, 12_000, 24_000, 30_000];
const withDeadline = (promise, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(Error('Sem conexão.')), ms); promise.then(ok, no).finally(() => clearTimeout(t)); });
const isAccessDenied = error => error.status === 401 || error.denied === true;

function LiveTimer({ session, clock, active }) {
 const [now, setNow] = useState(Date.now);
 useEffect(() => {
  if (!active || session.status !== 'live') return;
  const resume = () => { if (document.visibilityState === 'visible') setNow(Date.now()); };
  const frame = requestAnimationFrame(resume);
  const timer = setInterval(resume, 1000);
  document.addEventListener('visibilitychange', resume);
  return () => { cancelAnimationFrame(frame); clearInterval(timer); document.removeEventListener('visibilitychange', resume); };
 }, [active, session.status, session.started_at]);
 return timeLabel(timing(session, now + clock.current).seconds);
}

export default function MemberLive({eventId:id,userId,routeActive,prepareRequested}){
 const {state:player,actions:playerActions}=useGlobalPlayerControls();
 const navigateMember=useContext(MemberNavigation);
 const [playerOpen,setPlayerOpen]=useState(false);
 const [data,setData]=useState(null),[err,setErr]=useState(''),[connected,setConnected]=useState(false),[busy,setBusy]=useState(false);
 const [tab,setTab]=useState('lyrics'),[follow,setFollow]=useState(true),[localTrack,setLocalTrack]=useState(null),[font,setFont]=useState(26),[editing,setEditing]=useState(false),[draft,setDraft]=useState(''),[adding,setAdding]=useState(false),[title,setTitle]=useState(''),[artist,setArtist]=useState(''),[moment,setMoment]=useState(''),[confirm,setConfirm]=useState(''),[scrolling,setScrolling]=useState(false);
 const [browser,setBrowser]=useState(null);
 const [preparing,setPreparing]=useState(false);
 const resumeKey=liveResumeKey(userId,id);
 const lastRefresh=useRef(0),lastFull=useRef(0),clock=useRef(0),resumeAllowed=useRef(false);
 useEffect(()=>{if(prepareRequested)setPreparing(true);},[prepareRequested]);
 const [pendingTrack,setPendingTrack]=useState(null),[showTools,setShowTools]=useState(false),[showSetlist,setShowSetlist]=useState(false);
 const confirmed=useRef(null),desired=useRef(null),selecting=useRef(false),selectionGeneration=useRef(0),setlistRef=useRef(null),readerCardRef=useRef(null);
 const [focusReader,setFocusReader]=useState(false),[lightReader,setLightReader]=useState(false);
 useEffect(()=>{try{setLightReader(localStorage.getItem('harmonics:live-reader-theme')==='light');}catch{}},[]);
 const toggleReaderTheme=()=>setLightReader(v=>{try{localStorage.setItem('harmonics:live-reader-theme',v?'dark':'light');}catch{}return !v;});
 const inflight=useRef(false),mutating=useRef(false),generation=useRef(0),initialized=useRef(false),readRef=useRef(null),wake=useRef(null);
 const failures=useRef(0),queue=useRef([]),savedJson=useRef('');
 const [waiting,setWaiting]=useState(0);
 // Ações feitas sem internet que o servidor recusou: {count, reason, reconciled}. Some só quando a pessoa dispensa.
 const [rejected,setRejected]=useState(null);
 // Última confirmação autenticada do servidor para esta conta e este evento (ou a da cópia guardada).
 const validAt=useRef(0);
 const lifetime = useRef(null);
 const playerRef = useRef(null);
 playerRef.current = { eventId: player.currentTrack?.liveEventId, close: playerActions.closeSession };

 useLayoutEffect(() => {
  const controller = new AbortController();
  lifetime.current = controller;
  if(isMemberStandalone())restoreLiveCheckpoint(userId,id);
  const ui = readLiveResume(resumeKey + ':ui');
  // Older releases stored the private response. Restoration now keeps only UI
  // preferences and positions; the ceremony itself lives encrypted in live-offline.mjs.
  try { sessionStorage.removeItem(resumeKey + ':data'); } catch {}
  if(ui){
   setTab(types.some(([kind])=>kind===ui.tab)?ui.tab:'lyrics');
   setFollow(ui.follow!==false);setLocalTrack(ui.localTrack||null);
   setFont(ui.font||26);setFocusReader(Boolean(ui.focusReader));
   setBrowser(ui.browser||null);setPreparing(Boolean(ui.preparing));
   setShowSetlist(Boolean(ui.showSetlist));setShowTools(Boolean(ui.showTools));
   initialized.current=true;
  }
  return () => { resumeAllowed.current=false;controller.abort(); };
 },[resumeKey,userId,id]);

 const request=useCallback(async(body,knownVersion)=>{
  const signal=lifetime.current.signal;
  const {data:{session},error}=await withDeadline(supabase.auth.getSession(),READ_TIMEOUT);
  signal.throwIfAborted();
  if(error)throw error;
  if(session?.user?.id!==userId)throw Object.assign(Error('Sua sessão expirou. Entre novamente.'),{status:401});
  const suffix=knownVersion===undefined?'':'?knownVersion='+encodeURIComponent(knownVersion);
  // Comando com opId também tem prazo: se a resposta se perder, repetir é seguro.
  const read=body&&!body.opId?null:new AbortController();
  const abort=()=>read?.abort();
  if(read)signal.addEventListener('abort',abort,{once:true});
  const timeout=read?setTimeout(abort,READ_TIMEOUT):null;
  try{
   const r=await fetch('/api/membro/live/'+encodeURIComponent(id)+suffix,{
    cache:'no-store',signal:read?.signal||signal,method:body?'POST':'GET',
    headers:{Authorization:'Bearer '+session.access_token,...(body?{'Content-Type':'application/json'}:{})},
    ...(body?{body:JSON.stringify(body)}:{}),
   });
   signal.throwIfAborted();
   const j=await r.json().catch(()=>({}));
   signal.throwIfAborted();
   // Só a leitura recusada é perda de acesso; uma ação recusada não apaga o palco guardado.
   if(!r.ok||!j.ok)throw Object.assign(Error(j.error||'Falha na conexão.'),{status:r.status,denied:!body&&isDenied(r.status,j)});
   return j;
  }finally{
   if(read){clearTimeout(timeout);signal.removeEventListener('abort',abort);}
  }
 },[id,userId]);

 const fail=useCallback(error=>{
  if(lifetime.current?.signal.aborted)return;
  failures.current++;
  setConnected(false);
  setErr(error.message || 'Falha na conexão.');
  if(isAccessDenied(error)){
   if(error.denied){queue.current=[];setWaiting(0);savedJson.current='';void liveOffline.remove(userId,id);}
   resumeAllowed.current=false;
   clearLiveResume(resumeKey+':');
   clearLiveCheckpoint();
   confirmed.current=null;
   setData(null);
   setLocalTrack(null);setFollow(true);setPreparing(false);setFocusReader(false);
   setBrowser(null);setPlayerOpen(false);setEditing(false);setDraft('');
   setAdding(false);setTitle('');setArtist('');setMoment('');setConfirm('');
   setPendingTrack(null);setShowTools(false);setShowSetlist(false);setScrolling(false);
   initialized.current=false;
   if(playerRef.current.eventId===id)playerRef.current.close();
  }
 },[id,userId,resumeKey]);

 const accept=useCallback((j,{stored=false,offset,validAt:at}={})=>{
  // Só resposta do servidor renova a validade de 48 h; cópia guardada traz a data em que foi confirmada.
  if(!stored)validAt.current=Date.now();else if(at)validAt.current=at;else if(!validAt.current)validAt.current=Date.now();
  const serverTime=Date.parse(j.serverNow);
  if(offset!==undefined)clock.current=offset;
  else if(Number.isFinite(serverTime)&&!stored)clock.current=serverTime-Date.now();
  if(offset===undefined){setConnected(true);setErr('');}
  if(!stored)failures.current=0;
  if(j.unchanged){
   if(!stored)void liveOffline.touch(userId,id);
   const previous=confirmed.current;
   if(previous&&(previous.canControl!==j.canControl||previous.role!==j.role)){
    confirmed.current={...previous,canControl:j.canControl,role:j.role,authorizedSourceEnabled:j.canControl&&previous.authorizedSourceEnabled};
    setData(overlay(confirmed.current,queue.current));
    if(!j.canControl){setEditing(false);setAdding(false);setConfirm('');setPreparing(false);}
    lastFull.current=0;
   }
   return;
  }

  const previous=confirmed.current;
  const byId=new Map((previous?.session?.tracks||[]).map(t=>[t.id,t]));
  const next=j.compact?{...previous,session:{...j.session,tracks:j.session.tracks.map(t=>({...t,...(byId.get(t.id)||{})}))},persisted:j.persisted,serverNow:j.serverNow}:j;
  const changed=!previous||JSON.stringify({...previous,serverNow:null})!==JSON.stringify({...next,serverNow:null});
  if(!j.compact&&!stored)lastFull.current=Date.now();
  resumeAllowed.current=true;
  confirmed.current=next;
  if(changed)setData(overlay(next,queue.current));
  // Guarda no aparelho, em silêncio, o que acabou de ser lido do servidor.
  if(!stored){const raw=JSON.stringify({...next,serverNow:null});if(raw!==savedJson.current){savedJson.current=raw;const full={...next,compact:undefined};void liveOffline.save(userId,id,full,clock.current).then(ok=>{if(!ok&&savedJson.current===raw)savedJson.current='';});}}
  if(!initialized.current){initialized.current=true;setTab(/voz|cant|vocal|lider|líder/i.test(next.role)?'lyrics':'chords');}
 },[id,userId]);

 // Entrada quente: se o portal já pré-leu este Live (memória, mesma conta), o primeiro quadro já é o palco, sem a abertura.
 // A leitura seguinte confere a versão no servidor como sempre.
 useLayoutEffect(()=>{const seed=takeLiveSeed(userId,id);if(seed&&!confirmed.current)accept(seed,{stored:true});},[userId,id,accept]);
 // Entrada fria ou sem rede: o que ficou guardado aparece primeiro; o servidor confere em seguida e tem a palavra final.
 useEffect(()=>{
  let alive=true;
  void (async()=>{
   await liveOffline.expireOld(userId);
   const [pack,saved,note]=await Promise.all([liveOffline.read(userId,id),liveOffline.queue(userId,id),liveOffline.peekRejected(userId,id)]);
   if(!alive)return;
   // Recusa anotada (com o Live fechado ou numa montagem anterior): aparece agora e fica até a pessoa dispensar.
   if(note)setRejected(r=>({count:Math.max(r?.count||0,note.count),reason:note.reason||r?.reason||'',reconciled:false}));
   if(saved.length){queue.current=saved.reduce(enqueue,[]).concat(queue.current.filter(q=>!saved.some(o=>o.opId===q.opId)));setWaiting(queue.current.length);}
   if(pack&&!confirmed.current)accept(pack.json,{stored:true,offset:pack.offset,validAt:pack.savedAt});
   else if(saved.length&&confirmed.current)setData(overlay(confirmed.current,queue.current));
  })();
  return()=>{alive=false;};
 },[userId,id,accept]);
 // Sem confirmação do servidor por mais de 48 h, a cópia não aparece mais, nem com a tela aberta; renovar pede conexão.
 useEffect(()=>{
  const check=()=>{if(validAt.current&&Date.now()-validAt.current>PACK_MAX_AGE_MS){validAt.current=0;confirmed.current=null;setData(null);setErr('A cópia guardada venceu. Conecte-se para renovar.');}};
  const t=setInterval(check,60000);document.addEventListener('visibilitychange',check);check();
  return()=>{clearInterval(t);document.removeEventListener('visibilitychange',check);};
 },[]);
 const remember=useCallback(op=>{
  queue.current=enqueue(queue.current,op);setWaiting(queue.current.length);
  if(confirmed.current)setData(overlay(confirmed.current,queue.current));
  void liveOffline.push(userId,id,op);
 },[userId,id]);
 // Envia o que foi feito sem rede. Quem não conseguiu gravar no disco envia da memória.
 const flushQueue=useCallback(async()=>{
  const sent=(op,result)=>{queue.current=queue.current.filter(q=>q.opId!==op.opId);setWaiting(queue.current.length);if(result)accept(result);};
  const send=op=>request(op);
  try{
   // Ação recusada pelo servidor (deixou de ser líder, música apagada, roteiro mudou): sai da conta de pendentes, a tela
   // volta ao que o servidor tem e o aviso diz que não valeu. Nunca é reenviada.
   const dropped=(op,e)=>{
    queue.current=queue.current.filter(q=>q.opId!==op.opId);setWaiting(queue.current.length);
    if(confirmed.current)setData(overlay(confirmed.current,queue.current));
    setRejected(r=>({count:(r?.count||0)+1,reason:refusalReason(e)||r?.reason||'',reconciled:false}));
    void liveOffline.noteRejected(userId,id,refusalReason(e)); // sobrevive se a tela montar de novo
   };
   await liveOffline.flush(userId,id,send,sent,dropped);
   for(const op of [...queue.current]){
    let r;try{r=await send({...op,queued:true});}catch(e){if(!e.denied&&[400,403,404,409].includes(e.status)){void liveOffline.drop(userId,id,op.opId);dropped(op,e);continue;}throw e;}
    void liveOffline.drop(userId,id,op.opId);sent(op,r);
    // O servidor ignorou por conflito (outro líder mudou depois, Live já encerrado, passou de 30 dias): avisa, não reenvia.
    if(r?.ignored)dropped(op,{ignored:r.ignored});
   }
  }catch(e){
   if(!e.denied)throw e;
   queue.current=[];setWaiting(0);if(confirmed.current)setData(confirmed.current);
  }
 },[userId,id,request,accept]);
 const refresh=useCallback(async({force=false}={})=>{
  if(!routeActive||inflight.current||mutating.current||document.visibilityState==='hidden')return;
  const wait=failures.current?RETRY_STEPS[Math.min(failures.current,RETRY_STEPS.length)-1]:POLL_INTERVAL;
  if(!force&&Date.now()-lastRefresh.current<wait)return;
  inflight.current=true;
  lastRefresh.current=Date.now();
  const seq=generation.current;
  const knownVersion=Date.now()-lastFull.current<FULL_REFRESH_INTERVAL
   ? confirmed.current?.session?.version : undefined;
  try{
   // Pendentes bloqueadas (sem confirmação do servidor há mais de 48 h): primeiro a leitura autenticada deste evento.
   // Recusa cai em fail() e apaga tudo; falha passageira não envia nada; aceita, renova a cópia e então envia.
   if(queue.current.length&&(!validAt.current||Date.now()-validAt.current>PACK_MAX_AGE_MS)){const v=await request();if(seq!==generation.current)return;accept(v);}
   if(queue.current.length)await flushQueue();const j=await request(undefined,knownVersion);if(seq===generation.current){accept(j);setRejected(r=>r&&!r.reconciled?{...r,reconciled:true}:r);
    // a sincronização de fundo pode anotar uma recusa depois que esta tela abriu: confere de novo depois do servidor
    const note=await liveOffline.peekRejected(userId,id);if(note&&seq===generation.current)setRejected(r=>({count:Math.max(r?.count||0,note.count),reason:note.reason||r?.reason||'',reconciled:true}));}}
  catch(e){if(seq===generation.current)fail(e);}
  finally{inflight.current=false;}
 },[routeActive,request,accept,fail,flushQueue]);
 useEffect(()=>{
  if(!routeActive)return;
  void refresh();
  const foreground=()=>void refresh();
  const reconnect=()=>void refresh({force:true});
  const offline=()=>setConnected(false);
  const timer=setInterval(foreground,POLL_INTERVAL);
  document.addEventListener('visibilitychange',foreground);
  window.addEventListener('pageshow',foreground);
  window.addEventListener('online',reconnect);
  window.addEventListener('offline',offline);
  return()=>{
   clearInterval(timer);
   document.removeEventListener('visibilitychange',foreground);
   window.removeEventListener('pageshow',foreground);
   window.removeEventListener('online',reconnect);
   window.removeEventListener('offline',offline);
  };
 },[routeActive,refresh]);
 useEffect(()=>{
  if(data&&resumeAllowed.current)writeLiveResume(resumeKey+':ui',{tab,follow,localTrack,font,focusReader,browser,preparing,showSetlist,showTools});
 },[resumeKey,data,tab,follow,localTrack,font,focusReader,browser,preparing,showSetlist,showTools]);
 useEffect(()=>{
  if(!routeActive||!isMemberStandalone())return;
  const save=()=>{if(resumeAllowed.current)saveLiveCheckpoint(userId,id);};
  const onVisibility=()=>{if(document.visibilityState==='hidden')save();};
  document.addEventListener('visibilitychange',onVisibility);
  window.addEventListener('pagehide',save);
  return()=>{
   document.removeEventListener('visibilitychange',onVisibility);
   window.removeEventListener('pagehide',save);
  };
 },[routeActive,userId,id]);
 useEffect(()=>{
  if(!routeActive||!scrolling)return;
  const timer=setInterval(()=>{if(document.visibilityState==='visible')readRef.current?.scrollBy(0,1);},45);
  return()=>clearInterval(timer);
 },[scrolling,routeActive]);
 useEffect(()=>{
  if(!routeActive)return;
  let active=true,pending=false;
  const keep=async()=>{
   if(pending||!navigator.wakeLock||document.visibilityState!=='visible'||(wake.current&&!wake.current.released))return;
   pending=true;
   try{
    const lock=await navigator.wakeLock.request('screen');
    if(active)wake.current=lock;else await lock.release();
   }catch{}finally{pending=false;}
  };
  void keep();
  document.addEventListener('visibilitychange',keep);
  return()=>{
   active=false;document.removeEventListener('visibilitychange',keep);
   const lock=wake.current;wake.current=null;
   void lock?.release().catch(()=>{});
  };
 },[routeActive]);
 const command=async(action,extra={})=>{
  if(!routeActive||!data||mutating.current)return false;
  const queueable=QUEUEABLE.includes(action);
  if(!connected&&!queueable)return false;
  const op=queueable?makeOp(action,{...extra,...(action==='add'?{afterId:data.session.current_track_id}:{})},Date.now()+clock.current):null;
  mutating.current=true;generation.current++;setBusy(true);
  try{
   let result=null;
   if(connected&&!queue.current.length){
    try{result=await request({version:confirmed.current.session.version,...(op||{action,...extra})});accept(result);}
    catch(e){if(!op||e.status)throw e;failures.current++;setConnected(false);setErr(e.message);}
   }
   if(!result){if(!op)return false;remember(op);result=overlay(confirmed.current,queue.current);}
   if(action==='start'){setFollow(true);setLocalTrack(null);setPendingTrack(null);setBrowser(null);setPreparing(false);setEditing(false);setScrolling(false);const first=result.session.tracks[0];if(first&&resumeKey){try{sessionStorage.removeItem(resumeKey+':scroll:'+first.id+':'+tab);sessionStorage.removeItem(resumeKey+':focus:'+first.id+':'+tab);}catch{}}readRef.current?.scrollTo(0,0);readerCardRef.current?.scrollIntoView({block:'start'});}
   return true;}
  catch(e){fail(e);return false;}
  finally{mutating.current=false;setBusy(false);}
 };
 const s=data?.session,tracks=s?.tracks||[],track=tracks.find(t=>t.id===(follow?(pendingTrack||s?.current_track_id):localTrack))||tracks[0],idx=tracks.findIndex(t=>t.id===track?.id);
 const material=track?data?.materials?.[songKey(track)]?.[tab]||'':'';
 const locked=!data?.canControl||s?.status==='finished'||busy;
 const {delay}=timing(s);
 const selectTrack=async(t)=>{
  if(!t||(!selecting.current&&mutating.current))return;
  desired.current=t.id;setPendingTrack(t.id);setEditing(false);
  if(selecting.current)return;
  if(!connected||queue.current.length){
   desired.current=null;setPendingTrack(null);
   if(t.id!==s.current_track_id)remember(makeOp('select',{trackId:t.id},Date.now()+clock.current));
   return;
  }
  selecting.current=true;mutating.current=true;generation.current++;setBusy(true);
  const seq=++selectionGeneration.current;
  try{
   while(desired.current&&seq===selectionGeneration.current){
    const target=desired.current,base=confirmed.current?.session;
    if(!base)break;
    if(target!==base.current_track_id){
     const op=makeOp('select',{trackId:target},Date.now()+clock.current);
     try{const result=await request({...op,version:base.version,compact:true});accept(result);}
     catch(e){if(e.status)throw e;failures.current++;setConnected(false);setErr(e.message);const last=desired.current||target;remember(last===target?op:makeOp('select',{trackId:last},Date.now()+clock.current));desired.current=null;}
    }
    if(desired.current===target)desired.current=null;
   }
  }catch(e){fail(e);}
  finally{desired.current=null;setPendingTrack(null);selecting.current=false;mutating.current=false;setBusy(false);}
 };
 const choose=async(t)=>{if(!t)return;if(data.canControl&&follow&&s.status!=='finished'){await selectTrack(t);}else{setFollow(false);setLocalTrack(t.id);}setEditing(false);};
 const navigate=dir=>{const base=follow&&desired.current?tracks.findIndex(t=>t.id===desired.current):idx;return choose(tracks[base+dir]);};
 const canNext=idx>=0&&idx<tracks.length-1&&(!busy||selecting.current);
 const expandReader=()=>{setScrolling(false);setFocusReader(true);};
 const browserItems=browser?tracks.map(t=>({...t,subtitle:t.moment})):[];
 const livePlayer=player.currentTrack?.liveEventId===id;
 const liveRelogio=useCallback(()=>{const r=motorAtual.ref;return{t:r?.getCurrentTime?.()||0,d:r?.getDuration?.()||0};},[]);
 // faixa do Instagram: o motor de vídeo para; quem toca é o quadro oficial
 const semYoutube=!!player.currentTrack&&faixaDoPlayer(player.currentTrack).prov!=='youtube';
 useEffect(()=>{if(semYoutube&&player.isPlaying)playerActions.pause();},[semYoutube,player.isPlaying,playerActions]);
 const openReference=t=>{
  const url=trackReference(t);if(!url)return;
  const videoId=extractYoutubeId(url);
  // player único: YouTube pelo motor oficial e Instagram pela incorporação oficial; outros links abrem no navegador
  if(!/^[\w-]{11}$/.test(videoId||'')&&!instagramEmbed(url)){window.open(url,'_blank','noopener,noreferrer');return;}
  const playlist=tracks.flatMap(row=>{
   const link=trackReference(row),vid=extractYoutubeId(link);
   const yt=/^[\w-]{11}$/.test(vid||'');
   return link&&(yt||instagramEmbed(link))?[{itemId:row.id,title:row.title,subtitle:row.moment,notes:row.notes,url:link,videoId:yt?vid:'',liveEventId:id,eventTitle:data?.event?.title}]:[];
  });
  const index=playlist.findIndex(row=>row.itemId===t.id);
  if(index<0)return;
  if(livePlayer&&player.currentTrack?.itemId===t.id&&player.videoId===videoId){if(!player.isPlaying)playerActions.play();}
  else playerActions.replacePlaylist(playlist,{autoplay:true,startIndex:index});
  setPlayerOpen(false);
 };
 const goFirst=()=>{if(tracks[0]){choose(tracks[0]);readRef.current?.scrollTo(0,0);}};
 const hasData=Boolean(data);
 const scrollKey=resumeKey&&track?resumeKey+':scroll:'+track.id+':'+tab:'';
 const instructions=Object.entries({general_notes:'Orientações gerais da noiva',ante_room_notes:'Antessala',reception_notes:'Receptivo',exit_notes:'Saída',desired_songs:'Músicas desejadas'}).filter(([k])=>data?.instructions?.[k]?.trim());
 const browserIndex=browser?browserItems.findIndex(t=>t.id===browser.trackId):-1;
 const openBrowser=()=>{if(track&&tab!=='notes'){setScrolling(false);setBrowser({trackId:track.id,mode:tab});}};
 useLayoutEffect(()=>{setEditing(false);setScrolling(false);},[track?.id,tab]);
 useLayoutEffect(()=>{
  if(routeActive&&hasData&&readRef.current)readRef.current.scrollTo(0,scrollKey?readLiveResume(scrollKey)||0:0);
 },[routeActive,scrollKey,hasData]);
 const toggleFullscreen=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{}};
 if(!data)return <MemberAnimatedStartup live error={err} onRetry={()=>refresh({force:true})} onBack={()=>navigateMember('/membro')}/>;
 return <main className="min-h-[100dvh] bg-[#0a0810] text-[#f6f1ff] pb-[calc(92px+env(safe-area-inset-bottom))] lg:pb-[calc(24px+env(safe-area-inset-bottom))]">
  <header className="sticky top-0 z-20 border-b border-white/10 bg-[#100c19]/95 backdrop-blur-xl">
   <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pb-2 pt-[calc(8px+env(safe-area-inset-top))] md:pb-3 md:pt-[calc(12px+env(safe-area-inset-top))]">
    <MemberLink href="/membro" aria-label="Voltar à escala" className="rounded-xl border border-white/10 p-3"><ArrowLeft size={20}/></MemberLink>
    <div className="min-w-0 flex-1"><div className="flex items-center gap-2 text-[10px] tracking-[.28em] font-bold text-violet-300"><Radio size={14}/> HARMONICS LIVE</div><h1 className="line-clamp-2 break-words text-base font-bold leading-tight md:text-lg">{data?.event.title||'Performance'}</h1></div>
    <button aria-label="Tela cheia" onClick={toggleFullscreen} className="hidden sm:inline-flex rounded-xl border border-white/10 p-3"><Maximize size={18}/></button>
    <span className={'rounded-full px-3 py-2 text-xs font-bold '+(s?.status==='live'?'bg-emerald-400/15 text-emerald-300':'bg-white/5 text-white/60')}>{s?.status==='live'?'● AO VIVO':s?.status==='finished'?'Encerrado':'Preparação'}</span>
   </div>
   {rejected&&<div className="mx-auto max-w-6xl px-4"><div role="status" aria-live="polite" aria-atomic="false" data-live-aviso className="mb-1.5 flex max-w-2xl items-start gap-2 rounded-xl border border-white/25 bg-[#1b1526] py-0.5 pl-3 pr-0.5 text-[14px] leading-[1.35] text-[#d9d0e6]">
     <CircleAlert size={18} aria-hidden="true" className="mt-[9px] shrink-0 text-[#f6f1ff]"/>
     <div className="min-w-0 flex-1 py-1.5"><p className="text-[15px] font-semibold text-[#f6f1ff]">{rejected.count===1?'Alteração não sincronizada':rejected.count+' alterações não sincronizadas'}</p><div className="flex flex-wrap items-center gap-x-3"><p>{rejected.reason?rejected.reason.charAt(0).toUpperCase()+rejected.reason.slice(1)+'.':'A ação feita sem internet não foi aceita.'}</p><p className="flex items-center gap-1.5 text-[14px] text-[#cfc5dd]">{rejected.reconciled?<><Check size={15} aria-hidden="true" className="shrink-0 text-[#f6f1ff]"/>Repertório atualizado.</>:'Conferindo o repertório…'}</p></div></div>
     <button type="button" aria-label="Dispensar aviso" onClick={()=>{setRejected(null);void liveOffline.clearRejected(userId,id);}} className="grid size-11 shrink-0 place-items-center rounded-lg text-[#f6f1ff] hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300"><X size={18} aria-hidden="true"/></button>
    </div></div>}
  </header>
  <div className="mx-auto max-w-6xl px-3 py-3 md:p-6">

   {!data?<div className="rounded-3xl bg-white/5 p-8 text-center text-white/60">{err?'Não foi possível abrir o Live.':'Carregando repertório e sessão…'}</div>:<>
   <section className="mb-2.5 overflow-hidden rounded-2xl border border-violet-400/15 bg-gradient-to-br from-[#21182f] to-[#13101c] p-2.5 md:mb-3 md:p-5">
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 md:grid-cols-[1fr_1fr_auto]">
     <div><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.17em] text-violet-300"><Clock3 size={14}/> Tempo da cerimônia</div><div className="mt-1 text-[28px] font-semibold leading-tight tracking-tight tabular-nums md:text-5xl"><LiveTimer session={s} clock={clock} active={routeActive}/></div><div className="mt-1 text-xs text-white/65">{pendingTrack?'Sincronizando música…':connected?(waiting?'Enviando o que foi feito sem conexão…':'Sincronizado com a escala'):<button type="button" onClick={()=>refresh({force:true})} title={err} className="inline-flex items-center gap-1 text-amber-200/80"><WifiOff size={12}/> {waiting?'Sem conexão · '+waiting+(waiting>1?' mudanças serão enviadas':' mudança será enviada')+' depois':'Sem conexão · guardado neste aparelho'}</button>}</div></div>
     <div className="col-span-2 row-start-2 grid grid-cols-3 gap-2 border-t border-white/5 pt-1.5 text-center md:col-span-1 md:row-start-auto md:border-0 md:pt-0"><div><div className="text-xs text-white/50">Previsto</div><div className="text-sm font-semibold tabular-nums md:mt-0.5 md:text-base">{clockLabel(s.scheduled_at)}</div></div><div><div className="text-xs text-white/50">Início real</div><div className="text-sm font-semibold tabular-nums md:mt-0.5 md:text-base">{clockLabel(s.started_at)}</div></div><div><div className="text-xs text-white/50">Atraso</div><div className="text-sm font-semibold text-amber-300 tabular-nums md:mt-0.5 md:text-base">{delay==null?'—':delay>0?'+'+delay+'m':delay===0?'0m':delay+'m'}</div></div></div>
     {data.canControl&&s.status!=='finished'&&<button disabled={locked} onClick={()=>setConfirm(s.status==='ready'?'start':'finish')} className={'col-start-2 row-start-1 md:col-start-auto md:row-start-auto flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold disabled:opacity-30 '+(s.status==='ready'?'bg-violet-600 shadow-lg shadow-violet-600/30':'border border-rose-300/30 bg-rose-400/10 text-rose-200')}>{s.status==='ready'?<><Play size={19} fill="currentColor"/> Iniciar</>:<><Square size={18}/> Finalizar</>}</button>}
    </div>
    {confirm&&<div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-black/20 p-3"><span className="flex-1 text-sm">{confirm==='start'?'Registrar o início oficial e voltar à primeira música do roteiro?':'Encerrar o cronômetro de toda a escala?'}</span><button className={pill} onClick={()=>setConfirm('')}>Cancelar</button><button disabled={locked} className="rounded-xl bg-violet-600 px-4 py-3 font-bold" onClick={async()=>{if(await command(confirm))setConfirm('');}}>Confirmar</button></div>}
   </section>
   {data.canControl&&s.status!=='live'&&<button type="button" onClick={()=>setPreparing(true)} className="mb-2.5 flex min-h-11 w-full items-center gap-2 rounded-xl border border-violet-300/20 bg-violet-500/10 px-3 py-1.5 md:mb-3 md:py-2 text-left text-violet-100"><BookOpen size={18}/><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Preparar repertório</span><span className="block text-[11px] text-violet-200/65">Conferir letras, cifras e pendências</span></span><ChevronRight size={18}/></button>}
   {instructions.length>0&&<details className="mb-2.5 rounded-xl border border-amber-300/25 bg-amber-500/10 px-3 py-2.5 md:mb-3 md:p-3"><summary className="cursor-pointer text-sm font-bold text-amber-200">Observações e orientações da noiva ({instructions.length})</summary>{instructions.map(([k,label])=><div key={k} className="mt-2"><p className="text-xs font-bold text-amber-200">{label}</p><p className="whitespace-pre-wrap break-words text-sm">{data.instructions[k]}</p></div>)}</details>}
   <div className="grid gap-3 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
    <section ref={readerCardRef} className="scroll-mt-20 overflow-hidden rounded-2xl border border-white/10 bg-[#14101e]">
     <div className="p-3.5 md:p-5"><div className="flex items-center justify-between gap-2 text-xs text-violet-300"><span className="uppercase font-bold tracking-wider">{track?.moment||'Roteiro'} · {idx+1}/{tracks.length}</span><span className="rounded-lg bg-violet-400/10 px-3 py-1.5 font-bold">{track?.key?'Tom '+track.key:'Tom —'}</span></div><div className="mt-2 flex items-start gap-2">
      <div className="min-w-0 flex-1">
       <h2 className="break-words text-[22px] font-bold tracking-tight md:text-3xl">{track?.title||'Sem músicas'}</h2>
       <p className="mt-0.5 text-sm text-white/65">{track?.artist||data.role}</p>
      </div>
      {trackReference(track)&&<button type="button" onClick={()=>openReference(track)} aria-label="Vídeo de referência" title="Vídeo de referência" className={iconButton+' gap-2 text-violet-200 sm:w-auto sm:px-3'}><Play size={16}/><span className="hidden sm:inline">Referência</span></button>}
     </div>
     {track?.notes&&<div className="mt-2 rounded-xl border border-amber-300/25 bg-amber-400/10 px-2.5 py-2 md:p-3 text-sm text-amber-100"><p className="text-xs font-bold uppercase text-amber-200">Observação da noiva</p><p className="mt-1 whitespace-pre-wrap break-words">{track.notes}</p></div>}
     <div className="mt-2 flex gap-1 rounded-xl bg-black/20 p-1 md:mt-3">{types.map(([v,l])=><button key={v} onClick={()=>setTab(v)} className={'flex-1 min-h-10 rounded-lg px-2 py-2 text-sm font-semibold '+(tab===v?'bg-violet-500/25 text-violet-100':'bg-white/5 text-white/60')}>{l}</button>)}</div>
     <div className="mt-2 flex items-center gap-1.5">
       {track&&tab!=='notes'&&<button type="button" className={iconButton+' bg-violet-500/15 text-violet-200'} disabled={editing} onClick={expandReader} aria-label="Expandir leitura" title="Expandir leitura"><Maximize size={18}/></button>}
       {track&&tab!=='notes'&&<button type="button" className={iconButton} onClick={openBrowser} aria-label={tab==='chords'?'Buscar cifra':'Buscar letra'} title={tab==='chords'?'Buscar cifra':'Buscar letra'}><Search size={18}/></button>}
       {data.canControl&&track&&<button type="button" className={iconButton} disabled={!connected||busy} onClick={()=>{setDraft(material);setEditing(true);}} aria-label="Editar material" title="Editar material"><NotebookPen size={18}/></button>}
       {track&&tab!=='notes'&&!editing&&<button type="button" className={iconButton} onClick={toggleReaderTheme} aria-label={lightReader?'Leitura escura':'Leitura clara'} title={lightReader?'Leitura escura':'Leitura clara'}>{lightReader?<Moon size={18}/>:<Sun size={18}/>}</button>}
       <button type="button" className={iconButton+' ml-auto'} aria-expanded={showTools} onClick={()=>setShowTools(x=>!x)} aria-label="Opções de leitura" title="Opções de leitura"><Type size={19}/></button>
     </div>
     {showTools&&<div className="mt-2 flex items-center gap-2 rounded-xl bg-black/20 p-2"><button className={iconButton} onClick={()=>setFont(f=>Math.max(16,f-2))} aria-label="Diminuir fonte">A−</button><button className={iconButton} onClick={()=>setFont(f=>Math.min(52,f+2))} aria-label="Aumentar fonte">A+</button><span className="text-xs text-white/50">{font}px</span><button className={pill+' ml-auto flex items-center gap-2'} onClick={()=>setScrolling(x=>!x)}>{scrolling?<Pause size={16}/>:<ArrowDownToLine size={16}/>} {scrolling?'Pausar':'Rolar'}</button></div>}
     </div>
     <div ref={readRef} tabIndex={0} role="region" aria-label="Letra e notas da música" onScroll={e=>{if(routeActive&&scrollKey)writeLiveResume(scrollKey,e.currentTarget.scrollTop);}} className={'min-h-[280px] max-h-[52dvh] overflow-y-auto overscroll-y-contain focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-violet-300 border-y border-white/10 p-4 md:p-5 '+(lightReader&&!editing&&material&&tab!=='notes'?'bg-white text-[#171717]':'bg-[#0d0b13] text-[#f5f5f5]')}>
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
  {browser&&browserIndex>=0&&<LyricsBrowserOverlay open={routeActive} items={browserItems} index={browserIndex} mode={browser.mode} storageKey="harmonics:live-music-browser" backLabel="Voltar ao Live" onReference={openReference} onIndexChange={i=>{const next=browserItems[i];if(next)setBrowser(b=>b?{...b,trackId:next.id}:null);}} onClose={()=>setBrowser(null)}/>}
  {player.currentTrack&&routeActive&&<PlayerHarmonics fixo camada="live" tema={lightReader?'claro':'escuro'} relogio={liveRelogio}
   estado={{aberto:playerOpen,mini:!playerOpen,titulo:player.currentTrack.eventTitle||data?.event?.title||'',i:player.currentTrackIndex,tocando:!!player.isPlaying,video:!player.hasUserUnlockedPlayback,faixas:(player.playlist||[]).map(t=>faixaDoPlayer(t||{}))}}
   acao={(k,i)=>{if(k==='toca')player.isPlaying?playerActions.pause():playerActions.play();else if(k==='prox')playerActions.next();else if(k==='ant')playerActions.prev();else if(k==='faixa')playerActions.setTrack(Number(i)||0);else if(k==='min')setPlayerOpen(false);else if(k==='abre')setPlayerOpen(true);else if(k==='fecha'){setPlayerOpen(false);playerActions.closeSession();}else if(k==='seek')playerActions.seek(Number(i)||0);}}/>}
 </main>;
}
