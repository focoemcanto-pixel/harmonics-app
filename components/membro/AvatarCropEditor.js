'use client';
import {useEffect,useRef,useState} from 'react';
import {avatarCrop} from '@/lib/contacts/avatar-crop.mjs';
export default function AvatarCropEditor({file,onCancel,onConfirm,busy,uploadError}){
  const [src,setSrc]=useState(''),[dims,setDims]=useState(null),[zoom,setZoom]=useState(1),[x,setX]=useState(.5),[y,setY]=useState(.5),[error,setError]=useState('');
  const drag=useRef(null),dialog=useRef(null);
  useEffect(()=>{const url=URL.createObjectURL(file);setSrc(url);setDims(null);return()=>URL.revokeObjectURL(url);},[file]);
  useEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return()=>{if(el?.open)el.close();};},[]);
  const rect=dims?avatarCrop(dims.w,dims.h,zoom,x,y):null;
  function move(e){
    if(!drag.current||!rect||busy)return;
    const d=drag.current,dx=e.clientX-d.px,dy=e.clientY-d.py;
    const bound=v=>Math.max(0,Math.min(1,v));
    if(dims.w>rect.size)setX(bound(d.x-dx*rect.size/d.side/(dims.w-rect.size)));
    if(dims.h>rect.size)setY(bound(d.y-dy*rect.size/d.side/(dims.h-rect.size)));
  }
  return <dialog ref={dialog} onCancel={e=>{e.preventDefault();if(!busy)onCancel();}} className="fixed inset-0 m-auto w-[calc(100%-24px)] max-w-[400px] max-h-[90dvh] overflow-y-auto rounded-3xl border border-violet-300/20 bg-[#1b142c] p-5 text-white backdrop:bg-black/75">
    <h2 className="text-xl font-black">Ajustar foto</h2>
    <p className="mt-1 text-sm text-white/65">Arraste para enquadrar seu rosto. Ajuste o zoom se necessário.</p>
    <div className="relative mx-auto my-4 aspect-square w-full max-w-[280px] touch-none select-none overflow-hidden rounded-full border-2 border-violet-300 bg-black"
      onPointerDown={e=>{if(!rect||busy)return;e.currentTarget.setPointerCapture?.(e.pointerId);drag.current={px:e.clientX,py:e.clientY,x,y,side:e.currentTarget.clientWidth};}}
      onPointerMove={move} onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}>
      {src&&<img draggable={false} alt="Prévia do enquadramento" src={src} onLoad={e=>{const {naturalWidth:w,naturalHeight:h}=e.currentTarget;if(!w||!h||w*h>64e6){setError('Imagem grande demais. Selecione outra.');return;}setDims({w,h});}} onError={()=>setError('Não foi possível abrir esta foto neste dispositivo. Selecione outra foto JPEG ou PNG.')} className="pointer-events-none absolute max-w-none" style={rect?{width:100*dims.w/rect.size+'%',height:100*dims.h/rect.size+'%',left:-100*rect.x/rect.size+'%',top:-100*rect.y/rect.size+'%'}:{opacity:0}}/>}
    </div>
    <label className="block text-sm font-semibold">Zoom <input type="range" min="1" max="4" step=".05" value={zoom} disabled={busy} onChange={e=>setZoom(Number(e.target.value))} className="mt-2 block w-full accent-violet-500"/></label>
    <button type="button" disabled={busy} onClick={()=>{setZoom(1);setX(.5);setY(.5);}} className="mt-2 min-h-10 text-xs font-semibold text-violet-200">Centralizar foto</button>
    {(error||uploadError)&&<p role="alert" className="text-sm text-red-200">{error||uploadError}</p>}
    <div className="mt-4 grid grid-cols-2 gap-2"><button type="button" disabled={busy} onClick={onCancel} className="min-h-12 rounded-xl border border-white/15 text-sm font-bold">Cancelar</button><button type="button" disabled={!rect||busy||Boolean(error)} onClick={()=>onConfirm({zoom,x,y})} className="min-h-12 rounded-xl bg-violet-600 text-sm font-bold disabled:opacity-40">{busy?'Salvando…':'Salvar foto'}</button></div>
  </dialog>;
}
