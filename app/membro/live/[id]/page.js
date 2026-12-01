'use client';
import {useEffect,useRef,useState,useCallback} from 'react';
import {useParams} from 'next/navigation';
import Link from 'next/link';
import LyricsBrowserOverlay from '@/components/membro/LyricsBrowserOverlay';
import LiveFocusReader from '@/components/membro/LiveFocusReader';
import {supabase} from '@/lib/supabase';
import {songKey,timing} from '@/lib/live/session.mjs';
import {Play,Square,ChevronLeft,ChevronRight,ChevronUp,ChevronDown,Plus,NotebookPen,Radio,Music2,ArrowLeft,WifiOff,Check,Maximize,Clock3,Sun,Moon} from 'lucide-react';

const pill='rounded-2xl border border-white/10 bg-white/[.06] px-4 py-3 font-semibold text-sm disabled:opacity-30 active:scale-[.98]';
const timeLabel=sec=>[Math.floor(sec/3600),Math.floor(sec/60)%60,sec%60].map(x=>String(x).padStart(2,'0')).join(':');
const clockLabel=v=>v?new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Bahia',hour:'2-digit',minute:'2-digit'}).format(new Date(v)):'—';
const types=[['lyrics','Letra'],['chords','Cifra'],['notes','Notas']];
export default function LivePage(){
 const {id}=useParams();
 const [data,setData]=useState(null),[err,setErr]=useState(''),[connected,setConnected]=useState(false),[busy,setBusy]=useState(false),[now,setNow]=useState(Date.now()),[offset,setOffset]=useState(0);
 const [tab,setTab]=useState('lyrics'),[follow,setFollow]=useState(true),[localTrack,setLocalTrack]=useState(null),[font,setFont]=useState(26),[editing,setEditing]=useState(false),[draft,setDraft]=useState(''),[adding,setAdding]=useState(false),[title,setTitle]=useState(''),[artist,setArtist]=useState(''),[moment,setMoment]=useState(''),[confirm,setConfirm]=useState(''),[scrolling,setScrolling]=useState(false);
 const [browser,setBrowser]=useState(null);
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
  setData(j);setConnected(true);setOffset(Date.parse(j.serverNow)-Date.now());setErr('');
  if(!initialized.current){initialized.current=true;setTab(/voz|cant|vocal|lider|líder/i.test(j.role)?'lyrics':'chords');}
 },[]);
 const refresh=useCallback(async()=>{
  if(inflight.current||mutating.current)return;inflight.current=true;const seq=generation.current;
  try{const j=await request();if(seq===generation.current)accept(j);}catch(e){if(seq===generation.current){setConnected(false);setErr(e.message);if(e.status===401||e.status===403)setData(null);}}finally{inflight.current=false;}
 },[request,accept]);
 useEffect(()=>{refresh();const i=setInterval(refresh,3000),t=setInterval(()=>setNow(Date.now()),500);window.addEventListener('focus',refresh);return()=>{clearInterval(i);clearInterval(t);window.removeEventListener('focus',refresh);};},[refresh]);
 useEffect(()=>{if(!scrolling)return;const i=setInterval(()=>readRef.current?.scrollBy(0,1),45);return()=>clearInterval(i);},[scrolling]);
 useEffect(()=>{let active=true;const keep=async()=>{try{if(navigator.wakeLock&&document.visibilityState==='visible'){const w=await navigator.wakeLock.request('screen');if(active)wake.current=w;else await w.release();}}catch{}};keep();document.addEventListener('visibilitychange',keep);return()=>{active=false;document.removeEventListener('visibilitychange',keep);wake.current?.release().catch(()=>{});};},[]);
 const command=async(action,extra={})=>{
  if(!data||mutating.current||!connected)return false;
  mutating.current=true;generation.current++;setBusy(true);
  try{accept(await request({action,version:data.session.version,...extra}));return true;}
  catch(e){setErr(e.message);setConnected(false);if(e.status===401||e.status===403)setData(null);return false;}
  finally{mutating.current=false;setBusy(false);}
 };
 const s=data?.session,tracks=s?.tracks||[],track=tracks.find(t=>t.id===(follow?s?.current_track_id:localTrack))||tracks[0],idx=tracks.findIndex(t=>t.id===track?.id);
 const material=track?data?.materials?.[songKey(track)]?.[tab]||'':'';
 const locked=!data?.canControl||s?.status==='finished'||busy||!connected;
 const times=timing(s,now+offset);
 const choose=async(t)=>{if(!t)return;if(data.canControl&&follow&&s.status!=='finished'&&connected){await command('select',{trackId:t.id});}else{setFollow(false);setLocalTrack(t.id);}setEditing(false);};
 const navigate=dir=>choose(tracks[idx+dir]);
 const canNext=idx>=0&&idx<tracks.length-1&&!busy;
 const expandReader=()=>{setScrolling(false);setFocusReader(true);};
 const browserItems=tracks.map(t=>({id:t.id,title:t.title,artist:t.artist,subtitle:t.moment}));
 const browserIndex=browser?browserItems.findIndex(t=>t.id===browser.trackId):-1;
 const openBrowser=()=>{if(track&&tab!=='notes'){setScrolling(false);setBrowser({trackId:track.id,mode:tab});}};
 useEffect(()=>{setEditing(false);setScrolling(false);readRef.current?.scrollTo(0,0);},[track?.id,tab]);
 const toggleFullscreen=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{}};
 return <main className="min-h-[100dvh] bg-[#0a0810] text-[#f6f1ff] pb-[calc(24px+env(safe-area-inset-bottom))]">
  <header className="sticky top-0 z-20 border-b border-white/10 bg-[#100c19]/95 backdrop-blur-xl">
   <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pb-3 pt-[calc(12px+env(safe-area-inset-top))]">
    <Link href="/membro" aria-label="Voltar à escala" className="rounded-xl border border-white/10 p-3"><ArrowLeft size={20}/></Link>
    <div className="min-w-0 flex-1"><div className="flex items-center gap-2 text-[10px] tracking-[.28em] font-bold text-violet-300"><Radio size={14}/> HARMONICS LIVE</div><h1 className="truncate text-lg font-bold">{data?.event.title||'Performance'}</h1></div>
    <button aria-label="Tela cheia" onClick={toggleFullscreen} className="rounded-xl border border-white/10 p-3"><Maximize size={18}/></button>
    <span className={'rounded-full px-3 py-2 text-xs font-bold '+(s?.status==='live'?'bg-emerald-400/15 text-emerald-300':'bg-white/5 text-white/60')}>{s?.status==='live'?'● AO VIVO':s?.status==='finished'?'Encerrado':'Preparação'}</span>
   </div>
  </header>
  <div className="mx-auto max-w-6xl p-4 md:p-6">
   {err&&<div role="alert" className="mb-4 flex items-center gap-2 rounded-2xl bg-amber-400/10 p-3 text-sm text-amber-200"><WifiOff size={18}/><span className="flex-1">{err} {data?'· exibindo último estado recebido':''}</span><button onClick={refresh} className="underline">Reconectar</button></div>}
   {!data?<div className="rounded-3xl bg-white/5 p-8 text-center text-white/60">{err?'Não foi possível abrir o Live.':'Carregando repertório e sessão…'}</div>:<>
   <section className="mb-5 overflow-hidden rounded-[28px] border border-violet-400/20 bg-gradient-to-br from-[#251a3b] via-[#181224] to-[#0e0c16] p-5 shadow-2xl shadow-black/30">
    <div className="grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-center">
     <div><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.17em] text-violet-300"><Clock3 size={14}/> Tempo da cerimônia</div><div className="mt-2 text-5xl font-semibold tracking-tight tabular-nums">{timeLabel(times.seconds)}</div><div className="mt-1 text-xs text-white/50">{connected?'Sincronizado com a escala':'Sem conexão · última atualização'}</div></div>
     <div className="grid grid-cols-3 gap-2 text-center"><div><div className="text-xs text-white/50">Previsto</div><div className="mt-1 text-xl font-semibold tabular-nums">{clockLabel(s.scheduled_at)}</div></div><div><div className="text-xs text-white/50">Início real</div><div className="mt-1 text-xl font-semibold tabular-nums">{clockLabel(s.started_at)}</div></div><div><div className="text-xs text-white/50">Atraso</div><div className="mt-1 text-xl font-semibold text-amber-300 tabular-nums">{times.delay==null?'—':times.delay>0?'+'+times.delay+'m':times.delay===0?'0m':times.delay+'m'}</div></div></div>
     {data.canControl&&s.status!=='finished'&&<button disabled={locked} onClick={()=>setConfirm(s.status==='ready'?'start':'finish')} className={'flex min-h-14 items-center justify-center gap-2 rounded-2xl px-6 py-4 font-bold disabled:opacity-30 '+(s.status==='ready'?'bg-violet-600 shadow-lg shadow-violet-600/30':'border border-rose-300/30 bg-rose-400/10 text-rose-200')}>{s.status==='ready'?<><Play size={19} fill="currentColor"/> Iniciar cerimônia</>:<><Square size={18}/> Finalizar</>}</button>}
    </div>
    {confirm&&<div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-black/20 p-3"><span className="flex-1 text-sm">{confirm==='start'?'Registrar agora o início oficial para toda a escala?':'Encerrar o cronômetro de toda a escala?'}</span><button className={pill} onClick={()=>setConfirm('')}>Cancelar</button><button disabled={locked} className="rounded-xl bg-violet-600 px-4 py-3 font-bold" onClick={async()=>{if(await command(confirm))setConfirm('');}}>Confirmar</button></div>}
   </section>
   <div className="grid gap-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
    <section className="overflow-hidden rounded-[28px] border border-white/10 bg-[#14101e]">
     <div className="p-5"><div className="flex items-center justify-between gap-2 text-xs text-violet-300"><span className="uppercase font-bold tracking-wider">{track?.moment||'Roteiro'} · {idx+1}/{tracks.length}</span><span className="rounded-lg bg-violet-400/10 px-3 py-1.5 font-bold">{track?.key?'Tom '+track.key:'Tom —'}</span></div><h2 className="mt-3 text-3xl font-bold tracking-tight">{track?.title||'Sem músicas'}</h2><p className="mt-1 text-sm text-white/50">{track?.artist||data.role}</p>
     <div className="mt-4 flex gap-2">{types.map(([v,l])=><button key={v} onClick={()=>setTab(v)} className={'flex-1 rounded-xl px-3 py-3 text-sm font-semibold '+(tab===v?'bg-violet-500/25 text-violet-100':'bg-white/5 text-white/60')}>{l}</button>)}</div>
     <div className="mt-3 flex flex-wrap items-center gap-2"><button className={pill} onClick={()=>setFont(f=>Math.max(16,f-2))}>A−</button><button className={pill} onClick={()=>setFont(f=>Math.min(52,f+2))}>A+</button><button className={pill} onClick={()=>setScrolling(x=>!x)}>{scrolling?'Pausar':'Rolar'}</button>{track&&tab!=='notes'&&!editing&&<button type="button" className={pill+' flex items-center gap-2'} onClick={expandReader} aria-label="Expandir leitura"><Maximize size={17}/> Expandir</button>}{track&&tab!=='notes'&&!editing&&<button type="button" className={pill} onClick={toggleReaderTheme} aria-label={lightReader?'Leitura escura':'Leitura clara'} title={lightReader?'Leitura escura':'Leitura clara'}>{lightReader?<Moon size={18}/>:<Sun size={18}/>}</button>}{data.canControl&&track&&<button className={pill} disabled={!connected||busy} onClick={()=>{setDraft(material);setEditing(true);}}><NotebookPen size={17}/></button>}{track&&tab!=='notes'&&<button type="button" className={pill+' ml-auto flex items-center gap-2'} onClick={openBrowser}>{tab==='chords'?'Buscar cifra':'Buscar letra'}<Music2 size={15}/></button>}</div></div>
     <div ref={readRef} className={'min-h-[280px] max-h-[52dvh] overflow-y-auto border-y border-white/10 p-5 '+(lightReader&&!editing&&material&&tab!=='notes'?'bg-white text-[#171717]':'bg-[#0d0b13] text-[#f5f5f5]')}>
      {editing?<div className="space-y-3"><textarea aria-label="Material musical autorizado" value={draft} onChange={e=>setDraft(e.target.value)} className="min-h-56 w-full rounded-xl border border-white/15 bg-white/5 p-3 text-base" placeholder="Cole a letra, cifra ou anotação que tem autorização para armazenar."/><div className="flex gap-2"><button className={pill} onClick={()=>setEditing(false)}>Cancelar</button><button disabled={!draft.trim()||busy||!connected} className="rounded-xl bg-violet-600 px-4 py-3 font-bold disabled:opacity-30" onClick={async()=>{if(await command('material',{trackId:track.id,kind:tab,text:draft}))setEditing(false);}}>Salvar no acervo</button></div></div>:material?<div className={'whitespace-pre-wrap break-words leading-relaxed '+(tab==='chords'?'font-mono':'')} style={{fontSize:font}}>{material}</div>:<div className="flex min-h-56 flex-col items-center justify-center gap-3 text-center"><Music2 className="text-violet-400" size={40}/><p className="font-semibold">Material ainda não cadastrado</p><p className="max-w-xs text-sm text-white/50">Consulte a referência externa ou salve um material autorizado para reutilizar em outros eventos.</p>{data.canControl&&track&&<button className={pill} onClick={()=>{setDraft('');setEditing(true);}}>Adicionar material</button>}</div>}
     </div>
     <div className="flex gap-3 p-4"><button className={pill} disabled={idx<=0||busy} onClick={()=>navigate(-1)}><ChevronLeft/></button><button className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-violet-600 py-4 font-bold disabled:opacity-30" disabled={idx<0||idx>=tracks.length-1||busy} onClick={()=>navigate(1)}>Próxima música <ChevronRight size={20}/></button></div>
    </section>
    <section className="rounded-[28px] border border-white/10 bg-[#14101e] p-4">
     <div className="mb-4 flex items-center justify-between gap-2"><div><div className="text-xs uppercase tracking-wider text-violet-300 font-bold">Roteiro</div><h2 className="text-xl font-bold">Sequência ao vivo</h2></div>{data.canControl&&<button disabled={locked} onClick={()=>setAdding(x=>!x)} className="rounded-2xl bg-violet-600 p-3 disabled:opacity-30" aria-label="Adicionar música"><Plus/></button>}</div>
     <button className={pill+' mb-3 w-full'} onClick={()=>{setLocalTrack(track?.id);setFollow(f=>!f);}}>{follow?'● Acompanhando líder · tocar para navegar livre':'Navegação livre · voltar ao líder'}</button>
     {adding&&<div className="mb-3 space-y-2 rounded-2xl bg-white/5 p-3">{[[title,setTitle,'Nome da música'],[artist,setArtist,'Artista (opcional)'],[moment,setMoment,'Momento / entrada']].map(([v,set,p])=><input key={p} aria-label={p} placeholder={p} value={v} onChange={e=>set(e.target.value)} className="w-full rounded-xl border border-white/10 bg-black/20 p-3"/>)}<button disabled={locked||!title.trim()} className="w-full rounded-xl bg-violet-600 p-3 font-bold disabled:opacity-30" onClick={async()=>{if(await command('add',{title,artist,moment})){setAdding(false);setTitle('');setArtist('');setMoment('');}}}>Inserir após a atual</button></div>}
     <div className="space-y-2">{tracks.map((t,i)=><div key={t.id} className={'flex items-center gap-2 rounded-2xl border p-2 '+(t.id===s.current_track_id?'border-violet-400/40 bg-violet-500/15':'border-white/5 bg-white/[.025]')}><button onClick={()=>choose(t)} className="min-w-0 flex-1 p-2 text-left"><div className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-violet-300">{i+1} · {t.moment||t.section}{t.id===s.current_track_id&&<Radio size={12}/>}</div><div className="mt-1 break-words font-semibold">{t.title}</div><div className="mt-1 text-xs text-white/50">{t.key||'Tom —'}{t.source==='live'?' · Adicionada ao vivo':''}{data.materials?.[songKey(t)]?.[tab]?' · Material salvo':''}</div></button>{data.canControl&&<div className="flex flex-col gap-1"><button aria-label={'Subir '+t.title} disabled={locked||i===0} className="rounded-lg border border-white/10 p-2 disabled:opacity-20" onClick={()=>command('move',{trackId:t.id,direction:-1})}><ChevronUp size={16}/></button><button aria-label={'Descer '+t.title} disabled={locked||i===tracks.length-1} className="rounded-lg border border-white/10 p-2 disabled:opacity-20" onClick={()=>command('move',{trackId:t.id,direction:1})}><ChevronDown size={16}/></button></div>}</div>)}</div>
    </section>
   </div>
   </>}
  </div>
  {focusReader&&!browser&&data&&track&&tab!=='notes'&&<LiveFocusReader track={track} material={material} kind={tab} font={font} light={lightReader} onTheme={toggleReaderTheme} onClose={()=>setFocusReader(false)} onNext={()=>navigate(1)} canNext={canNext} onSearch={openBrowser}/>}
  {browser&&browserIndex>=0&&<LyricsBrowserOverlay open items={browserItems} index={browserIndex} mode={browser.mode} storageKey="harmonics:live-music-browser" backLabel="Voltar ao Live" onIndexChange={i=>{const next=browserItems[i];if(next)setBrowser(b=>b?{...b,trackId:next.id}:null);}} onClose={()=>setBrowser(null)}/>}
 </main>;
}
