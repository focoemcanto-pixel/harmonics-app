'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BadgeCheck, Camera, CalendarDays, CalendarCheck, ChevronDown, ChevronRight, Clock, Mail, MessageCircle, Music2, UserRound, LogOut, Trash2, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { buildMemberProfile } from '@/lib/membro/profile-model.mjs';
import { prepareContactAvatar, validateAvatarFile } from '@/lib/contacts/avatar-image.mjs';
import AvatarCropEditor from './AvatarCropEditor';
import { buildWhatsAppUrl, resolveSupportWhatsAppConfig } from '@/lib/whatsapp/support-config';
import { formatDateBR } from '@/lib/membro/membro-invites';
import ContactAvatar from '@/components/contacts/ContactAvatar';
import MemberAvailability from './MemberAvailability';
import { memberAvailabilityEnabled } from '@/lib/contacts/availability-config.mjs';

const card='rounded-[22px] border border-violet-200/10 bg-[#1b142c]';
const action='inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs font-bold text-violet-100 active:bg-violet-500/15 disabled:opacity-40';
const months=['J','F','M','A','M','J','J','A','S','O','N','D'];

async function avatarRequest(workspaceId,options={}){
  const {data,error}=await supabase.auth.getSession();
  if(error||!data?.session?.access_token)throw Error('Sua sessão expirou. Entre novamente.');
  return fetch('/api/membro/avatar?workspace='+encodeURIComponent(workspaceId),{
    ...options,cache:'no-store',headers:{Authorization:'Bearer '+data.session.access_token,...options.headers},
  });
}
async function responseError(response){
  const result=await response.json().catch(()=>({}));
  return Error(result.error||'Não foi possível atualizar a foto.');
}

