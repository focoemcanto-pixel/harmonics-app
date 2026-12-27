'use client';
import EventServices from '@/components/contracts/EventServices';

import { useEffect, useState } from 'react';
import { rosterName } from '@/lib/escalas/member-roster.mjs';
import { buildWhatsAppMessage } from '@/lib/escalas/roster-whatsapp.mjs';
import dynamic from 'next/dynamic';
// montagem homologada do Admin 2.0 (CSS do instrumento só carrega ao abrir)
const MontagemEscalaMembro = dynamic(() => import('./amethyst/MontagemEscalaMembro'), { ssr: false });


function StatusBadge({ status }) {
  const normalized = String(status || 'pending').toLowerCase();
  const tones = {
    confirmed: 'bg-emerald-500/12 text-emerald-300 border-emerald-400/20',
    pending: 'bg-amber-500/12 text-amber-300 border-amber-400/20',
    declined: 'bg-red-500/12 text-red-300 border-red-400/20',
    backup: 'bg-sky-500/12 text-sky-300 border-sky-400/20',
  };
  const labels = { confirmed: 'Confirmado', pending: 'Pendente', declined: 'Recusado', backup: 'Reserva' };
  return <span className={`inline-flex shrink-0 rounded-full border px-3 py-1 text-[11px] font-black uppercase tracking-[0.08em] ${tones[normalized] || tones.pending}`}>{labels[normalized] || 'Pendente'}</span>;
}

function getInitials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
  return (parts[0] || 'M').slice(0, 2).toUpperCase();
}

function getScaleMemberName(member) { return rosterName(member) || 'Nome não cadastrado'; }

function normalizePhone(value) {
  let digits = String(value || '').replace(/\D/g, '');
  if (!digits || ![10,11,12,13].includes(digits.length)) return '';
  if (digits.length === 10 || digits.length === 11) digits = `55${digits}`;
  return digits;
}

