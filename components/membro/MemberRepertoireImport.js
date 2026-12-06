'use client';
import {useRef,useState,useEffect} from 'react';
import {FileUp,Sparkles,Search,Check,ChevronLeft,ExternalLink,Trash2,Plus,Music2,ChevronUp,ChevronDown} from 'lucide-react';
import {referenceQuery,chooseReference} from '@/lib/repertorio/import-draft.mjs';
const field='w-full min-h-11 rounded-xl border border-white/10 bg-[#241b3d] px-3 py-2 text-sm text-white';
const small='inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-semibold disabled:opacity-40';
const primary='flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-3 text-sm font-bold disabled:opacity-40';
export default function MemberRepertoireImport({item,workspaceId,onBack,onSaved}){
 const [source,setSource]=useState(''),[file,setFile]=useState(null),[draft,setDraft]=useState(null),[busy,setBusy]=useState(false),[searching,setSearching]=useState(''),[error,setError]=useState(''),[reviewed,setReviewed]=useState(false),[notice,setNotice]=useState('');
 const [editing,setEditing]=useState(false),[referenceIndex,setReferenceIndex]=useState(null),[referenceText,setReferenceText]=useState('');
 const seq=useRef(0),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;seq.current++;};},[]);
 const eventId=item?.eventId;
 const headers=workspaceId?{'x-workspace-id':workspaceId}:{};
 const moveRow=(index,delta)=>{setReviewed(false);setDraft(d=>{const rows=[...d.rows];const target=index+delta;if(target<0||target>=rows.length||rows[index].section!==rows[target].section)return d;[rows[index],rows[target]]=[rows[target],rows[index]];return {...d,rows};});};
 const patch=(index,changes)=>{setReviewed(false);setDraft(d=>({...d,rows:d.rows.map((r,i)=>i===index?{...r,...changes}:r)}));};
 async function request(payload){
  const isForm=payload instanceof FormData;
  const res=await fetch('/api/membro/repertoire-import',{method:'POST',headers:{...headers,...(isForm?{}:{'Content-Type':'application/json'})},body:isForm?payload:JSON.stringify(payload),cache:'no-store'});
  const p=await res.json().catch(()=>({}));if(!res.ok||!p.ok)throw Error(p.error||'Não foi possível concluir a importação.');return p;
 }
 async function fetchReferences(row,override){
  const query=override?.trim()||referenceQuery(row);
  if(!query.trim())return [];
  const res=await fetch('/api/youtube/search?q='+encodeURIComponent(query),{cache:'no-store',signal:AbortSignal.timeout(10000)});
  const p=await res.json().catch(()=>({}));if(!res.ok||!p.ok)throw Error('Busca YouTube indisponível.');
  return (p.items||[]).filter(x=>/^[\w-]{11}$/.test(x.videoId||'')).map(x=>({...x,source:'YouTube'}));
 }
 async function autoReferences(rows,generation){
  setSearching('Buscando referências que faltam…');
  let queried=0,failures=0;const cache=new Map();
  try{
   for(let i=0;i<rows.length;i++){
    if(!alive.current||generation!==seq.current)break;
    const r=rows[i];
    if(r.videoId||r.referenceNeedsReview)continue;
    const known=chooseReference(r,r.candidates);
    if(known){setDraft(d=>({...d,rows:d.rows.map((x,j)=>j===i&&!x.videoId?{...x,videoId:known.videoId,referenceTitle:known.title,referenceChannel:known.channelTitle||''}:x)}));continue;}
    if(r.candidates?.some(c=>c.score>=60))continue;
    const query=referenceQuery(r).toLowerCase();
    if(!cache.has(query)&&queried>=10)continue;
    try{
     let candidates=cache.get(query);
     if(!candidates){queried++;candidates=await fetchReferences(r);cache.set(query,candidates);}
     if(!alive.current||generation!==seq.current)break;
     setDraft(d=>({...d,rows:d.rows.map((x,j)=>{if(j!==i)return x;const all=[...new Map([...(x.candidates||[]),...candidates].map(c=>[c.videoId,c])).values()];const chosen=chooseReference(x,all);return {...x,candidates:all,...(chosen?{videoId:chosen.videoId,referenceTitle:chosen.title,referenceChannel:chosen.channelTitle||''}:{})};})}));
    }catch{failures++;if(failures>=2)break;}
   }
   if(alive.current&&generation===seq.current&&(failures||queried>=10))setNotice('Algumas referências podem estar pendentes. Abra a edição para completar as buscas por música.');
  }finally{if(alive.current&&generation===seq.current)setSearching('');}
 }
 async function interpret(useAi=false){
  if(busy||searching||!source.trim()&&!file)return;
  const generation=++seq.current;
  setBusy(true);setError('');setNotice('');setReviewed(false);
  try{
   let p;
   if(file&&!source.trim()){const form=new FormData();form.append('file',file);form.append('eventId',eventId);form.append('useAi',String(useAi));p=await request(form);}
   else p=await request({eventId,text:source,useAi});
   if(!alive.current||generation!==seq.current)return;
   setSource(p.sourceText||source);setFile(null);setDraft(p.draft);setEditing(false);setReferenceIndex(null);
   if(p.needsAi)setNotice(p.draft.rows.length?'Alguns trechos precisam de conferência. Confira as músicas e as orientações preservadas.':'O texto foi extraído, mas nenhum momento musical foi reconhecido. Revise o texto ou adicione as músicas. A IA é opcional.');
   if(p.draft.rows.some(row=>!row.videoId&&!row.referenceNeedsReview))await autoReferences(p.draft.rows,generation);
  }catch(e){if(alive.current)setError(e.message);}
  finally{if(alive.current)setBusy(false);}
 }
 async function searchRow(index,query){
  if(busy||searching)return;
  const row=draft.rows[index];setSearching(row.title||'Música');setError('');
  try{const found=await fetchReferences(row,query);if(alive.current)patch(index,{candidates:[...new Map([...(row.candidates||[]),...found].map(c=>[c.videoId,c])).values()]});}
  catch(e){if(alive.current)setError(e.message);}
  finally{if(alive.current)setSearching('');}
 }
 async function save(){
  if(!reviewed||busy||searching||!draft?.rows.length)return;
  setBusy(true);setError('');
  try{await request({action:'save',eventId,draft,reviewed:true});if(alive.current)onSaved?.();}
  catch(e){if(alive.current)setError(e.message);}
  finally{if(alive.current)setBusy(false);}
 }
 return <div className="space-y-3 pb-4">
  <button type="button" onClick={onBack} disabled={busy||!!searching} className={small}><ChevronLeft size={16}/> Voltar ao repertório</button>
  <div className="rounded-2xl border border-violet-300/20 bg-[#21183a] p-4">
   <div className="flex items-center gap-2 text-violet-200"><FileUp size={18}/><h2 className="font-bold">Importar repertório</h2></div>
   <p className="mt-2 text-sm text-white/60">Cole a mensagem da assessoria ou importe um PDF. O resultado será um rascunho, nunca um envio automático.</p>
   <label className="mt-4 block text-xs font-semibold text-white/70">PDF (até 10 MB)<input type="file" accept=".pdf,application/pdf" disabled={busy||!!searching} onChange={e=>{setFile(e.target.files?.[0]||null);setSource('');setDraft(null);setReviewed(false);}} className="mt-1 block w-full rounded-xl border border-dashed border-white/20 p-3 text-xs text-white/70"/></label>
   {file&&<p className="mt-1 text-xs text-violet-200">{file.name}</p>}
   <textarea aria-label="Texto do repertório" placeholder="Cole o roteiro ou as músicas aqui…" value={source} disabled={busy||!!searching} onChange={e=>{setSource(e.target.value);setFile(null);setDraft(null);setReviewed(false);}} maxLength={24000} className={field+' mt-3 min-h-32'}/>
   <button type="button" disabled={busy||!!searching||!source.trim()&&!file} onClick={()=>interpret(false)} className={primary+' mt-3'}><FileUp size={17}/>{busy?'Preparando…':'Organizar repertório'}</button>
   <button type="button" disabled={busy||!!searching||!source.trim()&&!file} onClick={()=>interpret(true)} className={small+' mt-2 w-full'}><Sparkles size={15}/> Interpretar com IA</button>
   <p className="mt-2 text-[11px] text-white/45">A leitura estruturada não usa IA. O botão de IA usa a integração OpenAI existente para documentos difíceis e pode consumir créditos. O PDF usa o serviço de leitura já existente.</p>
  </div>
  {error&&<p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
  {notice&&<p role="status" className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-200">{notice}</p>}
  {searching&&<p role="status" className="text-xs text-violet-200">{searching}</p>}
  {draft&&<div className="space-y-3">
   <div className="rounded-2xl border border-white/10 p-3"><h3 className="font-bold">Conferência · {draft.rows.length} músicas</h3><p className="mt-1 text-xs text-white/50">Referências inequívocas são pré-selecionadas. Toque na música para ouvir no YouTube e confira a versão; as demais ficam pendentes.</p>
   {(draft.warnings||[]).map((w,i)=><p key={i} className="mt-2 text-xs text-amber-200">• {w}</p>)}</div>
   {!!draft.rows.length&&<div className="space-y-3">
    <p className="text-xs font-bold uppercase tracking-wider text-violet-200">Prévia da grade Harmonics</p>
    {['cortejo','cerimonia','saida'].map(section=>{
      const list=draft.rows.map((row,index)=>({row,index})).filter(x=>x.row.section===section);
      if(!list.length)return null;
      return <div key={section} className="space-y-2"><div className="px-1 text-[13px] font-black uppercase tracking-wide text-violet-300">{{cortejo:'Cortejo',cerimonia:'Cerimônia',saida:'Saída'}[section]} · {list.length}</div>
      {list.map(({row,index},i)=>{
        const choose=(c)=>patch(index,{videoId:c.videoId,referenceTitle:c.title,referenceChannel:c.channelTitle||''});
        return <div key={index} className="space-y-2">
          <div className="rounded-[18px] border border-white/10 bg-[#1e1535] px-4 py-4"><div className="flex items-start gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-violet-300/15 bg-violet-400/10 text-xs font-black text-violet-100">{String(index+1).padStart(2,'0')}</span><div className="min-w-0 flex-1"><p className="break-words text-[11px] font-extrabold uppercase text-violet-200/60">{row.moment||'Momento a definir'}</p>{row.videoId?<a className="mt-1 block break-words text-[17px] font-black text-white underline" href={'https://www.youtube.com/watch?v='+row.videoId} target="_blank" rel="noopener noreferrer">{row.title||'Música a definir'}</a>:<p className="mt-1 break-words text-[17px] font-black">{row.title||'Música a definir'}</p>}{row.artist&&<p className="mt-1 text-xs text-white/60">{row.artist}</p>}{row.notes&&<p className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-black/10 p-2 text-xs text-white/70">{row.notes}</p>}</div></div></div>
          <div className="rounded-xl border border-white/10 p-2">
            <button type="button" className={small+' w-full'} onClick={()=>{setReferenceIndex(referenceIndex===index?null:index);setReferenceText(referenceQuery(row));}}><Music2 size={16}/>{row.videoId?'Conferir ou trocar referência':row.candidates?.length?'Conferir referências sugeridas':'Buscar referência pendente'}</button>
            {row.videoId&&<p className="mt-1 text-xs text-violet-200">{row.referenceTitle||'Referência selecionada'} {row.referenceChannel?' · '+row.referenceChannel:''}</p>}
            {referenceIndex===index&&<div className="mt-2 space-y-2">
              <div className="flex gap-2"><input className={field+' flex-1 min-w-0'} aria-label="Pesquisar música no YouTube" value={referenceText} onChange={e=>setReferenceText(e.target.value)} disabled={busy||!!searching}/><button type="button" className={small} disabled={busy||!!searching||!referenceText.trim()} onClick={()=>searchRow(index,referenceText)}><Search size={16}/> Buscar</button></div>
              {(row.candidates||[]).map(c=><div key={c.videoId} className="flex items-center gap-2 rounded-xl border border-white/10 p-2"><a href={'https://www.youtube.com/watch?v='+c.videoId} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 break-words text-left text-xs"><span className="block font-semibold">{c.title}</span><span className="text-white/60">{c.source} · {c.channelTitle||''} · Ouvir</span></a><button type="button" className={small} disabled={busy||!!searching} onClick={()=>choose(c)}>{row.videoId===c.videoId?<Check size={16}/>: 'Selecionar'}</button></div>)}
              {row.videoId&&<button type="button" className={small} disabled={busy||!!searching} onClick={()=>patch(index,{videoId:'',referenceTitle:'',referenceChannel:''})}>Retirar referência</button>}
            </div>}
          </div>
        </div>;
      })}</div>;
    })}
    <button type="button" className={small+' w-full'} onClick={()=>setEditing(v=>!v)}>{editing?'Ocultar edição e referências':'Editar momentos e escolher referências'}</button>
   </div>}
   {(editing||!draft.rows.length)&&draft.rows.map((row,i)=><div key={i} className="space-y-2 rounded-2xl border border-white/10 bg-[#1e1535] p-3">
    <div className="flex items-center gap-2"><span className="text-xs font-bold text-violet-200">#{i+1}</span><select aria-label="Seção" value={row.section} disabled={busy||!!searching} onChange={e=>patch(i,{section:e.target.value})} className={field+' flex-1'}><option value="cortejo">Cortejo</option><option value="cerimonia">Cerimônia</option><option value="saida">Saída</option></select><button className={small} type="button" aria-label="Remover música" disabled={busy||!!searching} onClick={()=>{setDraft(d=>({...d,rows:d.rows.filter((_,j)=>i!==j)}));setReviewed(false);}}><Trash2 size={16}/></button></div>
    <div className="flex gap-2"><button className={small} type="button" aria-label="Mover música para cima" disabled={busy||!!searching||i===0||draft.rows[i-1]?.section!==row.section} onClick={()=>moveRow(i,-1)}><ChevronUp size={16}/></button><button className={small} type="button" aria-label="Mover música para baixo" disabled={busy||!!searching||i===draft.rows.length-1||draft.rows[i+1]?.section!==row.section} onClick={()=>moveRow(i,1)}><ChevronDown size={16}/></button></div>
    <input className={field} aria-label="Momento" value={row.moment} disabled={busy||!!searching} onChange={e=>patch(i,{moment:e.target.value})} placeholder="Momento"/>
    <input className={field+' font-semibold'} aria-label="Música" value={row.title} disabled={busy||!!searching} onChange={e=>patch(i,{title:e.target.value,videoId:'',referenceTitle:'',referenceChannel:'',candidates:[]})} placeholder="Música"/>
    <input className={field} aria-label="Artista" value={row.artist} disabled={busy||!!searching} onChange={e=>patch(i,{artist:e.target.value,videoId:'',referenceTitle:'',referenceChannel:'',candidates:[]})} placeholder="Artista"/>
    <textarea className={field+' min-h-16'} aria-label="Orientação musical" value={row.notes} disabled={busy||!!searching} onChange={e=>patch(i,{notes:e.target.value})} placeholder="Versão, transição ou orientação"/>
    <div className="flex gap-2"><button type="button" className={small+' flex-1'} disabled={busy||!!searching||!row.title.trim()} onClick={()=>searchRow(i)}><Search size={15}/> Buscar YouTube</button>{row.videoId&&<a className={small} href={'https://www.youtube.com/watch?v='+row.videoId} target="_blank" rel="noopener noreferrer" aria-label="Abrir referência escolhida"><ExternalLink size={16}/></a>}</div>
    {(row.candidates||[]).map(c=><button type="button" disabled={busy||!!searching} key={c.videoId} className={'flex w-full items-center gap-2 rounded-xl border p-2 text-left text-xs '+(row.videoId===c.videoId?'border-violet-300 bg-violet-500/20':'border-white/10')} onClick={()=>patch(i,{videoId:c.videoId,referenceTitle:c.title,referenceChannel:c.channelTitle||''})}><span className="flex-1 break-words">{c.title}<span className="block text-white/45">{c.source} · {c.channelTitle||''}</span></span>{row.videoId===c.videoId&&<Check size={17}/>}</button>)}
    {!row.videoId&&<p className="text-xs text-amber-200">Referência ainda não escolhida.</p>}
    {row.videoId&&<button type="button" className={small} disabled={busy||!!searching} onClick={()=>patch(i,{videoId:'',referenceTitle:'',referenceChannel:''})}>Retirar referência</button>}
   </div>)}
   <button type="button" disabled={busy||!!searching||draft.rows.length>=60} onClick={()=>{setEditing(true);setReviewed(false);setDraft(d=>({...d,rows:[...d.rows,{section:'cerimonia',moment:'',title:'',artist:'',notes:'',videoId:'',candidates:[]}]}));}} className={small+' w-full'}><Plus size={16}/> Adicionar música</button>
   <label className="block rounded-2xl border border-white/10 p-3"><span className="font-semibold">Falas, escolhas e orientações gerais</span><textarea className={field+' mt-2 min-h-32'} value={draft.notes||''} disabled={busy||!!searching} onChange={e=>{setReviewed(false);setDraft(d=>({...d,notes:e.target.value}));}}/></label>
   <label className="flex items-start gap-2 text-sm text-white/75"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)} disabled={busy||!!searching}/><span>Conferi músicas, versões, momentos, pendências e orientações. Quero salvar como rascunho para revisão dos noivos.</span></label>
   <button type="button" disabled={!reviewed||busy||!!searching||!draft.rows.length} onClick={save} className={primary}><Check size={17}/> Salvar rascunho</button>
  </div>}
 </div>;
}
