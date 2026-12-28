'use client';
import {useEffect,useId,useRef} from 'react';
import {X} from 'lucide-react';

const FOCAVEIS='button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[href],[tabindex]:not([tabindex="-1"])';

// Folha do Live (roteiro, palco, orientações, formulários, confirmação): diálogo modal com foco preso,
// fecha no fundo, no X e no Esc (o Esc é tratado no MemberLive, que sabe qual folha está por cima).
export default function FolhaLive({title,sub,onClose,children,className='',closeLabel='Fechar',alert=false}){
 const corpo=useRef(null),id=useId();
 useEffect(()=>{
  const anterior=document.activeElement,el=corpo.current;
  (el?.querySelector('[data-autofocus]')||el)?.focus({preventScroll:true});
  return()=>{if(anterior&&document.contains(anterior))anterior.focus?.({preventScroll:true});};
 },[]);
 const prender=e=>{
  if(e.key!=='Tab'||!corpo.current)return;
  const f=[...corpo.current.querySelectorAll(FOCAVEIS)];if(!f.length)return;
  const a=f[0],z=f[f.length-1];
  if(e.shiftKey&&(document.activeElement===a||document.activeElement===corpo.current)){e.preventDefault();z.focus();}
  else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus();}
 };
 return <div className={'lv-folha '+className} onKeyDown={prender}>
  <div className="lv-folha-fundo" aria-hidden="true" onClick={onClose}/>
  <div ref={corpo} className="lv-folha-corpo" role={alert?'alertdialog':'dialog'} aria-modal="true" aria-labelledby={id} tabIndex={-1}>
   <div className="lv-folha-cab">
    <h2 id={id}>{title}</h2>
    {sub?<p className="lv-folha-sub">{sub}</p>:null}
    <button type="button" className="lv-x" onClick={onClose} aria-label={closeLabel}><X size={20} aria-hidden="true"/></button>
   </div>
   <div className="lv-folha-rolar">{children}</div>
  </div>
 </div>;
}
