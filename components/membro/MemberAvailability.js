'use client';
import {useEffect,useRef,useState} from 'react';
import {CalendarDays,ChevronLeft,ChevronRight,Trash2} from 'lucide-react';
import {supabase} from '@/lib/supabase';
import {localDay} from '@/lib/membro/home-model.mjs';
import {dateInBlock,validateBlock} from '@/lib/contacts/availability-policy.mjs';
const fmt=d=>d.split('-').reverse().join('/');
const monthName=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});
const cell='min-h-10 rounded-lg text-xs font-semibold';
export default function MemberAvailability({workspaceId}){
  const today=localDay(),[month,setMonth]=useState(today.slice(0,7)),[start,setStart]=useState(''),[end,setEnd]=useState(''),[blocks,setBlocks]=useState([]),[busy,setBusy]=useState(true),[error,setError]=useState(''),[allowed,setAllowed]=useState(false),[conflicts,setConflicts]=useState([]),[removeId,setRemoveId]=useState(null);
  const alive=useRef(0);
  async function call(options={},id=''){
    const {data,error}=await supabase.auth.getSession();
    if(error||!data?.session?.access_token)throw Error('Sessão expirada.');
    const res=await fetch('/api/membro/availability?workspace='+encodeURIComponent(workspaceId)+(id?'&id='+encodeURIComponent(id):''),{...options,cache:'no-store',headers:{Authorization:'Bearer '+data.session.access_token,...options.headers}});
    const result=await res.json().catch(()=>({}));
    return {res,result};
  }
  async function load(seq){
    try{const {res,result}=await call();if(alive.current!==seq)return;
      if(res.status===403){setAllowed(false);setError('Seu cadastro não possui contato ativo vinculado.');return;}
      if(!res.ok)throw Error(result.error||'Falha ao carregar.');
      setBlocks(result.blocks||[]);setAllowed(true);setError('');
    }catch(e){if(alive.current===seq)setError(e.message);}
    finally{if(alive.current===seq)setBusy(false);}
  }
  useEffect(()=>{const seq=++alive.current;setBusy(true);void load(seq);return()=>{alive.current++;};},[workspaceId]);
  function choose(day){if(busy||!allowed||day<today)return;setConflicts([]);if(!start||end||day<start){setStart(day);setEnd('');}else setEnd(day);}
  function step(delta){const date=new Date(month+'-01T12:00:00Z');date.setUTCMonth(date.getUTCMonth()+delta);setMonth(date.toISOString().slice(0,7));}
  async function save(ack=false){
    if(busy||!allowed||!validateBlock(start,end||start,today))return;
    const seq=alive.current;setBusy(true);setError('');
    try{const {res,result}=await call({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({start_date:start,end_date:end||start,acknowledgeExisting:ack})});
      if(alive.current!==seq)return;
      if(res.status===409&&result.code==='EXISTING_COMMITMENTS'){setConflicts(result.conflicts||[]);return;}
      if(!res.ok)throw Error(result.error||'Falha ao bloquear.');
      setStart('');setEnd('');setConflicts([]);await load(seq);
    }catch(e){if(alive.current===seq)setError(e.message);}
    finally{if(alive.current===seq)setBusy(false);}
  }
  async function remove(id){
    if(busy)return;const seq=alive.current;setBusy(true);setError('');
    try{const {res,result}=await call({method:'DELETE'},id);if(alive.current!==seq)return;if(!res.ok)throw Error(result.error||'Falha ao liberar.');setRemoveId(null);await load(seq);}
    catch(e){if(alive.current===seq)setError(e.message);}finally{if(alive.current===seq)setBusy(false);}
  }
  const first=new Date(month+'-01T12:00:00Z'),last=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate();
  const days=[...Array(first.getUTCDay()).fill(null),...Array.from({length:last},(_,i)=>month+'-'+String(i+1).padStart(2,'0'))];
  return <div className="space-y-3">
    <p className="text-xs leading-5 text-white/65">Bloqueie um dia ou um período inteiro. Datas sem bloqueio não representam confirmação de presença.</p>
    <div className="rounded-xl border border-white/10 bg-white/[.03] p-3">
      <div className="mb-2 flex items-center justify-between"><button type="button" aria-label="Mês anterior" onClick={()=>step(-1)} className="grid h-11 w-11 place-items-center rounded-lg bg-white/5"><ChevronLeft size={18}/></button><p className="text-sm font-bold capitalize">{monthName.format(first)}</p><button type="button" aria-label="Próximo mês" onClick={()=>step(1)} className="grid h-11 w-11 place-items-center rounded-lg bg-white/5"><ChevronRight size={18}/></button></div>
      <div className="grid grid-cols-7 gap-1 text-center">
        {['D','S','T','Q','Q','S','S'].map((d,i)=><span key={i} className="py-1 text-[10px] text-white/50">{d}</span>)}
        {days.map((day,i)=>{if(!day)return <span key={'blank'+i}/>;const blocked=blocks.some(b=>dateInBlock(day,b)),selected=start&&day>=start&&day<=(end||start);return <button key={day} type="button" disabled={!allowed||busy||day<today} onClick={()=>choose(day)} aria-label={fmt(day)+(blocked?' indisponível':'')} aria-pressed={Boolean(selected)} className={cell+' '+(selected?'bg-violet-600 text-white':blocked?'bg-red-500/25 text-red-200':'bg-white/5 text-white')+' disabled:opacity-45'}>{Number(day.slice(-2))}</button>;})}
      </div>
      <p className="mt-2 text-[11px] text-red-200">Vermelho: indisponível · Roxo: seleção</p>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <label className="min-w-0 text-xs text-white/70">Início<input aria-label="Início do bloqueio" type="date" min={today} value={start} onChange={e=>{setStart(e.target.value);setEnd('');setConflicts([]);}} disabled={!allowed||busy} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-white/15 bg-[#191328] px-2 text-[16px] text-white"/></label>
      <label className="min-w-0 text-xs text-white/70">Fim (opcional)<input aria-label="Fim do bloqueio" type="date" min={start||today} value={end} onChange={e=>{setEnd(e.target.value);setConflicts([]);}} disabled={!allowed||busy} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-white/15 bg-[#191328] px-2 text-[16px] text-white"/></label>
    </div>
    <button type="button" disabled={busy||!allowed||!validateBlock(start,end||start,today)||conflicts.length>0} onClick={()=>save()} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 text-sm font-bold text-white disabled:opacity-40"><CalendarDays size={17}/> Bloquear {end&&end!==start?'período':'data'}</button>
    {conflicts.length>0&&<div role="alert" className="space-y-2 rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-100"><p className="font-bold">Você já está confirmado nestes eventos:</p>{conflicts.map(e=><p key={e.id}>{fmt(e.date)} · {e.name}</p>)}<p>O bloqueio não cancela a escala existente. Combine com o gestor.</p><button type="button" disabled={busy} onClick={()=>save(true)} className="min-h-11 w-full rounded-lg border border-amber-300/40 font-bold">Bloquear mesmo assim</button></div>}
    {error&&<p role="alert" className="text-xs text-red-200">{error} <button type="button" disabled={busy} onClick={()=>{setBusy(true);void load(alive.current);}} className="min-h-9 underline">Atualizar</button></p>}
    {busy&&<p role="status" className="text-xs text-white/50">Sincronizando…</p>}
    <div className="space-y-2"><p className="text-xs font-bold text-white/70">Meus bloqueios</p>{!blocks.length&&!busy&&allowed&&<p className="text-xs text-white/50">Nenhuma data bloqueada.</p>}{blocks.map(b=><div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 p-3"><p className="text-sm text-red-200">{fmt(b.start_date)}{b.end_date!==b.start_date?' a '+fmt(b.end_date):''}</p>{removeId===b.id?<div className="flex gap-2"><button type="button" disabled={busy} onClick={()=>remove(b.id)} className="min-h-10 text-xs font-bold text-red-200">Liberar</button><button type="button" onClick={()=>setRemoveId(null)} className="min-h-10 text-xs">Cancelar</button></div>:<button type="button" aria-label={'Liberar '+fmt(b.start_date)} disabled={busy} onClick={()=>setRemoveId(b.id)} className="grid h-11 w-11 place-items-center text-red-200"><Trash2 size={16}/></button>}</div>)}</div>
  </div>;
}
