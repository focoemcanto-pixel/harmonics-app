'use client';
import {useEffect,useRef} from 'react';
import {ArrowLeft,BookOpen,Heart,Music2,Play,ChevronDown} from 'lucide-react';
import {buildReviewModel,safeReviewReference} from '@/lib/cliente/full-repertoire-review.mjs';
import {formatLongDateBR} from '@/lib/cliente/repertorio';
export function ClientReviewButton({onClick,className='',label='Conferir repertório completo'}) {
 return <button type="button" onClick={onClick} className={'flex min-h-14 w-full items-center justify-between gap-3 rounded-[20px] bg-[#39264f] px-4 py-3 text-left text-white shadow-[0_10px_25px_rgba(57,38,79,0.15)] transition active:scale-[0.99] '+className}><BookOpen size={21}/><span className="flex-1"><span className="block text-[14px] font-bold">{label}</span><span className="block text-xs text-white/65">Músicas, momentos e orientações</span></span><span aria-hidden="true">→</span></button>;
}
function Detail({label,value}){return <div className="rounded-xl bg-[#faf6ef] p-3"><p className="text-[10px] font-bold uppercase tracking-wider text-[#806847]">{label}</p><p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-[#453b38]">{value}</p></div>;}
function MusicRow({row,index}){
 const ref=safeReviewReference(row);
 const title=row.title||row.referenceTitle||'Música a definir';
 const desc=[row.artists,row.genres,row.group,row.channel].filter(Boolean);
 const label=row.label||row.who||row.moment;
 const additional=[row.who,row.moment].filter(x=>x&&x!==label);
 return <div className="space-y-2 border-b border-[#ece5dc] py-4 last:border-0">
  <div className="flex items-start gap-3">
   <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#f0eaf6] text-xs font-bold text-[#74549d]">{String(index+1).padStart(2,'0')}</div>
   <div className="min-w-0 flex-1">
    {label&&<p className="text-xs font-medium text-[#856d59]">{label}</p>}
    <p className="mt-1 break-words text-[15px] font-bold text-[#30243d]">{title}</p>
    {additional.length>0&&<p className="mt-1 break-words text-xs text-[#796b65]">{[...new Set(additional)].join(' · ')}</p>}
    {desc.length>0&&<p className="mt-1 break-words text-xs text-[#796b65]">{[...new Set(desc)].join(' · ')}</p>}
    {row.referenceTitle&&row.referenceTitle!==title&&<p className="mt-1 break-words text-xs text-[#796b65]">Referência: {row.referenceTitle}</p>}
   </div>
   {ref&&<a href={ref} target="_blank" rel="noopener noreferrer" aria-label={'Ouvir referência de '+title} className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#e8dff1] bg-[#f7f2fb] text-[#74549d]"><Play size={18}/></a>}
  </div>
  {row.notes&&<Detail label="Observações" value={row.notes}/>}
 </div>;
}
export default function ClientFullRepertoireReview({data,snapshot,open,onClose,preview=false}){
 const dialog=useRef(null);
 const back=useRef(null);
 const repertoire=data?.repertorio||{};
 const isWedding=repertoire.isWedding!==false&&repertoire.initialState?.mode!=='custom';
 const model=buildReviewModel(snapshot,{isWedding,anteIncluded:repertoire.temAntessala===true,antePending:repertoire.antesalaRequestedByClient===true&&String(repertoire.antesalaRequestStatus).toLowerCase()==='pending',anteMinutes:repertoire.antesalaDurationMinutes,receptionIncluded:repertoire.temReceptivo===true,receptionHours:repertoire.receptivoContratadoHoras});
 useEffect(()=>{
  if(!open||!dialog.current)return;
  const node=dialog.current,previous=document.activeElement,html=document.documentElement.style.overflow,body=document.body.style.overflow;
  node.showModal();document.documentElement.style.overflow='hidden';document.body.style.overflow='hidden';back.current?.focus();
  return()=>{if(node.open)node.close();document.documentElement.style.overflow=html;document.body.style.overflow=body;if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});};
 },[open]);
 if(!open)return null;
 return <dialog ref={dialog} aria-labelledby="full-review-title" onCancel={e=>{e.preventDefault();onClose();}} className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none overflow-hidden border-0 bg-[#f8f5f0] p-0 text-[#30243d] backdrop:bg-black/50 sm:m-auto sm:h-[92dvh] sm:max-w-[600px] sm:rounded-[28px]">
  <div className="flex h-full flex-col">
   <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[#e9e0d5] bg-white px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))]">
    <button ref={back} type="button" onClick={onClose} className="flex min-h-11 items-center gap-2 text-sm font-semibold text-[#684c88]"><ArrowLeft size={19}/> Voltar ao painel</button><span className="text-xs font-semibold text-[#806847]">Harmonics</span>
   </header>
   <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
    <section className="border-b border-[#e9e0d5] bg-[#f7f3ed] px-5 py-9 text-center">
     <Heart size={26} className="mx-auto text-[#ac936a]"/>
     <p className="mt-3 text-[10px] font-semibold uppercase tracking-[.22em] text-[#947b57]">{isWedding?'A trilha sonora do nosso sim':'A trilha sonora do seu evento'}</p>
     <h1 id="full-review-title" className="mt-3 break-words text-[27px] font-black leading-tight">{data?.eventoTitulo||data?.clienteNome||'Seu evento'}</h1>
     {data?.dataEvento&&<p className="mt-2 text-sm text-[#857a73]">{formatLongDateBR(data.dataEvento)}</p>}
     <p className="mt-3 text-xs text-[#806847]">{preview?'Prévia das escolhas atuais · antes de salvar':'Repertório registrado · somente leitura'}</p>
    </section>
    <div className="space-y-4 px-4 pt-5">
     <div className="flex items-center justify-between rounded-2xl border border-[#e9e0d5] bg-white p-4"><div><p className="font-bold">Roteiro musical</p><p className="mt-1 text-xs text-[#796b65]">{model.populated} seções com informações</p></div><div className="text-right"><p className="text-xl font-black text-[#684c88]">{model.songCount}</p><p className="text-xs text-[#796b65]">Músicas e referências</p></div></div>
     {model.sections.map(s=><details key={s.key} open className="group overflow-hidden rounded-[22px] border border-[#e9e0d5] bg-white">
      <summary className="flex cursor-pointer list-none items-center gap-3 bg-[#f3eef8] p-4 [&::-webkit-details-marker]:hidden"><Music2 size={19} className="shrink-0 text-[#74549d]"/><span className="min-w-0 flex-1"><span className="block font-bold">{s.title}</span><span className="block text-xs text-[#796b65]">{s.subtitle}</span></span><ChevronDown size={18} className="shrink-0 text-[#74549d] group-open:rotate-180"/></summary>
      <div className="space-y-3 px-4 py-3">{s.details.map((d,i)=><Detail key={i} {...d}/>)}{s.rows.map((r,i)=><MusicRow key={i} row={r} index={i}/>)}{!s.details.length&&!s.rows.length&&<p className="py-2 text-sm text-[#796b65]">Nenhuma escolha registrada nesta seção.</p>}</div>
     </details>)}
     <p className="text-center text-xs leading-5 text-[#796b65]">Conferir o repertório não altera suas escolhas, não envia mensagens e não finaliza o preenchimento.</p>
    </div>
   </main>
   <footer className="shrink-0 border-t border-[#e9e0d5] bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]"><button type="button" onClick={onClose} className="min-h-12 w-full rounded-2xl bg-[#39264f] px-4 font-bold text-white">Voltar ao painel</button></footer>
  </div>
 </dialog>;
}