function MusicianRow({ item, eventTitle }) {
  const memberName = getScaleMemberName(item);
  const phone = normalizePhone(item?.musician_phone || item?.phone || item?.contact?.phone);

  function openWhatsApp() {
    if (!phone || typeof window === 'undefined') return;
    const message = encodeURIComponent(buildWhatsAppMessage(item, eventTitle));
    window.location.href = `https://wa.me/${phone}?text=${message}`;
  }

  return (
    <div className="rounded-[16px] border border-white/10 bg-[#1e1535] px-4 py-3 shadow-[0_6px_18px_rgba(0,0,0,0.18)]">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#7c3aed,#a78bfa)] text-[13px] font-black text-white">{getInitials(memberName)}</div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-extrabold text-white">{memberName}</div>
          <div className="mt-0.5 truncate text-[12px] font-semibold text-white/65">{item?.role || item?.suggested_role_name || item?.contact_tag_text || '-'}</div>
          {(item?.musician_phone || item?.phone || item?.musician_email || item?.email) ? <div className="mt-1 break-words text-[12px] leading-5 text-white/40">{[item?.musician_phone || item?.phone || '', item?.musician_email || item?.email || ''].filter(Boolean).join(' • ')}</div> : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <StatusBadge status={item?.status} />
          {phone ? <button type="button" onClick={openWhatsApp} aria-label={`Abrir WhatsApp de ${memberName}`} className="flex h-9 w-9 items-center justify-center rounded-full border border-emerald-400/20 bg-emerald-500/10 text-[17px] transition active:scale-95">💬</button> : null}
        </div>
      </div>
    </div>
  );
}

export default function MembroEscalaModal({ open, syncRevision = 0, eventTitle, eventId = null, musicians = [], canManageSchedule = false, workspaceId, onRosterUpdated, onClose, agendaEventos = [], escalas = [], abrirMontagem = false }) {
  const [fresh,setFresh]=useState(null);
  const [fallbackLoading,setFallbackLoading]=useState(true);
  const [fallbackError,setFallbackError]=useState('');
  const [builderOpen,setBuilderOpen]=useState(Boolean(abrirMontagem&&canManageSchedule&&eventId));
  const [refreshKey,setRefreshKey]=useState(0);
  const displayedMusicians=Array.isArray(fresh)?fresh:(Array.isArray(musicians)?musicians:[]);
  const hasScale=displayedMusicians.length>0;
  const canEditScale=canManageSchedule;
  const immediateEventId=eventId;
  useEffect(()=>{
    if(!open){setFresh(null);setBuilderOpen(false);setFallbackError('');setFallbackLoading(true);}
  },[open]);
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    const previousBodyTouchAction = document.body.style.touchAction;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    document.body.style.touchAction = 'none';
    return () => {
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousBodyOverflow;
      document.body.style.touchAction = previousBodyTouchAction;
    };
  }, [open]);

  useEffect(()=>{
    if(!open||!eventId||builderOpen)return undefined;
    const controller=new AbortController();
    let cancelled=false;
    setFallbackLoading(true);setFallbackError('');
    async function load(){
      try{
        const response=await fetch('/api/membro/escala/by-client?eventId='+encodeURIComponent(eventId),{cache:'no-store',signal:controller.signal,headers:workspaceId?{'x-workspace-id':workspaceId}:undefined});
        const result=await response.json().catch(()=>null);
        if(!response.ok||!result?.ok||result?.event?.id!==eventId||!Array.isArray(result.musicians)){const error=Error(result?.error||'Não foi possível confirmar a escala.');error.status=response.status;throw error;}
        if(cancelled)return;
        setFresh(result.musicians);
        onRosterUpdated?.(eventId,result.musicians);
      }catch(error){
        if(!cancelled){setFallbackError(error?.message||'Não foi possível atualizar a escala.');if([401,403,404].includes(error?.status)){setFresh([]);onRosterUpdated?.(eventId,[]);}}
      }finally{if(!cancelled)setFallbackLoading(false);}
    }
    load();
    return()=>{cancelled=true;controller.abort();};
  },[open,eventId,workspaceId,refreshKey,syncRevision,builderOpen]);
  if (!open) return null;
  // Pelo Portal Amethyst ("Editar escala"), abre direto a montagem do Admin 2.0; fechar volta à ficha.
  if (abrirMontagem && immediateEventId) return canEditScale ? <MontagemEscalaMembro eventId={immediateEventId} eventTitle={eventTitle} subtitulo="Montar escala" eventos={agendaEventos} escalas={escalas} onClose={onClose} /> : null;
  function handleBackdropClick(e) { if (e.target === e.currentTarget) onClose?.(); }
  function closeBuilderAndRefresh() { setBuilderOpen(false); setFallbackLoading(true); setRefreshKey(value=>value+1); }

  return (
    <>
      <div className="fixed inset-0 z-[180] bg-black/70 backdrop-blur-[4px]" onClick={handleBackdropClick}>
        <div className="flex h-[100dvh] items-end justify-center overflow-hidden px-0 pt-[env(safe-area-inset-top,0px)]">
          <div className="flex h-[min(92dvh,calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)))] w-full max-w-[500px] flex-col overflow-hidden rounded-t-[22px] border border-white/10 bg-[#1a1230] text-white shadow-[0_24px_80px_rgba(0,0,0,0.42)] md:my-6 md:h-auto md:max-h-[88vh] md:rounded-[20px]" onClick={(e) => e.stopPropagation()}>
            <div className="shrink-0">
              <div className="mx-auto mt-3 h-1 w-9 rounded-full bg-white/15" />
              <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/10 bg-[#1a1230] px-5 py-4">
                <div className="min-w-0 flex-1"><div className="text-[18px] font-black tracking-[-0.03em] text-white">👥 Escala</div><div className="mt-1 truncate text-[12px] font-semibold text-white/55">{eventTitle || 'Evento'}</div></div>
                <div className="flex items-center gap-2">
                  {canEditScale && immediateEventId && !(fallbackLoading&&!hasScale) && !(fallbackError&&!hasScale) ? <button type="button" onClick={() => setBuilderOpen(true)} className="rounded-[12px] border border-violet-400/25 bg-violet-500/10 px-3 py-2 text-[11px] font-black text-violet-200 transition active:scale-[0.98]">{hasScale ? 'Editar' : 'Montar'}</button> : null}
                  <button type="button" aria-label="Fechar escala" onClick={onClose} className="flex min-h-11 min-w-11 touch-manipulation items-center justify-center rounded-[12px] border border-white/10 bg-[#241b3d] px-3 py-2 text-[13px] font-extrabold text-white transition active:scale-[0.98]">✕</button>
                </div>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom,0px)+16px)] pt-4 [-webkit-overflow-scrolling:touch]">
              <EventServices eventId={immediateEventId} />
              {fallbackError&&<div role="alert" className="mb-3 rounded-xl border border-amber-300/20 bg-amber-500/10 p-3 text-xs text-amber-100">{fallbackError} {hasScale?'Exibindo última escala carregada.':''}<button type="button" onClick={()=>setRefreshKey(v=>v+1)} className="ml-2 underline">Tentar novamente</button></div>}
              {fallbackLoading && !hasScale ? <div className="space-y-2">{[0,1,2].map((key) => <div key={key} className="h-[92px] animate-pulse rounded-[16px] border border-white/10 bg-white/5" />)}</div> : !hasScale ? <div className="rounded-[16px] border border-dashed border-white/10 bg-white/5 px-4 py-5 text-center"><div className="text-[14px] font-semibold text-white/70">{fallbackError?'Não foi possível confirmar a escala.':'Sem escala montada até o momento.'}</div><div className="mt-1 text-[12px] font-medium text-white/50">{fallbackError || 'A escala deste evento ainda não foi definida pela administração.'}</div></div> : <div className="space-y-2">{displayedMusicians.map((item, index) => <MusicianRow key={`${item?.id || item?.musician_id || index}`} item={item} eventTitle={eventTitle} />)}</div>}
            </div>
          </div>
        </div>
      </div>
      {builderOpen && immediateEventId ? <MontagemEscalaMembro eventId={immediateEventId} eventTitle={eventTitle} subtitulo="Montar escala" eventos={agendaEventos} escalas={escalas} onClose={abrirMontagem ? onClose : closeBuilderAndRefresh} /> : null}
    </>
  );
}
