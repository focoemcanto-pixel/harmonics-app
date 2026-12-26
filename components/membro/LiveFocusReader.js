'use client';
import {useEffect,useRef,useState,useCallback} from 'react';
import {createPortal} from 'react-dom';
import {trackReference} from '@/lib/live/session.mjs';
import {Minimize2,ChevronLeft,ChevronRight,Sun,Moon,Search} from 'lucide-react';

export default function LiveFocusReader({track,material,kind,font,light,onTheme,onClose,onNext,canNext,onPrev,canPrev,onSearch,onReference,onFirst,canFirst,resumeKey,instructions}){
 const [controls,setControls]=useState(true);
 const timer=useRef(null),reader=useRef(null),start=useRef(null),dialog=useRef(null);
 const reveal=useCallback(()=>{
  clearTimeout(timer.current);setControls(true);
  timer.current=setTimeout(()=>setControls(false),3500);
 },[]);
 useEffect(()=>{
  timer.current=setTimeout(()=>setControls(false),3500);
  return()=>clearTimeout(timer.current);
 },[]);
 const scrollKey=resumeKey&&track?resumeKey+':focus:'+track.id+':'+kind:'';
 useEffect(()=>{let y=0;try{if(scrollKey)y=Number(sessionStorage.getItem(scrollKey))||0;}catch{}reader.current?.scrollTo(0,y);},[track?.id,kind,scrollKey]);
 useEffect(()=>{
  const old=document.body.style.overflow, previous=document.activeElement;
  document.body.style.overflow='hidden';dialog.current?.focus({preventScroll:true});
  return()=>{document.body.style.overflow=old;previous?.focus?.({preventScroll:true});};
 },[]);
 useEffect(()=>{
  const key=e=>{if(e.key==='Escape'){e.preventDefault();onClose();}else if(e.key==='Tab')reveal();};
  window.addEventListener('keydown',key);
  return()=>window.removeEventListener('keydown',key);
 },[onClose,reveal]);
 const toggle=()=>{
  clearTimeout(timer.current);
  if(controls)setControls(false);else reveal();
 };
 const palette=light?'bg-white text-[#171717]':'bg-black text-[#f5f5f5]';
 const button='flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 py-2 font-semibold text-sm disabled:opacity-30 active:scale-[.98] '+(light?'bg-black/[.06] text-black':'bg-white/10 text-white');
 if(typeof document==='undefined')return null;
 return createPortal(<div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Leitura em tela cheia" className={'fixed inset-0 z-[250] flex h-[100dvh] flex-col '+palette}>
  <div ref={reader} tabIndex={0} role="region" aria-label="Letra em tela cheia" onScroll={e=>{try{if(scrollKey)sessionStorage.setItem(scrollKey,String(e.currentTarget.scrollTop));}catch{}}} className="min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-violet-300 px-[max(16px,env(safe-area-inset-left))] pt-[max(24px,env(safe-area-inset-top))] pb-4 sm:px-8 md:px-12"
   onPointerDown={e=>{start.current={x:e.clientX,y:e.clientY};}}
   onPointerCancel={()=>{start.current=null;}}
   onPointerUp={e=>{const p=start.current;start.current=null;if(p&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<12&&!(window.getSelection()?.toString()))toggle();}}>
   {(track?.notes||trackReference(track)||instructions?.general_notes)&&<div className="mx-auto mb-4 max-w-5xl space-y-2 rounded-xl border border-amber-500/40 p-3 text-sm"><div className="font-bold">{track?.title}</div>{track?.notes&&<p className="whitespace-pre-wrap break-words"><strong>Observação da noiva:</strong> {track.notes}</p>}{instructions?.general_notes&&<details><summary>Orientações gerais da noiva</summary><p className="whitespace-pre-wrap break-words">{instructions.general_notes}</p></details>}{trackReference(track)&&<button type="button" onPointerDown={e=>e.stopPropagation()} className="inline-flex min-h-11 items-center underline" onClick={()=>onReference?.(track)}>Vídeo de referência ▶</button>}</div>}
   {material?<div className={'mx-auto max-w-5xl whitespace-pre-wrap break-words '+(kind==='chords'?'font-mono leading-[1.45]':'leading-[1.5]')} style={{fontSize:font}}>{material}</div>:<div className="flex min-h-[65dvh] flex-col items-center justify-center gap-4 text-center"><div className="text-xl font-semibold">{track?.title}</div><p className="opacity-60 text-sm">{kind==='chords'?'Cifra':'Letra'} ainda não cadastrada.</p><button type="button" className={button} onPointerDown={e=>e.stopPropagation()} onClick={onSearch}><Search size={18}/> {kind==='chords'?'Buscar cifra':'Buscar letra'}</button><button type="button" className={button} onPointerDown={e=>e.stopPropagation()} onClick={onClose}>Voltar ao Live</button></div>}
  </div>
  <div className={'flex shrink-0 justify-center px-3 pt-2 pb-[calc(12px+env(safe-area-inset-bottom))] transition-opacity duration-200 focus-within:opacity-100 focus-within:pointer-events-auto '+(controls?'opacity-100':'pointer-events-none opacity-0')}>
   <div className={'flex w-full max-w-sm items-center gap-1 rounded-[20px] border p-1 shadow-xl backdrop-blur-lg '+(light?'border-black/10 bg-white/95':'border-white/15 bg-[#171717]/95')} onFocus={()=>{clearTimeout(timer.current);setControls(true);}} onBlur={reveal}>
    <button type="button" className={button} onClick={e=>{onTheme();if(e.detail>0)e.currentTarget.blur();reveal();}} aria-label={light?'Modo escuro':'Modo claro'} title={light?'Modo escuro':'Modo claro'}>{light?<Moon size={20}/>:<Sun size={20}/>}</button>
    <button type="button" className={button} onClick={onClose} aria-label="Minimizar leitura e voltar ao Live" title="Voltar ao Live"><Minimize2 size={20}/></button>
    <button type="button" disabled={!canFirst} onClick={e=>{onFirst?.();reader.current?.scrollTo(0,0);if(e.detail>0)e.currentTarget.blur();reveal();}} className={button} aria-label="Primeira música">|‹</button>
    <button type="button" disabled={!canPrev} onClick={e=>{onPrev();if(e.detail>0)e.currentTarget.blur();reveal();}} className={button} aria-label="Música anterior"><ChevronLeft size={20}/></button>
    <button type="button" disabled={!canNext} onClick={e=>{onNext();if(e.detail>0)e.currentTarget.blur();reveal();}} className={button+' min-w-0 flex-1'} aria-label="Próxima música">Próxima <ChevronRight size={20}/></button>
   </div>
  </div>
 </div>,document.body);
}
