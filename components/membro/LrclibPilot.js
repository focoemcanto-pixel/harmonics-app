'use client';
import {useRef,useState} from 'react';
import {Search,ExternalLink,Music2,CheckCircle2} from 'lucide-react';
import {songKey} from '@/lib/live/session.mjs';

const fmt=s=>Number.isFinite(s)&&s>0?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'—';
export default function LrclibPilot({tracks,materials,connected,onLookup}){
 const [results,setResults]=useState({}),[running,setRunning]=useState(false),[message,setMessage]=useState(''),[progress,setProgress]=useState('');
 const active=useRef(false);
 const pending=[...new Map(tracks.filter(t=>!materials?.[songKey(t)]?.lyrics).map(t=>[songKey(t),t])).values()];
 async function scan(list){
  if(active.current||!connected||!list.length)return;
  active.current=true;setRunning(true);setMessage('');
  let checked=0,matched=0;
  try{
   for(const track of list.slice(0,20)){
    setProgress((checked+1)+'/'+Math.min(20,list.length)+' · '+track.title);
    try{
     const versions=await onLookup(track.id);
     setResults(old=>({...old,[track.id]:{versions}}));checked++;if(versions.length)matched++;
    }catch(e){
     setResults(old=>({...old,[track.id]:{error:e.message}}));setMessage('Consulta interrompida: '+e.message);break;
    }
    await new Promise(resolve=>setTimeout(resolve,450));
   }
   if(checked)setMessage(old=>checked+' músicas consultadas · '+matched+' com possíveis versões.'+(old?' '+old:''));
  }finally{active.current=false;setRunning(false);setProgress('');}
 }
 return <section className="rounded-2xl border border-violet-400/20 bg-[#15101e] p-4">
  <div className="flex items-center gap-2"><Music2 size={18} className="text-violet-300"/><h2 className="font-semibold">LRCLIB · piloto de versões</h2></div>
  <p className="mt-1 text-sm text-white/60">Localize as gravações que têm letras disponíveis. A consulta não importa nem salva o texto enquanto a licença não for confirmada.</p>
  <button type="button" onClick={()=>scan(pending.filter(t=>!results[t.id]?.versions))} disabled={running||!connected||!pending.some(t=>!results[t.id]?.versions)} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-3 text-sm font-semibold disabled:opacity-35"><Search size={18}/>{running?'Consultando…':'Pesquisar até 20 pendências'}</button>
  {progress&&<p role="status" className="mt-2 text-xs text-violet-200">{progress}</p>}
  {message&&<p role="status" className="mt-2 text-sm text-white/70">{message}</p>}
  <div className="mt-3 divide-y divide-white/10">{pending.slice(0,300).map(t=>{
   const r=results[t.id];
   return <div key={t.id} className="py-3">
    <div className="flex items-center gap-2"><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{t.title}</p><p className="truncate text-xs text-white/50">{t.artist||'Artista não informado'}</p></div><button type="button" disabled={running||!connected} onClick={()=>scan([t])} aria-label={'Pesquisar versões de '+t.title} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 disabled:opacity-35"><Search size={17}/></button></div>
    {r?.error&&<p className="mt-2 text-xs text-amber-200">{r.error}</p>}
    {r?.versions?.length===0&&<p className="mt-2 text-xs text-white/50">Nenhuma versão compatível encontrada.</p>}
    {r?.versions?.map(v=><div key={v.id} className="mt-2 rounded-xl border border-white/10 bg-black/20 p-3">
      <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><p className="break-words text-sm font-medium">{v.title}</p><p className="break-words text-xs text-white/50">{v.artist}{v.album?' · '+v.album:''} · {fmt(v.duration)}</p></div><a href={'https://lrclib.net/search/'+encodeURIComponent(v.title+' '+v.artist)} target="_blank" rel="noopener noreferrer" aria-label="Consultar versão na LRCLIB" className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-white/10"><ExternalLink size={16}/></a></div>
      <p className={'mt-2 flex items-center gap-1 text-xs '+(v.match==='title_artist'?'text-emerald-300':'text-amber-200')}>{v.match==='title_artist'&&<CheckCircle2 size={13}/>} {v.match==='title_artist'?'Título e artista coincidem · conferir gravação':'Versão exige conferência'} · {v.hasPlainLyrics?'Letra disponível':'Letra sincronizada'}</p>
    </div>)}
   </div>;
  })}</div>
  {!pending.length&&<p className="mt-3 text-sm text-emerald-300">Todas as músicas possuem letra no acervo.</p>}
 </section>;
}
