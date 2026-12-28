'use client';
import {memo,useContext,useEffect,useLayoutEffect,useMemo,useRef,useState,useCallback} from 'react';
import MemberLink, {MemberNavigation} from './MemberLink';
import LyricsBrowserOverlay from '@/components/membro/LyricsBrowserOverlay';
import LivePreparation from '@/components/membro/LivePreparation';
import FolhaLive from '@/components/membro/live/FolhaLive';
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
import {AUTO_DEFAULT,AUTO_SPEEDS,CHROME_IDLE_MS,FONT_DEFAULT,FONT_MAX,FONT_MIN,PULL_THRESHOLD,autoScrollAdvance,canHideChrome,changeDirection,clampFont,clampSpeed,edgeZone,litKey,movedExternally,parseChords,parseLyrics,positionInSection,pullProgress,railGroups,reachedEnd,readLit,readPrefs,sectionDesc,sectionKey,sectionName,speedPx,swipeDirection,tickState,toggleLit,writeLit,writePrefs} from '@/components/membro/live/letra-viva.mjs';
import './live/letra-viva.css';
import {ChevronLeft,ChevronRight,ChevronUp,ChevronDown,ChevronsDown,Plus,Minus,NotebookPen,ArrowLeft,WifiOff,Maximize,Minimize2,Clock3,Sun,Moon,Search,ListMusic,ArrowDownToLine,BookOpen,Check,X,MoreHorizontal,Video,EyeOff,SkipBack,Link2,GripVertical,FileText} from 'lucide-react';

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
// Letra viva: armazenamento do aparelho (pode faltar em modo privado), movimento reduzido e foco do teclado nos controles.
const device = () => { try { return window.localStorage; } catch { return null; } };
const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const keyboardInDock = root => { const a = document.activeElement; return !!a && !!root?.querySelector('.lv-dock')?.contains(a) && !!a.matches?.(':focus-visible'); };
const MOMENTS = ['antessala','cortejo','cerimonia','saida','outro'];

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

// Relógio da linha de estado (músico) e das confirmações: só re-renderiza a si mesmo, a cada 15 s, com o relógio do servidor.
function LvAgora({ session, clock, active, kind }) {
 const [now, setNow] = useState(Date.now);
 useEffect(() => {
  if (!active || session.status === 'finished') return;
  const tick = () => { if (document.visibilityState === 'visible') setNow(Date.now()); };
  const timer = setInterval(tick, 15000);
  document.addEventListener('visibilitychange', tick);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick); };
 }, [active, session.status]);
 const t = now + clock.current, {seconds, delay} = timing(session, t), mins = Math.floor(seconds / 60) + ' min';
 const late = Date.parse(session.scheduled_at || '') ? Math.round((t - Date.parse(session.scheduled_at)) / 60000) : 0;
 if (kind === 'ha') return 'Há ' + mins;
 if (kind === 'fim') return 'O cronômetro para em ' + mins + ' e a equipe recebe o aviso de encerramento.';
 if (kind === 'inicio') return (session.scheduled_at ? 'Início previsto ' + clockLabel(session.scheduled_at) + '. ' : '') + 'Agora são ' + clockLabel(t) + (session.scheduled_at && late > 0 ? ': a equipe verá o atraso de ' + late + ' min.' : '.');
 if (session.status === 'finished') return 'Cerimônia finalizada ' + clockLabel(session.finished_at);
 if (session.status === 'live') return 'Cerimônia há ' + mins + (delay > 0 ? ' · começou +' + delay + ' min' : '');
 return (session.scheduled_at ? 'Previsto ' + clockLabel(session.scheduled_at) + ' · ' : '') + 'agora ' + clockLabel(t);
}

// Letra: estrofes com o rótulo da seção; cada verso é um botão (tocar acende a linha; o clique é tratado no palco).
// Só renderiza de novo quando o texto ou a linha acesa mudam — nunca a cada quadro da rolagem.
const LvLetra = memo(function LvLetra({ text, lit }) {
 const blocks = useMemo(() => parseLyrics(text), [text]);
 const on = Number.isInteger(lit);
 return <div className="lv-letra" data-aceso={on ? '' : undefined}>
  {blocks.map((b, k) => <section className="lv-estrofe" key={k}>
   {b.section ? <h3 className="lv-secao">{b.section}</h3> : null}
   {b.lines.map(l => <button type="button" key={l.i} data-v={l.i} className="lv-v" data-st={on ? tickState(l.i, lit).replace('agora', 'aceso') : undefined} aria-pressed={on && l.i === lit}>{l.text}</button>)}
  </section>)}
 </div>;
});
// Cifra no estilo da Letra viva: acorde pequeno em destaque sobre a sílaba; linha só de acordes vira fichas.
const LvCifra = memo(function LvCifra({ text, tom }) {
 const lines = useMemo(() => parseChords(text), [text]);
 return <div className="lv-cf">
  {tom ? <p className="lv-cf-tom">Cifra em <b>{tom}</b></p> : null}
  {lines.map((l, k) => l.type === 'vazio' ? <span key={k} className="lv-cl lv-cl-vazio" aria-hidden="true"/>
   : l.type === 'secao' ? <h3 key={k} className="lv-secao">{l.text}</h3>
   : l.type === 'acordes' ? <p key={k} className="lv-cl lv-so">{l.chords.map((c, j) => <span key={j} className="lv-sg"><b>{c}</b><span/></span>)}</p>
   : l.type === 'inline' ? <p key={k} className="lv-cl">{l.segs.map((sg, j) => <span key={j} className="lv-sg"><b>{sg.chord}</b><span>{sg.text}</span></span>)}</p>
   : <p key={k} className="lv-cl">{l.text}</p>)}
 </div>;
});
function Tile({ icon: Icon, label, sub, pressed, onClick, disabled, ariaLabel }) {
 return <button type="button" className="lv-tile" onClick={onClick} disabled={disabled} aria-pressed={pressed === undefined ? undefined : pressed} aria-label={ariaLabel}>
  <Icon size={22} aria-hidden="true"/><b>{label}</b><small>{sub || ''}</small>
 </button>;
}