function ProfilePhoto({name,workspaceId}){
  const input=useRef(null),abortRef=useRef(null),generation=useRef(0);
  const [blob,setBlob]=useState(null);
  const [src,setSrc]=useState('');
  const [eligible,setEligible]=useState(false);
  const [busy,setBusy]=useState(true);
  const [message,setMessage]=useState('');
  const [confirmRemove,setConfirmRemove]=useState(false);
  const [selectedFile,setSelectedFile]=useState(null);
  useEffect(()=>{
    if(!blob){setSrc('');return;}
    const url=URL.createObjectURL(blob);setSrc(url);
    return ()=>URL.revokeObjectURL(url);
  },[blob]);
  useEffect(()=>{
    const controller=new AbortController();abortRef.current=controller;
    const sequence=++generation.current;
    const active=()=>generation.current===sequence&&!controller.signal.aborted;
    setBlob(null);setEligible(false);setMessage('');setBusy(true);
    async function load(){
      try{
        if(!workspaceId)return;
        const res=await avatarRequest(workspaceId,{signal:controller.signal});
        if(!active())return;
        if(res.ok){const photo=await res.blob();if(active()){setBlob(photo);setEligible(true);}}
        else if(res.status===404)setEligible(true);
        else if(res.status===403)setMessage('Foto disponível apenas para o titular de um contato ativo.');
        else throw await responseError(res);
      }catch(error){if(active())setMessage(error.message||'Foto indisponível.');}
      finally{if(active())setBusy(false);}
    }
    void load();
    return ()=>{controller.abort();generation.current++;};
  },[workspaceId]);
  async function changePhoto(file,crop){
    if(!file||busy||!eligible)return;
    const sequence=generation.current;
    const signal=abortRef.current?.signal;
    const active=()=>sequence===generation.current&&!signal?.aborted;
    setBusy(true);setMessage('');
    try{
      const jpeg=await prepareContactAvatar(file,crop);
      if(!active())return;
      const res=await avatarRequest(workspaceId,{method:'PUT',body:jpeg,headers:{'Content-Type':'image/jpeg'},signal});
      if(!res.ok)throw await responseError(res);
      const verified=await avatarRequest(workspaceId,{signal});
      if(!verified.ok)throw await responseError(verified);
      const photo=await verified.blob();
      if(active()){setBlob(photo);setSelectedFile(null);setMessage('Foto atualizada no seu cadastro.');}
    }catch(error){if(active())setMessage(error.message||'Não foi possível atualizar a foto.');}
    finally{if(active())setBusy(false);}
  }
  async function removePhoto(){
    if(!eligible||busy)return;
    const sequence=generation.current,signal=abortRef.current?.signal;
    const active=()=>sequence===generation.current&&!signal?.aborted;
    setBusy(true);setMessage('');
    try{
      const res=await avatarRequest(workspaceId,{method:'DELETE',signal});
      if(!res.ok)throw await responseError(res);
      if(active()){setBlob(null);setConfirmRemove(false);setMessage('Foto removida.');}
    }catch(error){if(active())setMessage(error.message||'Não foi possível remover a foto.');}
    finally{if(active())setBusy(false);}
  }
  return <div className="space-y-2">
    <button type="button" disabled={busy||!eligible} aria-label={blob?'Alterar foto de perfil':'Adicionar foto de perfil'} onClick={()=>input.current?.click()} className="block w-fit rounded-full focus-visible:outline focus-visible:outline-violet-300 disabled:cursor-default">
      <ContactAvatar name={name} src={src} className="h-[88px] w-[88px] text-3xl"/>
    </button>
    <input ref={input} type="file" accept="image/*,.heic,.heif" hidden onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(!file)return;try{validateAvatarFile(file);setMessage('');setSelectedFile(file);}catch(error){setMessage(error.message);}}}/>
    {eligible&&<p className="text-[11px] text-violet-200">{blob?'Toque para alterar':'Toque para adicionar'}</p>}
    {selectedFile&&<AvatarCropEditor file={selectedFile} uploadError={message} busy={busy} onCancel={()=>setSelectedFile(null)} onConfirm={crop=>changePhoto(selectedFile,crop)}/>}
    {busy&&<p className="text-[11px] text-white/50" role="status">Carregando foto…</p>}
    {message&&<p role="status" className="max-w-[140px] break-words text-[11px] leading-4 text-violet-100/80">{message}</p>}
    {blob&&eligible&&!confirmRemove&&<button type="button" disabled={busy} onClick={()=>setConfirmRemove(true)} className="flex min-h-8 items-center gap-1 text-[11px] text-red-300"><Trash2 size={12}/> Remover</button>}
    {confirmRemove&&<div className="space-y-1"><p className="text-xs text-white/70">Remover foto?</p><button type="button" disabled={busy} onClick={removePhoto} className="mr-2 min-h-9 text-xs font-bold text-red-300">Remover</button><button type="button" disabled={busy} onClick={()=>setConfirmRemove(false)} className="min-h-9 text-xs text-white/70">Cancelar</button></div>}
  </div>;
}
function Metric({value,label}){
  return <div className="min-w-0 text-center"><div className="text-[25px] font-black tabular-nums tracking-tight text-violet-100">{value}</div><div className="mt-1 text-[11px] font-semibold leading-tight text-white/65">{label}</div></div>;
}
function Panel({Icon,title,subtitle,children}){
  return <details className={card+' group overflow-hidden'}>
    <summary className="flex min-h-[68px] cursor-pointer list-none items-center gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-violet-500/15 text-violet-200"><Icon size={20}/></span><span className="min-w-0 flex-1"><span className="block text-sm font-bold text-white">{title}</span><span className="block text-xs text-white/55">{subtitle}</span></span><ChevronDown size={17} className="shrink-0 text-violet-300 group-open:rotate-180"/>
    </summary>
    <div className="space-y-3 border-t border-white/10 px-4 py-4">{children}</div>
  </details>;
}
function Info({label,value}){
  return <div><p className="text-[11px] font-medium uppercase tracking-wide text-white/50">{label}</p><p className="mt-1 break-words text-sm font-semibold text-white">{value||'Não informado'}</p></div>;
}
const MONTH_NAMES=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
// Trajetória como teclado: uma tecla por mês (dois manuais de 6), altura do traço = eventos anteriores confirmados.
function Piano({months,max,year,sel,onSel}){
  const total=months.reduce((a,b)=>a+b,0);
  return <div className="mt-4">
    {[0,6].map(start=><div key={start} className="am-tec" role="group" aria-label={'Meses de '+MONTH_NAMES[start]+' a '+MONTH_NAMES[start+5]+' de '+year}>
      <span className="am-pretas" aria-hidden="true">{[0,1,3,4].map(i=><i key={i} style={{'--i':i}}/>)}</span>
      {months.slice(start,start+6).map((v,j)=>{const m=start+j;return <button key={m} type="button" aria-pressed={sel===m} onClick={()=>onSel(m)} aria-label={MONTH_NAMES[m]+' de '+year+': '+v+' evento'+(v===1?'':'s')} style={{'--v':(v/max).toFixed(3)}}><i aria-hidden="true"/><b>{v}</b><small>{MONTH_NAMES[m]}</small></button>;})}
    </div>)}
    <p className="am-tecr" aria-live="polite">{sel===null?<><b>{total}</b> eventos anteriores em {year}. Toque num mês para ver o histórico.</>:<><b>{months[sel]}</b> em {MONTH_NAMES[sel]} de {year}.</>}</p>
  </div>;
}
export default function MembroPerfilTab({member,workspaceId,events=[],repertorios=[],scaleRows=[],onLogout,onGoAgenda,onGoPendentes,onGoRepertoire}){
  const [historyOpen,setHistoryOpen]=useState(false);
  const [historyLimit,setHistoryLimit]=useState(12);
  const [pianoMonth,setPianoMonth]=useState(null);
  const model=useMemo(()=>buildMemberProfile({member,events,repertorios,scaleRows}),[member,events,repertorios,scaleRows]);
  const max=Math.max(1,...model.months);
  const support=resolveSupportWhatsAppConfig();
  const canShowSupport=workspaceId==='f36dcd9b-22a9-487a-bf2e-691d17bd6294';
  const role=member?.tag||'Membro';
  return <section className="am-pad am-aba space-y-5">
    <header className="am-cab"><p className="am-sob">Perfil</p><h1>Meu perfil</h1><p>Sua identidade e trajetória na equipe.</p></header>
    <div className="rounded-[26px] border border-violet-300/20 bg-[linear-gradient(145deg,#30204b_0%,#1e162e_60%,#171124_100%)] p-4 sm:p-5">
      <div className="flex items-start gap-4">
        <ProfilePhoto key={String(member?.id)+'|'+workspaceId} name={member?.name} workspaceId={workspaceId}/>
        <div className="min-w-0 flex-1 pt-3"><h2 className="break-words text-2xl font-black tracking-tight text-white">{member?.name||'Membro'}</h2><p className="mt-1 break-words text-sm font-semibold text-violet-200">{role}</p><div className="mt-2 flex items-center gap-1.5 text-xs text-white/60"><BadgeCheck size={15} className="text-violet-300"/> Equipe Harmonics</div></div>
      </div>
      <div className="mt-5 grid grid-cols-3 gap-1 border-t border-white/10 pt-4">
        <Metric value={model.previous.length} label="Anteriores"/><Metric value={model.upcoming.length} label="Próximos"/><Metric value={model.repertoireCount} label="Para estudar"/>
      </div>
      <p className="mt-3 text-center text-[11px] text-white/45">Somente seus próprios vínculos confirmados.</p>
    </div>
    <section className="space-y-3"><h2 className="text-base font-black text-white">Minha trajetória</h2>
      <div className={card+' p-4'}>
        <div className="flex items-center justify-between"><div><p className="text-xs text-white/60">Eventos anteriores em {model.year}</p><p className="mt-1 text-2xl font-black text-white">{model.yearCount} <span className="text-base font-medium text-violet-200">eventos</span></p></div><CalendarCheck size={29} className="text-violet-300"/></div>
        <Piano months={model.months} max={max} year={model.year} sel={pianoMonth} onSel={m=>{setPianoMonth(v=>v===m?null:m);setHistoryOpen(true);}}/>
        <p className="mt-3 text-[11px] leading-4 text-white/45">Histórico de escalas confirmadas em datas anteriores; não comprova presença.</p>
        <button type="button" aria-expanded={historyOpen} onClick={()=>setHistoryOpen(v=>!v)} className="mt-3 flex min-h-11 w-full items-center justify-between border-t border-white/10 pt-2 text-sm font-bold text-violet-200">Histórico de participações <ChevronRight size={18} className={historyOpen?'rotate-90':''}/></button>
        {historyOpen&&<div className="mt-2 space-y-2">
          {!model.previous.length&&<p className="py-2 text-sm text-white/55">Nenhum evento anterior confirmado.</p>}
          {(pianoMonth===null?model.previous:model.previous.filter(i=>Number(String(i.eventDate).slice(5,7))-1===pianoMonth&&String(i.eventDate).startsWith(String(model.year)))).slice(0,historyLimit).map(item=><div key={item.eventId} className="rounded-xl bg-white/[.04] p-3"><p className="text-xs text-violet-200/70">{formatDateBR(item.eventDate)}</p><p className="mt-1 text-sm font-bold text-white">{item.clientName||'Evento'}</p>{item.locationName&&<p className="text-xs text-white/55">{item.locationName}</p>}</div>)}
          {model.previous.length>historyLimit&&<button type="button" className={action+' w-full'} onClick={()=>setHistoryLimit(v=>v+12)}>Mostrar mais</button>}
        </div>}
      </div>
    </section>
    <section className="space-y-2"><h2 className="text-base font-black text-white">Minha conta</h2>
      <Panel Icon={UserRound} title="Dados pessoais" subtitle="Informações do cadastro"><Info label="Nome" value={member?.name}/><Info label="E-mail" value={member?.email}/><Info label="WhatsApp" value={member?.phone}/></Panel>
      <Panel Icon={Music2} title="Perfil musical" subtitle="Função registrada na equipe"><Info label="Função" value={role}/><p className="text-xs text-white/50">Informações sincronizadas com o cadastro central.</p></Panel>
      <Panel Icon={CalendarDays} title="Meus compromissos" subtitle="Agenda, convites e repertórios"><div className="grid gap-2 sm:grid-cols-2"><button type="button" onClick={onGoAgenda} className={action}><CalendarDays size={16}/> Agenda</button><button type="button" onClick={onGoPendentes} className={action}><Clock size={16}/> Convites ({model.pending})</button><button type="button" onClick={onGoRepertoire} className={action}><Music2 size={16}/> Repertórios</button></div></Panel>
      {memberAvailabilityEnabled()&&workspaceId&&<Panel Icon={CalendarDays} title="Minha disponibilidade" subtitle="Bloquear datas ou períodos"><MemberAvailability key={String(member?.id)+'|'+workspaceId} workspaceId={workspaceId}/></Panel>}
      <Panel Icon={ShieldCheck} title="Segurança e acesso" subtitle="Conta vinculada ao login Harmonics"><Info label="E-mail da conta" value={member?.email}/><p className="text-xs text-white/50">A foto só pode ser alterada pelo titular do contato autenticado.</p></Panel>
    </section>
    {canShowSupport&&<a href={buildWhatsAppUrl(support.phone,'Olá! Sou '+(member?.name||'membro da Harmonics')+'. Preciso de ajuda com meu perfil.')} target="_blank" rel="noopener noreferrer" className={card+' flex min-h-[65px] items-center gap-3 p-4'}><MessageCircle size={23} className="shrink-0 text-emerald-300"/><div className="flex-1"><p className="text-sm font-bold text-white">Suporte Harmonics</p><p className="text-xs text-white/55">Fale com nossa equipe</p></div><ChevronRight size={17} className="text-white/45"/></a>}
    <button type="button" onClick={onLogout} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-red-400/20 bg-red-500/[.06] text-sm font-bold text-red-300"><LogOut size={18}/> Sair da conta</button>
  </section>;
}
