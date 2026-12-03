'use client';
import {useState} from 'react';
import {repertoireShareTitle,sharePathFromPdf} from '@/lib/share/preview.mjs';
export default function ShareRepertoireButton({pdfUrl,date}){
  const [status,setStatus]=useState('');
  const path=sharePathFromPdf(pdfUrl);
  if(!path)return null;
  async function share(){
    const title=repertoireShareTitle(date),url=new URL(path,window.location.origin).href;
    setStatus('');
    try{
      if(navigator.share){await navigator.share({title,text:title,url});return;}
      if(!navigator.clipboard?.writeText){setStatus('Não foi possível compartilhar neste navegador. Abra o PDF para copiar o endereço.');return;}
      await navigator.clipboard.writeText(title+'\n'+url);setStatus('Link copiado.');
    }catch(error){if(error?.name!=='AbortError')setStatus('Não foi possível compartilhar. Tente novamente.');}
  }
  return <div><button type="button" onClick={share} className="flex min-h-12 w-full items-center justify-center rounded-[20px] border border-violet-200 bg-white px-4 py-3 text-sm font-bold text-violet-700">Compartilhar PDF do repertório</button>{status&&<p role="status" className="mt-2 text-center text-xs text-violet-700">{status}</p>}</div>;
}
