'use client';
import {useRef,useState,useEffect,useMemo} from 'react';
import {ArrowLeft,BookOpen,CheckCircle2,Search,Upload,Music2,ChevronDown,FileText,ShieldCheck,X} from 'lucide-react';
import {readMusicFile,suggestTrack,preparationStats} from '@/lib/live/preparation.mjs';
import {songKey,trackReference} from '@/lib/live/session.mjs';
import LrclibPilot from '@/components/membro/LrclibPilot';

const btn='inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold disabled:opacity-35';
export default function LivePreparation({open,tracks,instructions,materials,busy,connected,serverError,onClose,onSearch,onApprove,sourceEnabled,onSuggest,onLookupVersions}){
 const input=useRef(null),counter=useRef(0);
 const [kind,setKind]=useState('lyrics'),[filter,setFilter]=useState('missing'),[rows,setRows]=useState([]),[expanded,setExpanded]=useState(null),[authorized,setAuthorized]=useState(false),[error,setError]=useState(''),[reading,setReading]=useState(false),[suggesting,setSuggesting]=useState(false),[notice,setNotice]=useState('');
 const stats=useMemo(()=>preparationStats(tracks,materials),[tracks,materials]);
 const unique=useMemo(()=>[...new Map(tracks.map(t=>[songKey(t),t])).values()],[tracks]);
 const saved=(trackId,k)=>{const t=tracks.find(t=>t.id===trackId);return !!(t&&materials?.[songKey(t)]?.[k]);};
 const available=r=>!!r.trackId&&!!r.body.trim()&&!saved(r.trackId,r.kind);
 const selected=rows.filter(r=>r.approved&&available(r));
 const patch=(id,change)=>setRows(old=>old.map(r=>r.id===id?{...r,...change}:r));
 useEffect(()=>{if(!open)return;const key=e=>{if(e.key==='Escape'&&!document.querySelector('iframe[title^="Letra de"],iframe[title^="Cifra de"]'))onClose();};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[open,onClose]);
 async function importFiles(files){
  setReading(true);setError('');const next=[],errors=[];
  try{
   for(const file of Array.from(files||[]).slice(0,100)){
    try{
     if(file.size>2000000)throw new Error('Arquivo muito grande.');
     for(const item of readMusicFile(file.name,await file.text(),kind)){
      next.push({...item,id:'import-'+(++counter.current),trackId:suggestTrack(item,tracks)||'',approved:false});
     }
    }catch(e){errors.push(file.name+': '+e.message);}
   }
   setRows(old=>[...old,...next].slice(0,300));setAuthorized(false);
   if(errors.length||!next.length)setError(errors.join(' • ')||'Nenhum material válido encontrado.');
   if(next.length)setExpanded(next[0].id);
  }finally{setReading(false);if(input.current)input.current.value='';}
 }
 async function suggest(){
  if(suggesting||!connected||!sourceEnabled)return;
  setSuggesting(true);setError('');setNotice('');
  try{
   const items=await onSuggest();
   const fresh=items.filter(r=>!rows.some(x=>x.trackId===r.trackId&&x.kind===r.kind));
   const next=fresh.map(r=>({...r,id:'source-'+(++counter.current),approved:false}));
   setRows(old=>[...old,...next].slice(0,300));setAuthorized(false);
   if(next.length){setExpanded(next[0].id);setNotice(next.length+' sugestões para conferir. Nenhuma letra ou cifra foi gravada.');}
   else setNotice('Nenhum novo material com correspondência segura foi encontrado na fonte.');
  }catch(e){setError(e.message||'Falha ao consultar fonte.');}
  finally{setSuggesting(false);}
 }
 const addDraft=t=>{
  const existing=rows.find(r=>r.trackId===t.id&&r.kind===kind);
  if(existing){setExpanded(existing.id);return;}
  const id='manual-'+(++counter.current);
  setRows(old=>[...old,{id,title:t.title,artist:t.artist,kind,trackId:t.id,body:'',source:'Material próprio',approved:false}]);
  setExpanded(id);setAuthorized(false);
 };
 async function approve(){
  if(!authorized||!selected.length||busy||!connected)return;
  if(selected.length>100){setError('Aprove até 100 materiais por vez.');return;}
  const ok=await onApprove(selected.map(r=>({trackId:r.trackId,kind:r.kind,body:r.body})));
  if(ok){const ids=new Set(selected.map(r=>r.id));setRows(old=>old.filter(r=>!ids.has(r.id)));setAuthorized(false);setExpanded(null);}
 }
 if(!open)return null;
 return <div className="fixed inset-0 z-[230] h-[100dvh] overflow-y-auto overscroll-contain bg-[#0b0911] text-[#f6f1ff]">
  <header className="sticky top-0 z-10 border-b border-white/10 bg-[#100c19]/95 backdrop-blur px-4 pb-3 pt-[calc(12px+env(safe-area-inset-top))]">
   <div className="mx-auto flex max-w-4xl items-center gap-3"><button className={btn+' w-11 px-0'} onClick={onClose} aria-label="Voltar ao Live"><ArrowLeft size={19}/></button><div><p className="text-[10px] font-bold tracking-[.2em] text-violet-300">HARMONICS LIVE</p><h1 className="text-lg font-bold">Preparar repertório</h1></div></div>
  </header>
  <div className="mx-auto max-w-4xl space-y-4 p-4 pb-[calc(24px+env(safe-area-inset-bottom))]">
   <section className="rounded-2xl border border-violet-400/20 bg-gradient-to-br from-[#21182f] to-[#13101c] p-4">
    <div className="flex items-center gap-2 text-violet-200"><BookOpen size={18}/><h2 className="font-semibold">Acervo disponível</h2></div>
    <p className="mt-2 text-sm text-white/60">Materiais já salvos são recuperados automaticamente. Prepare apenas o que ainda falta.</p>
    <div className="mt-4 grid grid-cols-2 gap-3">{[['Letras',stats.lyrics],['Cifras',stats.chords]].map(([label,count])=><div key={label} className="rounded-xl bg-black/20 p-3"><div className="text-xs text-white/60">{label}</div><div className="mt-1 text-xl font-semibold tabular-nums">{count}<span className="text-sm text-white/40"> / {stats.total}</span></div><div className="mt-2 h-1.5 rounded-full bg-white/10"><div className="h-full rounded-full bg-violet-400" style={{width:(stats.total?count/stats.total*100:0)+'%'}}/></div></div>)}</div>
    <p className="mt-3 text-xs text-white/50">Tons informados: {stats.keys} de {tracks.length} entradas. Instrumentais podem não precisar de letra.</p>
   </section>
   {instructions&&Object.values(instructions).some(v=>v?.trim())&&<details className="rounded-xl border border-amber-300/25 bg-amber-400/10 p-3"><summary className="font-bold text-amber-200">Orientações da noiva</summary>{Object.entries({general_notes:'Gerais',ante_room_notes:'Antessala',reception_notes:'Receptivo',exit_notes:'Saída',desired_songs:'Músicas desejadas'}).map(([k,label])=>instructions[k]&&<p key={k} className="mt-2 whitespace-pre-wrap break-words text-sm"><strong>{label}:</strong> {instructions[k]}</p>)}</details>}
   <LrclibPilot tracks={tracks} materials={materials} connected={connected} onLookup={onLookupVersions}/>
   <section className="rounded-2xl border border-violet-400/20 bg-[#15101e] p-4">
    <h2 className="font-semibold">Encontrar material automaticamente</h2>
    <p className="mt-1 text-sm text-white/60">Consulta a fonte autorizada e compara as referências do repertório. Você confere antes de aprovar.</p>
    <button type="button" disabled={!sourceEnabled||!connected||suggesting||busy} onClick={suggest} className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 text-sm font-semibold disabled:opacity-40"><Search size={18}/>{suggesting?'Consultando catálogo…':'Buscar sugestões'}</button>
    {!sourceEnabled&&<p className="mt-2 text-xs text-amber-200">Fonte de letras e cifras ainda não habilitada. Acervo próprio e importação de arquivos continuam disponíveis.</p>}
    {notice&&<p role="status" className="mt-2 text-sm text-violet-200">{notice}</p>}
   </section>
   <section className="rounded-2xl border border-white/10 bg-[#15101e] p-4">
    <h2 className="font-semibold">Importar material autorizado</h2><p className="mt-1 text-sm text-white/50">Selecione arquivos de letras ou cifras. O Harmonics sugere a música correspondente e aguarda sua conferência. Não é preciso copiar cada texto.</p>
    <input ref={input} type="file" multiple accept=".txt,.lrc,.json,.cho,.pro,.chordpro,.chopro,.crd" className="hidden" onChange={e=>importFiles(e.target.files)}/>
    <button className="mt-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 font-semibold disabled:opacity-40" disabled={reading} onClick={()=>input.current?.click()}><Upload size={18}/>{reading?'Lendo arquivos…':'Importar arquivos'}</button>
    <p className="mt-2 text-xs text-white/45">TXT/LRC: nomeie como Música - Artista. JSON: title, artist, videoId, lyrics, chords. ChordPro reconhece título e artista.</p>
    <p className="mt-2 text-xs text-amber-200/80">Fontes externas ainda são consulta, não importação automática. Utilize arquivos que você tem autorização para armazenar e compartilhar.</p>
   </section>
   {(error||serverError)&&<p role="alert" className="rounded-xl bg-amber-500/10 p-3 text-sm text-amber-200">{error||serverError}</p>}
   {rows.length>0&&<section className="space-y-3 rounded-2xl border border-violet-400/20 bg-[#15101e] p-4">
    <div><h2 className="font-semibold">Fila de conferência</h2><p className="text-xs text-white/50">{selected.length} selecionados para aprovação · {rows.length} importados ou em edição</p></div>
    {rows.map(r=><div key={r.id} className="rounded-xl border border-white/10 bg-black/15 p-3">
     <div className="flex items-center gap-2"><button className="min-w-0 flex-1 text-left" onClick={()=>setExpanded(x=>x===r.id?null:r.id)}><p className="truncate text-sm font-semibold">{r.title||'Sem título'}</p><p className="text-xs text-white/50">{r.kind==='lyrics'?'Letra':'Cifra'} · {r.source}</p></button><button className={btn+' w-11 px-0'} aria-label="Remover sugestão" onClick={()=>setRows(old=>old.filter(x=>x.id!==r.id))}><X size={16}/></button><button className={btn+' w-11 px-0'} onClick={()=>setExpanded(x=>x===r.id?null:r.id)} aria-label="Conferir material"><ChevronDown size={18}/></button></div>
     {expanded===r.id&&<div className="mt-3 space-y-2">
      <label className="block text-xs text-white/60">Associar à música do roteiro<select className="mt-1 min-h-11 w-full rounded-lg border border-white/10 bg-[#21182f] px-2 text-sm text-white" value={r.trackId} onChange={e=>patch(r.id,{trackId:e.target.value,approved:false})}><option value="">Escolher música</option>{unique.map(t=><option key={t.id} value={t.id}>{t.title}{t.artist?' — '+t.artist:''}</option>)}</select></label>
      {r.rightsEvidence&&<p className="break-words text-xs text-white/60">Procedência informada pela fonte: {r.rightsEvidence}</p>}
      <textarea aria-label="Conferir e editar material" value={r.body} onChange={e=>patch(r.id,{body:e.target.value,approved:false})} maxLength={30000} className="min-h-52 w-full rounded-xl border border-white/10 bg-black/25 p-3 text-base" placeholder="Material autorizado"/>
      {saved(r.trackId,r.kind)?<p className="text-xs text-amber-200">Já existe no acervo. Para substituir, use o caderninho no Live.</p>:<label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={r.approved} disabled={!available(r)} onChange={e=>patch(r.id,{approved:e.target.checked})}/> Conferi esta versão e desejo aprovar</label>}
     </div>}
     {r.approved&&available(r)&&<p className="mt-2 text-xs text-emerald-300">✓ Conferido</p>}
     {!r.trackId&&<p className="mt-2 text-xs text-amber-200">Correspondência pendente</p>}
    </div>)}
    <label className="flex items-start gap-2 text-sm text-white/70"><input type="checkbox" className="mt-1" checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/><span>Confirmo que os materiais selecionados podem ser armazenados e compartilhados com a equipe.</span></label>
    <button className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-4 font-semibold disabled:opacity-35" disabled={!authorized||!selected.length||busy||!connected} onClick={approve}><ShieldCheck size={18}/> Aprovar e salvar {selected.length||''}</button>
   </section>}
   <section className="rounded-2xl border border-white/10 bg-[#15101e] p-4">
    <h2 className="font-semibold">Conferência por música</h2>
    <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-black/20 p-1">{[['lyrics','Letra'],['chords','Cifra']].map(([v,label])=><button key={v} className={'min-h-10 rounded-lg text-sm font-semibold '+(kind===v?'bg-violet-500/25 text-violet-100':'text-white/60')} onClick={()=>setKind(v)}>{label}</button>)}</div>
    <div className="mt-3 flex gap-2">{[['missing','Pendentes'],['all','Todas']].map(([v,label])=><button key={v} className={btn+(filter===v?' border-violet-400/40 text-violet-200':'')} onClick={()=>setFilter(v)}>{label}</button>)}</div>
    <div className="mt-3 divide-y divide-white/5">{tracks.filter(t=>filter==='all'||!saved(t.id,kind)||t.notes||trackReference(t)).map(t=><div key={t.id} className="flex flex-wrap items-center gap-2 py-2">
     {saved(t.id,kind)?<CheckCircle2 size={19} className="shrink-0 text-emerald-400"/>:<Music2 size={19} className="shrink-0 text-violet-300"/>}
     <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{t.title}</p><p className="truncate text-xs text-white/50">{saved(t.id,kind)?'Pronta no acervo':t.artist||t.moment||'Pendente'}</p></div>
     {trackReference(t)&&<a className={btn+' text-violet-200'} href={trackReference(t)} target="_blank" rel="noopener noreferrer external">Vídeo</a>}
     {!saved(t.id,kind)&&<><button className={btn+' w-11 px-0'} aria-label={'Buscar '+t.title} onClick={()=>onSearch(t,kind)}><Search size={17}/></button><button className={btn+' w-11 px-0'} aria-label={'Preparar '+t.title} onClick={()=>addDraft(t)}><FileText size={17}/></button></>}
     {t.notes&&<p className="basis-full whitespace-pre-wrap break-words rounded-lg bg-amber-400/10 p-2 text-xs text-amber-200"><strong>Observação da noiva:</strong> {t.notes}</p>}
    </div>)}</div>
    {filter==='missing'&&unique.every(t=>saved(t.id,kind))&&<p className="py-4 text-center text-sm text-emerald-300">Nenhuma pendência nesta categoria.</p>}
   </section>
  </div>
 </div>;
}