export default function MemberLive({eventId:id,userId,routeActive,prepareRequested}){
 const {state:player,actions:playerActions}=useGlobalPlayerControls();
 const navigateMember=useContext(MemberNavigation);
 const [playerOpen,setPlayerOpen]=useState(false);
 const [data,setData]=useState(null),[err,setErr]=useState(''),[connected,setConnected]=useState(false),[busy,setBusy]=useState(false);
 const [tab,setTab]=useState('lyrics'),[follow,setFollow]=useState(true),[localTrack,setLocalTrack]=useState(null),[font,setFont]=useState(FONT_DEFAULT),[editing,setEditing]=useState(false),[draft,setDraft]=useState(''),[adding,setAdding]=useState(false),[title,setTitle]=useState(''),[artist,setArtist]=useState(''),[moment,setMoment]=useState(''),[confirm,setConfirm]=useState(''),[scrolling,setScrolling]=useState(false);
 const [browser,setBrowser]=useState(null);
 const [preparing,setPreparing]=useState(false);
 // Letra viva: folha aberta, tela cheia, velocidade da rolagem, recolhimento dos controles, dica, linha acesa por música,
 // modo de reordenar e bilhete da noiva desdobrado.
 const [sheet,setSheet]=useState(''),[full,setFull]=useState(false),[speed,setSpeed]=useState(AUTO_DEFAULT),[autoHide,setAutoHide]=useState(true),[hint,setHint]=useState(false),[lit,setLit]=useState({}),[orderMode,setOrderMode]=useState(false),[openNotes,setOpenNotes]=useState({});
 const resumeKey=liveResumeKey(userId,id);
 const lastRefresh=useRef(0),lastFull=useRef(0),clock=useRef(0),resumeAllowed=useRef(false);
 useEffect(()=>{if(prepareRequested)setPreparing(true);},[prepareRequested]);
 const [pendingTrack,setPendingTrack]=useState(null);
 const confirmed=useRef(null),desired=useRef(null),selecting=useRef(false),selectionGeneration=useRef(0);
 const [lightReader,setLightReader]=useState(false);
 useEffect(()=>{try{setLightReader(localStorage.getItem('harmonics:live-reader-theme')==='light');}catch{}},[]);
 const toggleReaderTheme=()=>setLightReader(v=>{try{localStorage.setItem('harmonics:live-reader-theme',v?'dark':'light');}catch{}return !v;});
 const inflight=useRef(false),mutating=useRef(false),generation=useRef(0),initialized=useRef(false),wake=useRef(null);
 const failures=useRef(0),queue=useRef([]),savedJson=useRef('');
 const prefs=useRef(null);
 const [waiting,setWaiting]=useState(0);
 // A fila guardada no aparelho ainda não foi lida: até lá não se afirma "Sincronizado" (pode haver mudança por enviar).
 const [filaLida,setFilaLida]=useState(false);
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
  // Preferências do músico (por conta, no aparelho): fonte, velocidade da rolagem, aba, recolhimento e dica.
  const p=readPrefs(device(),userId);prefs.current=p;
  setSpeed(p.speed);setAutoHide(p.autoHide);setHint(p.hint);setLit(readLit(device(),userId,id));
  // Older releases stored the private response. Restoration now keeps only UI
  // preferences and positions; the ceremony itself lives encrypted in live-offline.mjs.
  try { sessionStorage.removeItem(resumeKey + ':data'); } catch {}
  if(ui){
   setTab(types.some(([kind])=>kind===ui.tab)?ui.tab:'lyrics');
   setFollow(ui.follow!==false);setLocalTrack(ui.localTrack||null);
   setFont(clampFont(ui.font||p.font||FONT_DEFAULT));setFull(Boolean(ui.focusReader));
   setBrowser(ui.browser||null);setPreparing(Boolean(ui.preparing));
   setSheet(ui.showSetlist?'roteiro':ui.showTools?'mais':'');
   initialized.current=true;
  }else if(p.font)setFont(p.font);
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
   if(error.denied){queue.current=[];setWaiting(0);savedJson.current='';void liveOffline.remove(userId,id);try{device()?.removeItem(litKey(userId,id));}catch{}setLit({});}
   resumeAllowed.current=false;
   clearLiveResume(resumeKey+':');
   clearLiveCheckpoint();
   confirmed.current=null;
   setData(null);
   setLocalTrack(null);setFollow(true);setPreparing(false);setFull(false);
   setBrowser(null);setPlayerOpen(false);setEditing(false);setDraft('');
   setAdding(false);setTitle('');setArtist('');setMoment('');setConfirm('');
   setPendingTrack(null);setSheet('');setOrderMode(false);setScrolling(false);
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
    if(!j.canControl){setEditing(false);setAdding(false);setConfirm('');setPreparing(false);setOrderMode(false);}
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
  // Abertura por função (voz → Letra, instrumento → Cifra), a menos que o músico já tenha escolhido a sua aba.
  if(!initialized.current){initialized.current=true;setTab(prefs.current?.tab||(/voz|cant|vocal|lider|líder/i.test(next.role)?'lyrics':'chords'));}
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
  })().catch(()=>{}).finally(()=>{if(alive)setFilaLida(true);});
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
  if(data&&resumeAllowed.current)writeLiveResume(resumeKey+':ui',{tab,follow,localTrack,font,focusReader:full,browser,preparing,showSetlist:sheet==='roteiro',showTools:sheet==='mais'});
 },[resumeKey,data,tab,follow,localTrack,font,full,browser,preparing,sheet]);

 const s=data?.session,tracks=s?.tracks||[],track=tracks.find(t=>t.id===(follow?(pendingTrack||s?.current_track_id):localTrack))||tracks[0],idx=tracks.findIndex(t=>t.id===track?.id);
 const hasData=Boolean(data);
 const scrollKey=resumeKey&&track?resumeKey+':scroll:'+track.id+':'+tab:'';
 const rootRef=useRef(null);

 // Posição da leitura por música e aba (a página rola; a chave é a mesma de antes). Grava o último valor visto, com folga,
 // e na hora de esconder o app. Só enquanto o Live é a rota ativa e está à vista.
 useEffect(()=>{
  if(!routeActive||!scrollKey)return;
  let timer=0,y=null;
  const flush=()=>{clearTimeout(timer);timer=0;if(y!=null){writeLiveResume(scrollKey,y);y=null;}};
  const onScroll=()=>{const root=rootRef.current;if(!root||root.closest('[hidden]'))return;y=Math.round(window.scrollY);if(!timer)timer=setTimeout(flush,160);};
  const onHidden=()=>{if(document.visibilityState==='hidden')flush();};
  window.addEventListener('scroll',onScroll,{passive:true});
  document.addEventListener('visibilitychange',onHidden);
  window.addEventListener('pagehide',flush);
  return()=>{flush();window.removeEventListener('scroll',onScroll);document.removeEventListener('visibilitychange',onHidden);window.removeEventListener('pagehide',flush);};
 },[routeActive,scrollKey]);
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

 // Anúncios para leitor de tela (troca de música, rolagem, tela cheia).
 const liveRef=useRef(null);
 const say=useCallback(text=>{const el=liveRef.current;if(!el)return;el.textContent='';setTimeout(()=>{if(liveRef.current)liveRef.current.textContent=text;},40);},[]);

 // Rolagem automática contínua: requestAnimationFrame com posição fracionária; o laço só existe enquanto está ligada.
 // Dedo, roda ou teclado pausam durante o gesto; ao soltar (e a inércia parar) continua da nova posição, na mesma velocidade.
 useEffect(()=>{
  if(!routeActive||!scrolling)return;
  const px=speedPx(speed);
  let raf=0,last=0,target=window.scrollY,written=target,hold=false,touching=false,idle=0;
  const stop=()=>{cancelAnimationFrame(raf);raf=0;};
  const frame=t=>{
   raf=0;
   const y=window.scrollY;
   if(movedExternally(y,written))target=y;
   const dt=last?t-last:0;last=t;
   target=autoScrollAdvance(target,dt,px);
   const max=document.documentElement.scrollHeight-window.innerHeight;
   if(reachedEnd(target,max)){window.scrollTo(0,max);setScrolling(false);say('Fim da música: rolagem automática parada.');return;}
   window.scrollTo(0,target);written=window.scrollY;
   raf=requestAnimationFrame(frame);
  };
  const start=()=>{if(raf||hold)return;last=0;target=written=window.scrollY;raf=requestAnimationFrame(frame);};
  const pause=()=>{hold=true;stop();clearTimeout(idle);idle=0;};
  const release=ms=>{clearTimeout(idle);idle=setTimeout(()=>{idle=0;hold=false;start();},ms);};
  const outside=e=>!!e.target?.closest?.('.lv-dock,.lv-folha,#am-mb,#am-ply');
  const onDown=e=>{if(!outside(e))pause();};
  const onUp=()=>{if(hold&&!touching)release(260);};
  const onTouchStart=e=>{if(outside(e))return;touching=true;pause();};
  const onTouchEnd=()=>{touching=false;if(hold)release(260);};
  const onWheel=()=>{pause();release(420);};
  const onScroll=()=>{if(hold&&idle)release(260);};
  const onKey=e=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key)&&!e.target?.closest?.('input,textarea,select,[role=tablist],.lv-folha')){pause();release(420);}};
  window.addEventListener('pointerdown',onDown,{passive:true});
  window.addEventListener('pointerup',onUp,{passive:true});
  window.addEventListener('pointercancel',onUp,{passive:true});
  window.addEventListener('touchstart',onTouchStart,{passive:true});
  window.addEventListener('touchend',onTouchEnd,{passive:true});
  window.addEventListener('touchcancel',onTouchEnd,{passive:true});
  window.addEventListener('wheel',onWheel,{passive:true});
  window.addEventListener('scroll',onScroll,{passive:true});
  window.addEventListener('keydown',onKey);
  start();
  return()=>{
   stop();clearTimeout(idle);
   window.removeEventListener('pointerdown',onDown);window.removeEventListener('pointerup',onUp);window.removeEventListener('pointercancel',onUp);
   window.removeEventListener('touchstart',onTouchStart);window.removeEventListener('touchend',onTouchEnd);window.removeEventListener('touchcancel',onTouchEnd);
   window.removeEventListener('wheel',onWheel);window.removeEventListener('scroll',onScroll);window.removeEventListener('keydown',onKey);
  };
 },[scrolling,routeActive,speed,say]);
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
   if(action==='start'){setFollow(true);setLocalTrack(null);setPendingTrack(null);setBrowser(null);setPreparing(false);setEditing(false);setScrolling(false);setSheet('');const first=result.session.tracks[0];if(first&&resumeKey){try{sessionStorage.removeItem(resumeKey+':scroll:'+first.id+':'+tab);sessionStorage.removeItem(resumeKey+':focus:'+first.id+':'+tab);}catch{}}window.scrollTo(0,0);}
   return true;}
  catch(e){fail(e);return false;}
  finally{mutating.current=false;setBusy(false);}
 };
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
 // Líder no modo seguir muda a música de todos; qualquer outro navega sozinho ("Navegação livre").
 const choose=async(t)=>{if(!t)return;if(data.canControl&&follow&&s.status!=='finished'){await selectTrack(t);}else{setFollow(false);setLocalTrack(t.id);}setEditing(false);};
 const navigate=dir=>{const base=follow&&desired.current?tracks.findIndex(t=>t.id===desired.current):idx;return choose(tracks[base+dir]);};
 const canNext=idx>=0&&idx<tracks.length-1&&(!busy||selecting.current);
 const canPrev=idx>0&&(!busy||selecting.current);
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
 // Primeira música: volta ao topo da leitura (a posição guardada dela é zerada antes da troca).
 const goFirst=()=>{const first=tracks[0];if(!first)return;if(resumeKey)writeLiveResume(resumeKey+':scroll:'+first.id+':'+tab,0);choose(first);if(first.id===track?.id)window.scrollTo(0,0);};
 const instructions=Object.entries({general_notes:'Gerais',ante_room_notes:'Antessala',reception_notes:'Receptivo',exit_notes:'Saída',desired_songs:'Músicas desejadas'}).filter(([k])=>data?.instructions?.[k]?.trim());
 const browserIndex=browser?browserItems.findIndex(t=>t.id===browser.trackId):-1;
 const openBrowser=()=>{if(track&&tab!=='notes'){setScrolling(false);setSheet('');setBrowser({trackId:track.id,mode:tab});}};
 useLayoutEffect(()=>{setEditing(false);setScrolling(false);},[track?.id,tab]);
 // Âncora de leitura: o verso que está logo abaixo do topo fixo. Quando o aviso de rede aparece ou some (o topo muda de altura),
 // a página compensa para o verso ficar no mesmo lugar da tela. O Chromium já faz isso sozinho; o Safari/iPhone não.
 // Lendo a letra (rolou além do início): o topo preso fica compacto; volta inteiro só no começo da página.
 const [rolado,setRolado]=useState(false);
 useEffect(()=>{const f=()=>{const y=window.scrollY;setRolado(r=>r?y>2:y>120);};f();window.addEventListener('scroll',f,{passive:true});return()=>window.removeEventListener('scroll',f);},[]);
 const ancora=useRef(null);
 useEffect(()=>{let raf=0;const medir=()=>{raf=0;const topo=document.querySelector('.lv-root .lv-topo');const lim=topo?topo.getBoundingClientRect().bottom:0;for(const v of document.querySelectorAll('.lv-root .lv-pagina .lv-v, .lv-root .lv-pagina .lv-cl')){const t=v.getBoundingClientRect().top;if(t>=lim){ancora.current={v,t};return;}}ancora.current=null;};const on=()=>{if(!raf)raf=requestAnimationFrame(medir);};window.addEventListener('scroll',on,{passive:true});window.addEventListener('resize',on);medir();return()=>{window.removeEventListener('scroll',on);window.removeEventListener('resize',on);if(raf)cancelAnimationFrame(raf);};},[track?.id,tab]);
 useLayoutEffect(()=>{const a=ancora.current;if(!a||!a.v.isConnected)return;const d=a.v.getBoundingClientRect().top-a.t;if(Math.abs(d)>=1)window.scrollBy(0,d);a.t=a.v.getBoundingClientRect().top;},[connected,rolado]);
 useLayoutEffect(()=>{
  if(routeActive&&hasData&&scrollKey)window.scrollTo(0,readLiveResume(scrollKey)||0);
 },[routeActive,scrollKey,hasData]);

 /* ---------- controles que somem (sem re-renderizar: só o atributo data-chrome na raiz) ---------- */
 const chromeTimer=useRef(0),chromeRules=useRef({}),swallowTap=useRef(false);
 const setChrome=useCallback(on=>{const el=rootRef.current;if(!el)return;if(on)el.removeAttribute('data-chrome');else el.setAttribute('data-chrome','off');},[]);
 const scheduleHide=useCallback(()=>{
  clearTimeout(chromeTimer.current);chromeTimer.current=0;
  if(!canHideChrome(chromeRules.current))return;
  const tick=()=>{
   if(!canHideChrome(chromeRules.current))return;
   if(keyboardInDock(rootRef.current)){chromeTimer.current=setTimeout(tick,CHROME_IDLE_MS);return;}
   setChrome(false);
  };
  chromeTimer.current=setTimeout(tick,CHROME_IDLE_MS);
 },[setChrome]);
 const showChrome=useCallback(()=>{setChrome(true);scheduleHide();},[setChrome,scheduleHide]);
 const hideChromeNow=useCallback(()=>{clearTimeout(chromeTimer.current);chromeTimer.current=0;if(canHideChrome({...chromeRules.current,manual:true}))setChrome(false);},[setChrome]);
 const sheetOpen=Boolean(sheet||confirm||editing||adding);
 const overlayOpen=Boolean(preparing||browser||playerOpen);
 useLayoutEffect(()=>{
  chromeRules.current={autoHide,sheetOpen,refusalUnread:Boolean(rejected),overlay:overlayOpen||!routeActive};
  if(!canHideChrome(chromeRules.current)){clearTimeout(chromeTimer.current);chromeTimer.current=0;setChrome(true);}
  else scheduleHide();
 },[autoHide,sheetOpen,rejected,overlayOpen,routeActive,hasData,setChrome,scheduleHide]);
 useEffect(()=>{
  if(!routeActive||!hasData)return;
  let lastMove=0;
  const onMove=e=>{if(e.pointerType!=='mouse')return;const now=Date.now();if(now-lastMove<250)return;lastMove=now;showChrome();};
  const onKey=()=>showChrome();
  window.addEventListener('pointermove',onMove,{passive:true});
  window.addEventListener('keydown',onKey);
  return()=>{window.removeEventListener('pointermove',onMove);window.removeEventListener('keydown',onKey);clearTimeout(chromeTimer.current);chromeTimer.current=0;};
 },[routeActive,hasData,showChrome]);

 /* ---------- tela cheia (leitura imersiva; a nativa entra junto onde o navegador deixa) ---------- */
 const nativeFull=useRef(false);
 const enterFull=useCallback(()=>{
  setFull(true);setSheet('');say('Tela cheia. Esc ou o botão Sair da tela cheia volta.');
  try{const el=document.documentElement;if(!document.fullscreenElement&&el.requestFullscreen){nativeFull.current=true;el.requestFullscreen().catch(()=>{nativeFull.current=false;});}}catch{nativeFull.current=false;}
  setTimeout(hideChromeNow,60);
 },[say,hideChromeNow]);
 const exitFull=useCallback(()=>{
  setFull(false);say('Tela cheia desligada.');
  if(nativeFull.current){nativeFull.current=false;if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});}
  showChrome();
 },[say,showChrome]);
 useEffect(()=>{
  const on=()=>{if(!document.fullscreenElement&&nativeFull.current){nativeFull.current=false;setFull(false);}};
  document.addEventListener('fullscreenchange',on);
  return()=>document.removeEventListener('fullscreenchange',on);
 },[]);
 useEffect(()=>{if(!routeActive&&nativeFull.current){nativeFull.current=false;if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});}},[routeActive]);

 /* ---------- troca de música: direção visível (≤ 300 ms, cortada com movimento reduzido) e anúncio ---------- */
 const pageRef=useRef(null),titleRef=useRef(null),shown=useRef({id:null,idx:-1});
 useLayoutEffect(()=>{
  const prev=shown.current,curId=track?.id||null;
  if(curId===prev.id){prev.idx=idx;return;}
  shown.current={id:curId,idx};
  if(!prev.id||!curId)return;
  const dir=changeDirection(prev.idx,idx);
  for(const el of [pageRef.current,titleRef.current]){
   if(!el)continue;
   el.classList.remove('lv-in1','lv-in-1');
   if(dir&&!reducedMotion()){void el.offsetWidth;el.classList.add(dir>0?'lv-in1':'lv-in-1');}
  }
  say('Música '+(idx+1)+' de '+tracks.length+': '+track.title+(track.key?', tom '+track.key:'')+'.');
 });
 const clearAnim=e=>e.currentTarget.classList.remove('lv-in1','lv-in-1');
 // Gestos do palco (deslize, puxar para baixo): só refs, nada re-renderiza durante o gesto.
 const palcoGesture=useRef(null),swiped=useRef(0),pull=useRef(null),pullRef=useRef(null);

 /* ---------- teclado: Esc fecha a folha de cima (ou sai da tela cheia); setas trocam a música ---------- */
 const keys=useRef(null);
 useLayoutEffect(()=>{
  keys.current={
   blocked:sheetOpen||overlayOpen,
   close:()=>{
    if(preparing||browser||playerOpen)return false;
    if(confirm){setConfirm('');return true;}
    if(editing){setEditing(false);return true;}
    if(adding){setAdding(false);return true;}
    if(sheet){setSheet('');setOrderMode(false);return true;}
    if(full){exitFull();return true;}
    return false;
   },
   go:dir=>{if(dir>0?canNext:canPrev)navigate(dir);},
  };
 });
 useEffect(()=>{
  if(!routeActive||!hasData)return;
  const onKey=e=>{
   const k=keys.current;if(!k)return;
   if(e.key==='Escape'){if(k.close())e.preventDefault();return;}
   if((e.key!=='ArrowRight'&&e.key!=='ArrowLeft')||e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||k.blocked)return;
   if(e.target?.closest?.('input,textarea,select,[contenteditable],[role=tablist],.lv-folha'))return;
   e.preventDefault();k.go(e.key==='ArrowRight'?1:-1);
  };
  window.addEventListener('keydown',onKey);
  return()=>window.removeEventListener('keydown',onKey);
 },[routeActive,hasData]);

 // Puxar para baixo abre o roteiro: no navegador do Android isso não pode virar "recarregar a página" no meio da cerimônia.
 useEffect(()=>{
  if(!routeActive)return;
  const html=document.documentElement,before=html.style.overscrollBehaviorY;
  html.style.overscrollBehaviorY='contain';
  return()=>{html.style.overscrollBehaviorY=before;};
 },[routeActive]);
 // Roteiro aberto: a música atual aparece no meio da lista.
 useEffect(()=>{
  if(sheet!=='roteiro')return;
  // Só a lista da folha rola (scrollIntoView poderia mexer na página da letra por trás).
  const f=requestAnimationFrame(()=>{const item=rootRef.current?.querySelector('.lv-roteiro [data-current]'),box=item?.closest('.lv-folha-rolar');if(!box)return;const r=box.getBoundingClientRect(),q=item.getBoundingClientRect();box.scrollTop+=q.top-r.top-(r.height-q.height)/2;});
  return()=>cancelAnimationFrame(f);
 },[sheet]);

 if(!data)return <MemberAnimatedStartup live error={err} onRetry={()=>refresh({force:true})} onBack={()=>navigateMember('/membro')}/>;

 /* ---------- ações da Letra viva ---------- */
 const openSheet=name=>{setSheet(name);setEditing(false);setAdding(false);setConfirm('');};
 const closeSheet=()=>{setSheet('');setOrderMode(false);};
 const openEditor=text=>{setDraft(text);setSheet('');setAdding(false);setConfirm('');setEditing(true);};
 const openAdd=()=>{setSheet('');setEditing(false);setConfirm('');setAdding(true);};
 const pickTab=v=>{setTab(v);if(v!=='notes')writePrefs(device(),userId,{tab:v});};
 const changeFont=d=>{const v=clampFont(font+d);if(v===font)return;setFont(v);writePrefs(device(),userId,{font:v});};
 const changeSpeed=d=>{const v=clampSpeed(speed+d);if(v===speed)return;setSpeed(v);writePrefs(device(),userId,{speed:v});say('Velocidade '+v+' de '+AUTO_SPEEDS.length+'.');};
 const toggleScroll=()=>{const on=!scrolling;setScrolling(on);say(on?'Rolagem automática ligada, velocidade '+speed+'.':'Rolagem automática pausada.');};
 const toggleAutoHide=()=>{const v=!autoHide;setAutoHide(v);writePrefs(device(),userId,{autoHide:v});};
 const dismissHint=()=>{setHint(false);writePrefs(device(),userId,{hint:false});};
 const toggleFollow=()=>{setLocalTrack(track?.id);setFollow(f=>!f);};
 const backToLeader=()=>{setFollow(true);setLocalTrack(null);};
 const toggleVerse=i=>{if(!track)return;const next=toggleLit(lit,track.id,i);setLit(next);writeLit(device(),userId,id,next);};
 const jump=t=>{closeSheet();choose(t);};

 // Toque nos controles escondidos só os traz de volta (dedo); mouse e teclado já os mostram ao chegar.
 const onRootPointerDown=e=>{
  swallowTap.current=rootRef.current?.getAttribute('data-chrome')==='off'&&e.pointerType!=='mouse'&&!!e.target.closest?.('.lv-dock');
  showChrome();
 };
 const onDockClickCapture=e=>{if(swallowTap.current){swallowTap.current=false;e.preventDefault();e.stopPropagation();}};

 // Palco: verso acende; bordas e deslize trocam a música; puxar para baixo no topo abre o roteiro.
 const go=dir=>{if(dir>0?canNext:canPrev)navigate(dir);};
 const onPalcoDown=e=>{if(e.pointerType==='mouse'&&e.button!==0)return;palcoGesture.current={id:e.pointerId,x:e.clientX,y:e.clientY,t:Date.now()};};
 const onPalcoUp=e=>{const g=palcoGesture.current;palcoGesture.current=null;if(!g||g.id!==e.pointerId)return;const d=swipeDirection({dx:e.clientX-g.x,dy:e.clientY-g.y,dt:Date.now()-g.t});if(d){swiped.current=Date.now();go(d);}};
 const onPalcoClick=e=>{
  if(Date.now()-swiped.current<400)return;
  const t=e.target;
  const v=t.closest?.('.lv-v[data-v]');if(v){if(tab==='lyrics')toggleVerse(Number(v.dataset.v));return;}
  if(t.closest?.('button,a,input,textarea,select,summary,label'))return;
  if(window.getSelection?.()?.toString())return;
  const r=e.currentTarget.getBoundingClientRect();const z=edgeZone(e.clientX-r.left,r.width);if(z)go(z);
 };
 const onTouchStart=e=>{pull.current=window.scrollY<=0&&!sheetOpen&&!e.target.closest?.('.lv-dock,.lv-folha')?{y:e.touches[0].clientY,dy:0}:null;};
 const onTouchMove=e=>{const p=pull.current;if(!p)return;p.dy=e.touches[0].clientY-p.y;const k=pullProgress(p.dy),el=pullRef.current;if(el){el.style.visibility=k>0?'visible':'';el.style.opacity=String(k);el.style.transform='translateY('+(k*16-10)+'px)';}};
 const onTouchEnd=()=>{const p=pull.current;pull.current=null;const el=pullRef.current;if(el){el.style.visibility='';el.style.opacity='';el.style.transform='';}if(p&&p.dy>PULL_THRESHOLD)openSheet('roteiro');};

 const groups=railGroups(tracks);
 const leaderIdx=tracks.findIndex(t=>t.id===s.current_track_id);
 const leaderTrack=tracks[leaderIdx];
 const sec=positionInSection(tracks,idx);
 const secName=sectionName(track?.section);
 const next=tracks[idx+1];
 const reference=trackReference(track);
 const noteOpen=Boolean(track&&openNotes[track.id]);
 const kindLabel=tab==='chords'?'cifra':tab==='notes'?'notas':'letra';
 const lockedHide=Boolean(rejected);
 const status=s.status,ready=status==='ready',finished=status==='finished';
 const legend=[...new Map(groups.map(g=>[g.key,g.name])).entries()];
 const onTabsKey=e=>{
  const order=types.map(([v])=>v),i=order.indexOf(tab);let n=null;
  if(e.key==='ArrowRight'||e.key==='ArrowDown')n=(i+1)%order.length;
  else if(e.key==='ArrowLeft'||e.key==='ArrowUp')n=(i+order.length-1)%order.length;
  else if(e.key==='Home')n=0;else if(e.key==='End')n=order.length-1;
  if(n==null)return;
  e.preventDefault();e.stopPropagation();pickTab(order[n]);
  requestAnimationFrame(()=>document.getElementById('lv-ab-'+order[n])?.focus());
 };
 const guidance=instructions.length>0&&<dl className="lv-orient">{instructions.map(([k,label])=><div key={k}><dt>{label}</dt><dd>{data.instructions[k]}</dd></div>)}</dl>;
 const kindName=tab==='chords'?'cifra':'letra';
 const otherKind=tab==='chords'?'lyrics':'chords';
 const empty=<div className="lv-vazio">
  <p>Ainda sem {kindName} cadastrada. Quem conduz o Live pode cadastrar.</p>
  {data.canControl&&track&&<button type="button" className="lv-bt lv-bt-pri" disabled={!connected||busy} onClick={()=>openEditor('')}>Cadastrar {kindName}</button>}
  {track&&<button type="button" className="lv-bt" onClick={openBrowser}><Search size={18} aria-hidden="true"/>{tab==='chords'?'Buscar cifra':'Buscar letra'}</button>}
  {track&&data.materials?.[songKey(track)]?.[otherKind]&&<button type="button" className="lv-bt" onClick={()=>pickTab(otherKind)}>{otherKind==='chords'?'Ver a cifra':'Ver a letra'}</button>}
 </div>;
 const startOrFinish=()=>{closeSheet();setConfirm(ready?'start':'finish');};

 return <main ref={rootRef} className="lv-root" data-tema={lightReader?'claro':'escuro'} data-mom={sectionKey(track?.section)} data-cheia={full?'on':'off'} data-rolado={rolado?'on':undefined} data-player={player.currentTrack&&routeActive?'':undefined} style={{'--lv-fs':font+'px'}}
  onPointerDownCapture={onRootPointerDown} onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}>
  <p ref={liveRef} className="sr-only" aria-live="polite" aria-atomic="true"/>

  <header className="lv-topo">
   <div className="lv-fundo" aria-hidden="true">{MOMENTS.map(m=><i key={m} data-m={m}/>)}</div>
   <div className="lv-topo-in">
    <h1 className="sr-only">{data?.event.title||'Performance'} · Harmonics Live</h1>
    <button type="button" className="lv-trilho" onClick={()=>openSheet('roteiro')} aria-haspopup="dialog" aria-label={'Ver roteiro. Música '+(idx+1)+' de '+tracks.length+(track?', '+secName+' '+sec.pos+' de '+sec.of:'')+'.'}>
     <span className="lv-tiques" aria-hidden="true">{groups.map(g=><span key={g.items[0]} className="lv-g" data-mom={g.key} style={{'--n':g.items.length}}>{g.items.map(i=><i key={tracks[i].id} data-st={tickState(i,idx)} data-lider={i===leaderIdx&&i!==idx?'':undefined}/>)}</span>)}</span>
     <span className="lv-trilho-tx" aria-hidden="true"><span><i className="lv-dot"/>{secName}{sec.of?' · '+sec.pos+' de '+sec.of:''}</span><span>Roteiro <ChevronDown size={16}/></span></span>
    </button>
    <div className="lv-cab">
     {track?.moment?<p className="lv-quem">{track.moment}</p>:null}
     <h2 ref={titleRef} className="lv-tit" onAnimationEnd={clearAnim}>{track?.title||'Sem músicas'}</h2>
     <div className="lv-cab-ac">
      <div className="lv-tom" role="group" aria-label={track?.key?'Tom '+track.key:'Tom não informado'}><small aria-hidden="true">Tom</small><b aria-hidden="true">{track?.key||'—'}</b></div>
      <button type="button" className="lv-ic lv-sair" onClick={exitFull} aria-label="Sair da tela cheia"><Minimize2 size={22} aria-hidden="true"/></button>
     </div>
    </div>
    <div className="lv-linha">
     <span className="lv-st" data-st={!follow?'livre':data.canControl?'conduz':'segue'}><i aria-hidden="true"/>{!follow?'Navegação livre':data.canControl?'Você conduz':'Seguindo o líder'}</span>
     {!follow&&<button type="button" className="lv-pill" data-tom="livre" onClick={backToLeader}><Link2 size={18} aria-hidden="true"/>Voltar ao líder{leaderTrack?' · '+leaderTrack.title:''}</button>}
     {data.canControl
      ?(finished
       ?<span className="lv-pill" data-tom="fim"><Clock3 size={18} aria-hidden="true"/>Finalizada {clockLabel(s.finished_at)}</span>
       :<button type="button" className="lv-pill" disabled={locked} onClick={startOrFinish}><Clock3 size={18} aria-hidden="true"/>{ready?'Iniciar · previsto '+clockLabel(s.scheduled_at):<><span className="lv-crono"><LiveTimer session={s} clock={clock} active={routeActive}/> · início {clockLabel(s.started_at)}{delay>0?' (+'+delay+')':''}</span> · Finalizar</>}</button>)
      :<span className="lv-crono"><LvAgora session={s} clock={clock} active={routeActive}/></span>}
    </div>
    <p className="sr-only">{'Estado: '+(status==='live'?'● AO VIVO':finished?'Encerrado':'Preparação')+'. '}{pendingTrack?'Sincronizando música…':connected&&!waiting&&filaLida?'Sincronizado com a escala':''}{instructions.length>0?' Orientações da noiva na aba Notas.':''}</p>
    <div className="lv-avisos">
     {!connected&&<p className="lv-rede" role="status"><button type="button" onClick={()=>refresh({force:true})} title={err||'Tentar de novo'}><WifiOff size={18} aria-hidden="true"/><span>{waiting?'Sem conexão · '+waiting+(waiting>1?' mudanças serão enviadas':' mudança será enviada')+' depois':'Sem conexão · guardado neste aparelho'}</span></button></p>}
     {connected&&waiting>0&&<p className="lv-rede" role="status"><span>Enviando o que foi feito sem conexão…</span></p>}
     {rejected&&<div role="status" aria-live="polite" aria-atomic="false" data-live-aviso className="lv-aviso">
      <div><b>{rejected.count===1?'Alteração não sincronizada':rejected.count+' alterações não sincronizadas'}</b><p>{rejected.reason?rejected.reason.charAt(0).toUpperCase()+rejected.reason.slice(1)+'.':'A ação feita sem internet não foi aceita.'}</p><p className="lv-aviso-sync">{rejected.reconciled?<><Check size={15} aria-hidden="true"/>Repertório atualizado.</>:'Conferindo o repertório…'}</p></div>
      <button type="button" className="lv-aviso-x" aria-label="Dispensar aviso" onClick={()=>{setRejected(null);void liveOffline.clearRejected(userId,id);}}><X size={20} aria-hidden="true"/></button>
     </div>}
    </div>
   </div>
  </header>
  {(hint||track?.notes)&&<div className="lv-topo-mais">
    {hint&&<p className="lv-dica"><span>Borda direita ou deslize: próxima. Toque no verso para acendê-lo. Puxe para baixo: roteiro.</span><button type="button" aria-label="Entendi, esconder a dica" onClick={dismissHint}><X size={22} aria-hidden="true"/></button></p>}
    {track?.notes&&<div className="lv-bil">
     <button type="button" className="lv-bil-bt" aria-expanded={noteOpen} aria-controls="lv-bil-tx" aria-describedby={noteOpen?undefined:'lv-bil-resumo'} onClick={()=>setOpenNotes(m=>({...m,[track.id]:!m[track.id]}))}>
      <span className="lv-bil-pino" aria-hidden="true"/><span className="lv-bil-de">Bilhete da noiva</span><span className="lv-bil-cta">{noteOpen?'dobrar':'abrir'}</span>
     </button>
     {!noteOpen&&<span id="lv-bil-resumo" className="sr-only">{track.notes}</span>}
     <div className="lv-bil-tx" id="lv-bil-tx" hidden={!noteOpen} tabIndex={noteOpen?0:undefined}><p>“{track.notes}”</p><small>Para {track.title}{track.moment?' · '+track.moment:''}</small></div>
    </div>}
  </div>}

  <section id="lv-pagina" className="lv-palco" role="tabpanel" aria-labelledby={'lv-ab-'+tab} tabIndex={0}
   onPointerDown={onPalcoDown} onPointerUp={onPalcoUp} onPointerCancel={()=>{palcoGesture.current=null;}} onClick={onPalcoClick}>
   <div ref={pullRef} className="lv-puxa" aria-hidden="true"><span>Solte para ver o roteiro</span></div>
   <div ref={pageRef} className="lv-pagina" onAnimationEnd={clearAnim}>
    {tab==='notes'?<div className="lv-notas">
     {track?.notes?<figure className="lv-nota-mus"><figcaption>A noiva pediu para esta música</figcaption><blockquote>{track.notes}</blockquote></figure>:<p className="lv-nota-vazia">Nenhuma observação da noiva para esta música.</p>}
     {material?<div className="lv-tx">{material}</div>:null}
     <h3 className="lv-notas-t">Orientações gerais da noiva</h3>
     {guidance||<p className="lv-nota-vazia">Nenhuma orientação registrada.</p>}
     {track&&<p className="lv-notas-meta">{[track.moment,track.artist].filter(Boolean).join(' · ')||data.role}</p>}
    </div>:material?(tab==='lyrics'?<LvLetra text={material} lit={track?lit[track.id]:undefined}/>:<LvCifra text={material} tom={track?.key}/>):empty}
   </div>
  </section>
  {canPrev&&<span className="lv-borda lv-borda-e" aria-hidden="true"><ChevronLeft size={22}/></span>}
  {canNext&&<span className="lv-borda lv-borda-d" aria-hidden="true"><ChevronRight size={22}/></span>}

  <nav className="lv-dock" aria-label="Controles do palco" onClickCapture={onDockClickCapture} onFocus={showChrome}>
   <div className="lv-dock-l1">
    <div className="lv-abas" role="tablist" aria-label="Conteúdo da música" onKeyDown={onTabsKey}>
     {types.map(([v,l])=><button key={v} type="button" role="tab" id={'lv-ab-'+v} aria-selected={tab===v} aria-controls="lv-pagina" tabIndex={tab===v?0:-1} onClick={()=>pickTab(v)}>{l}</button>)}
    </div>
    <button type="button" className="lv-ic" onClick={()=>changeFont(-2)} disabled={font<=FONT_MIN} aria-label="Diminuir fonte" title={'Letra em '+font+' px'}><span aria-hidden="true">A−</span></button>
    <button type="button" className="lv-ic" onClick={()=>changeFont(2)} disabled={font>=FONT_MAX} aria-label="Aumentar fonte" title={'Letra em '+font+' px'}><span aria-hidden="true">A+</span></button>
    <button type="button" className="lv-ic" aria-pressed={scrolling} onClick={toggleScroll} aria-label={(scrolling?'Pausar a rolagem automática':'Ligar a rolagem automática')+', velocidade '+speed+' de '+AUTO_SPEEDS.length}><ArrowDownToLine size={22} aria-hidden="true"/></button>
   </div>
   <div className="lv-dock-l2">
    <button type="button" className="lv-ic lv-ant" disabled={!canPrev} onClick={()=>navigate(-1)} aria-label="Música anterior" title={tracks[idx-1]?'Anterior: '+tracks[idx-1].title:'Esta é a primeira música'}><ChevronLeft size={22} aria-hidden="true"/></button>
    <button type="button" className="lv-prox" disabled={!canNext} onClick={()=>navigate(1)} aria-label={next?'Próxima: '+next.title+(next.key?', tom '+next.key:''):'Próxima: fim do roteiro'}>{next?<><small>Próxima</small><b>{next.title}</b><span>{next.key||''}</span><ChevronRight size={22} aria-hidden="true"/></>:<><small>Fim do roteiro</small><b>Última música</b></>}</button>
    {reference&&<button type="button" className="lv-ic" onClick={()=>openReference(track)} aria-label="Vídeo de referência"><Video size={22} aria-hidden="true"/></button>}
    <button type="button" className="lv-ic" onClick={()=>openSheet('mais')} aria-haspopup="dialog" aria-label="Mais controles do palco"><MoreHorizontal size={22} aria-hidden="true"/></button>
   </div>
  </nav>

  {sheet==='roteiro'&&<FolhaLive title="Roteiro" sub={(data.event?.title?data.event.title+' · ':'')+tracks.length+(tracks.length===1?' música':' músicas')+' na ordem da cerimônia'} onClose={closeSheet} className="lv-roteiro">
   <div className="lv-rt-topo">
    <p className="lv-rt-leg">{legend.map(([k,n])=><span key={k} data-mom={k}><i aria-hidden="true"/>{n}</span>)}</p>
    {data.canControl&&<div className="lv-rt-ac">
     <button type="button" className="lv-bt" disabled={locked} onClick={openAdd}><Plus size={22} aria-hidden="true"/>Adicionar depois da atual</button>
     <button type="button" className="lv-bt" aria-pressed={orderMode} onClick={()=>setOrderMode(x=>!x)}><GripVertical size={22} aria-hidden="true"/>{orderMode?'Concluir ordem':'Organizar ordem'}</button>
    </div>}
    {!follow&&<button type="button" className="lv-bt lv-bt-pri" onClick={()=>{backToLeader();closeSheet();}}>Voltar ao líder{leaderTrack?' · '+leaderTrack.title:''}</button>}
   </div>
   {groups.map(g=><section key={g.items[0]} className="lv-rt-grupo" data-mom={g.key}>
    <h3 className="lv-rt-mom"><i aria-hidden="true"/>{g.name} <small>{sectionDesc(g.key)||(g.items.length+(g.items.length===1?' música':' músicas'))}</small></h3>
    <ol className="lv-rt-lista">{g.items.map(i=>{const t=tracks[i],m=data.materials?.[songKey(t)]||{},hasL=Boolean(m.lyrics),hasC=Boolean(m.chords),hasV=Boolean(trackReference(t));return <li key={t.id} className="lv-rt-item" data-st={tickState(i,idx)} data-mom={g.key}>
     <button type="button" className="lv-rt-ir" aria-current={i===idx?'true':undefined} data-current={i===idx?'':undefined} onClick={()=>jump(t)}>
      <span className="lv-rt-n">{i+1}</span>
      <span className="lv-rt-tx"><b>{t.title}</b><small>{t.moment||sectionName(t.section)}</small></span>
      <span className="lv-rt-tom"><span className="sr-only">Tom </span>{t.key||'—'}</span>
      <span className="lv-rt-tags">{i===idx&&<em className="lv-tag-agora">agora</em>}{i===leaderIdx&&i!==idx&&<em className="lv-tag-lider">líder aqui</em>}{t.notes&&<em>bilhete</em>}{t.source==='live'&&<em className="lv-tag-nova">nova</em>}</span>
      <span className="lv-rt-mat"><span className="sr-only">{'Material: '+[hasL?'letra':'sem letra',hasC?'cifra':'sem cifra',hasV?'vídeo':'sem vídeo'].join(', ')}</span><i aria-hidden="true" data-on={hasL}>L</i><i aria-hidden="true" data-on={hasC}>C</i><i aria-hidden="true" data-on={hasV}>V</i></span>
     </button>
     {data.canControl&&orderMode&&<span className="lv-rt-ord">
      <button type="button" aria-label={'Subir '+t.title} disabled={locked||i===0} onClick={()=>command('move',{trackId:t.id,direction:-1})}><ChevronUp size={20} aria-hidden="true"/></button>
      <button type="button" aria-label={'Descer '+t.title} disabled={locked||i===tracks.length-1} onClick={()=>command('move',{trackId:t.id,direction:1})}><ChevronDown size={20} aria-hidden="true"/></button>
     </span>}
    </li>;})}</ol>
   </section>)}
  </FolhaLive>}

  {sheet==='mais'&&<FolhaLive title="Palco" sub={(track?.title||'')+(track?.key?' · tom '+track.key:'')} onClose={closeSheet} className="lv-mais">
   <h3>Leitura</h3>
   <div className="lv-tiles">
    <Tile icon={ArrowDownToLine} label="Rolagem automática" sub={scrolling?'Ligada':'Desligada'} pressed={scrolling} onClick={toggleScroll}/>
    <Tile icon={lightReader?Moon:Sun} label={lightReader?'Leitura escura':'Leitura clara'} sub={lightReader?'Para luz baixa':'Para sol forte'} onClick={toggleReaderTheme}/>
    <div className="lv-vel"><span>Velocidade da rolagem <b>{speed} de {AUTO_SPEEDS.length}</b></span>
     <button type="button" className="lv-ic" aria-label="Rolar mais devagar" disabled={speed<=1} onClick={()=>changeSpeed(-1)}><Minus size={22} aria-hidden="true"/></button>
     <button type="button" className="lv-ic" aria-label="Rolar mais rápido" disabled={speed>=AUTO_SPEEDS.length} onClick={()=>changeSpeed(1)}><Plus size={22} aria-hidden="true"/></button>
    </div>
    <Tile icon={full?Minimize2:Maximize} label={full?'Sair da tela cheia':'Tela cheia'} sub="Só a letra e o trilho" pressed={full} onClick={()=>full?exitFull():enterFull()}/>
    <Tile icon={FileText} label="Orientações da noiva" sub="Gerais e por momento" onClick={()=>{closeSheet();pickTab('notes');}}/>
    <Tile icon={ChevronsDown} label="Ocultar controles" sub={lockedHide?'Leia o aviso antes':'Voltam com um toque'} disabled={lockedHide} onClick={()=>{closeSheet();setTimeout(hideChromeNow,60);}}/>
    <Tile icon={EyeOff} label="Recolher sozinho" sub={autoHide?'Somem após 3 s sem toque':'Ficam sempre à vista'} pressed={autoHide} onClick={toggleAutoHide}/>
    {track&&tab!=='notes'&&<Tile icon={Search} label={tab==='chords'?'Buscar cifra':'Buscar letra'} sub="Sem sair do Live" onClick={openBrowser}/>}
   </div>
   <h3>Navegação</h3>
   <div className="lv-tiles">
    <MemberLink href="/membro" className="lv-tile" aria-label="Voltar à escala" onClick={closeSheet}><ArrowLeft size={22} aria-hidden="true"/><b>Voltar à escala</b><small>Sair do Live</small></MemberLink>
    <Tile icon={SkipBack} label="Voltar à primeira" ariaLabel="Voltar à primeira música" sub={tracks[0]?.title} disabled={idx<=0||busy} onClick={()=>{closeSheet();goFirst();}}/>
    <Tile icon={ListMusic} label="Roteiro completo" sub={tracks.length+(tracks.length===1?' música':' músicas')} onClick={()=>openSheet('roteiro')}/>
    {reference&&<Tile icon={Video} label="Referência" sub="Vídeo da música" onClick={()=>{closeSheet();openReference(track);}}/>}
    {(!data.canControl||!follow)&&<Tile icon={Link2} label={follow?'Seguindo o líder':'Seguir o líder'} sub={follow?'Toque para navegar sozinho':'Volta para '+(leaderTrack?.title||'a música do líder')} pressed={follow} onClick={toggleFollow}/>}
   </div>
   {data.canControl?<>
    <h3>Quem conduz</h3>
    <div className="lv-tiles">
     <Tile icon={NotebookPen} label="Editar material" sub={(tab==='notes'?'Notas':tab==='chords'?'Cifra':'Letra')+(connected?' da atual':' · pede conexão')} disabled={!connected||busy||!track} onClick={()=>openEditor(material)}/>
     <Tile icon={Plus} label="Adicionar música" sub="Depois da atual" disabled={locked} onClick={openAdd}/>
     <Tile icon={GripVertical} label="Reordenar" sub="No roteiro" disabled={locked} onClick={()=>{setOrderMode(true);openSheet('roteiro');}}/>
     {finished
      ?<Tile icon={Clock3} label="Cronômetro" sub={'Finalizada '+clockLabel(s.finished_at)} disabled/>
      :<Tile icon={Clock3} label={ready?'Iniciar cerimônia':'Finalizar cerimônia'} sub={ready?'Previsto '+clockLabel(s.scheduled_at):<LvAgora session={s} clock={clock} active={routeActive} kind="ha"/>} disabled={locked} onClick={startOrFinish}/>}
     {status!=='live'&&<Tile icon={BookOpen} label="Preparar repertório" sub="Letras, cifras e pendências" onClick={()=>{closeSheet();setPreparing(true);}}/>}
    </div>
   </>:<p className="lv-mais-nota">Tom, ordem, material e cronômetro ficam com quem conduz o Live.</p>}
  </FolhaLive>}

  {confirm&&<FolhaLive title={confirm==='start'?'Iniciar a cerimônia?':'Finalizar a cerimônia?'} onClose={()=>setConfirm('')} className="lv-conf" alert>
   <p className="lv-conf-tx"><LvAgora session={s} clock={clock} active={routeActive} kind={confirm==='start'?'inicio':'fim'}/></p>
   <div className="lv-conf-ac"><button type="button" className="lv-bt" onClick={()=>setConfirm('')} data-autofocus>Cancelar</button><button type="button" disabled={locked} className="lv-bt lv-bt-pri" aria-label={'Confirmar: '+(confirm==='start'?'Iniciar agora':'Finalizar')} onClick={async()=>{if(await command(confirm))setConfirm('');}}>{confirm==='start'?'Iniciar agora':'Finalizar'}</button></div>
  </FolhaLive>}

  {editing&&track&&<FolhaLive title={'Editar '+kindLabel} sub={track.title} onClose={()=>setEditing(false)}>
   <div className="lv-form">
    <textarea aria-label="Material musical autorizado" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Cole a letra, cifra ou anotação que tem autorização para armazenar." data-autofocus/>
    {!connected&&<p className="lv-form-dica">Sem conexão: salvar no acervo pede internet.</p>}
    <div className="lv-form-ac"><button type="button" className="lv-bt" onClick={()=>setEditing(false)}>Cancelar</button><button type="button" disabled={!draft.trim()||busy||!connected} className="lv-bt lv-bt-pri" onClick={async()=>{if(await command('material',{trackId:track.id,kind:tab,text:draft}))setEditing(false);}}>Salvar no acervo</button></div>
   </div>
  </FolhaLive>}

  {adding&&<FolhaLive title="Nova música" sub="Entra logo depois da música atual" onClose={()=>setAdding(false)}>
   <div className="lv-form">
    {[[title,setTitle,'Nome da música'],[artist,setArtist,'Artista (opcional)'],[moment,setMoment,'Momento / entrada']].map(([v,set,p],k)=><input key={p} aria-label={p} placeholder={p} value={v} onChange={e=>set(e.target.value)} data-autofocus={k===0?'':undefined}/>)}
    <button type="button" disabled={locked||!title.trim()} className="lv-bt lv-bt-pri" onClick={async()=>{if(await command('add',{title,artist,moment})){setAdding(false);setTitle('');setArtist('');setMoment('');}}}>Inserir após a atual</button>
   </div>
  </FolhaLive>}

  {data?.canControl&&<LivePreparation open={routeActive&&preparing} tracks={tracks} onReference={openReference} instructions={data.instructions} materials={data.materials} busy={busy} connected={connected} serverError={err} sourceEnabled={data.authorizedSourceEnabled===true} onLookupVersions={async trackId=>{const r=await request({action:'lrclib_versions',trackId});return r.versions||[];}} onSuggest={async()=>{const r=await request({action:'suggest_materials'});return r.candidates||[];}} onClose={()=>setPreparing(false)} onSearch={(t,kind)=>setBrowser({trackId:t.id,mode:kind})} onApprove={items=>command('material_batch',{items,authorized:true})}/>}
  {browser&&browserIndex>=0&&<LyricsBrowserOverlay open={routeActive} items={browserItems} index={browserIndex} mode={browser.mode} storageKey="harmonics:live-music-browser" backLabel="Voltar ao Live" onReference={openReference} onIndexChange={i=>{const next=browserItems[i];if(next)setBrowser(b=>b?{...b,trackId:next.id}:null);}} onClose={()=>setBrowser(null)}/>}
  {player.currentTrack&&routeActive&&<PlayerHarmonics fixo camada="live" tema={lightReader?'claro':'escuro'} relogio={liveRelogio}
   estado={{aberto:playerOpen,mini:!playerOpen,titulo:player.currentTrack.eventTitle||data?.event?.title||'',i:player.currentTrackIndex,tocando:!!player.isPlaying,video:!player.hasUserUnlockedPlayback,faixas:(player.playlist||[]).map(t=>faixaDoPlayer(t||{}))}}
   acao={(k,i)=>{if(k==='toca')player.isPlaying?playerActions.pause():playerActions.play();else if(k==='prox')playerActions.next();else if(k==='ant')playerActions.prev();else if(k==='faixa')playerActions.setTrack(Number(i)||0);else if(k==='min')setPlayerOpen(false);else if(k==='abre')setPlayerOpen(true);else if(k==='fecha'){setPlayerOpen(false);playerActions.closeSession();}else if(k==='seek')playerActions.seek(Number(i)||0);}}/>}
 </main>;
}
