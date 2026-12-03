'use client';
import Link from 'next/link';
import { Radio, ChevronRight, BookOpen, Users } from 'lucide-react';
import ServiceSpecsSummary from '@/components/contracts/ServiceSpecsSummary';

import { useMemo, useState } from 'react';
import { normalizeTimeStrict } from '@/lib/time/normalize-time';
import BandNotesButton from '@/components/events/BandNotesButton';
import {
  addHoursToTime,
  formatDateBR,
  formatTimeShort,
} from '../../lib/membro/membro-invites';

function getWeekdayLabel(dateValue) {
  if (!dateValue) return '';
  const date = new Date(`${dateValue}T12:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  const weekdays = [
    'Domingo',
    'Segunda',
    'Terça',
    'Quarta',
    'Quinta',
    'Sexta',
    'Sábado',
  ];
  return weekdays[date.getDay()] || '';
}

function getDaysDiff(dateValue) {
  if (!dateValue) return null;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const [y, m, d] = String(dateValue).split('-').map(Number);
  const eventDate = new Date(y, (m || 1) - 1, d || 1);

  if (Number.isNaN(eventDate.getTime())) return null;

  const diffMs = eventDate.getTime() - today.getTime();
  return Math.round(diffMs / 86400000);
}

function isEventPast(item) {
  if (!item?.eventDate) return false;

  const now = new Date();
  const eventDateTime = new Date(
    `${item.eventDate}T${item.eventTime || '23:59:59'}`
  );

  if (Number.isNaN(eventDateTime.getTime())) return false;
  return eventDateTime.getTime() < now.getTime();
}

function isEventDone(item) {
  return !!item?.isDone || isEventPast(item);
}

function getCountdown(item) {
  const days = getDaysDiff(item?.eventDate);
  const done = isEventDone(item);

  if (done) {
    return {
      label: 'Concluído',
      className: 'bg-slate-500/15 text-slate-300 border-slate-400/20',
    };
  }

  if (days === 0) {
    return {
      label: 'HOJE! ⚡',
      className: 'bg-rose-500/14 text-rose-200 border-rose-400/20',
    };
  }

  if (days === 1) {
    return {
      label: 'Amanhã! ⚡',
      className: 'bg-rose-500/14 text-rose-200 border-rose-400/20',
    };
  }

  if (typeof days === 'number' && days < 0) {
    return {
      label: 'Concluído',
      className: 'bg-slate-500/15 text-slate-300 border-slate-400/20',
    };
  }

  if (typeof days === 'number' && days <= 7) {
    return {
      label: `Em ${days} dias`,
      className: 'bg-amber-500/14 text-amber-200 border-amber-400/20',
    };
  }

  if (typeof days === 'number') {
    return {
      label: `Em ${days} dias`,
      className: 'bg-violet-500/14 text-violet-200 border-violet-400/20',
    };
  }

  return {
    label: 'Agenda',
    className: 'bg-white/10 text-white/70 border-white/10',
  };
}

function getFormationTone(value) {
  const s = String(value || '').toLowerCase();

  if (s.includes('sexteto')) return 'bg-pink-500/12 text-pink-200 border-pink-400/20';
  if (s.includes('quinteto')) return 'bg-emerald-500/12 text-emerald-200 border-emerald-400/20';
  if (s.includes('quarteto')) return 'bg-amber-500/12 text-amber-200 border-amber-400/20';
  if (s.includes('trio')) return 'bg-violet-500/12 text-violet-200 border-violet-400/20';
  if (s.includes('duo')) return 'bg-sky-500/12 text-sky-200 border-sky-400/20';
  if (s.includes('solo')) return 'bg-slate-500/12 text-slate-200 border-slate-400/20';

  return 'bg-violet-500/12 text-violet-200 border-violet-400/20';
}

function MonthChip({ value, label, tone = 'default' }) {
  const tones = {
    default: 'text-white',
    emerald: 'text-emerald-300',
    amber: 'text-amber-300',
    rose: 'text-rose-300',
  };

  return (
    <div className="flex items-center gap-2 whitespace-nowrap rounded-[12px] border border-[#352a55] bg-[#1e1535] px-4 py-3 text-[13px] font-extrabold shadow-[0_4px_20px_rgba(0,0,0,.22)]">
      <span className={`text-[18px] font-black ${tones[tone] || tones.default}`}>
        {value}
      </span>
      <span className="text-white/82">{label}</span>
    </div>
  );
}

function MonthPicker({
  open,
  currentMonth,
  onClose,
  onApplyMonth,
  onApplyDate,
}) {
  const [tempYear, setTempYear] = useState(currentMonth.getFullYear());
  const [tempMonth, setTempMonth] = useState(currentMonth.getMonth() + 1);
  const [tempDate, setTempDate] = useState('');

  const months = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ];

  if (!open) return null;

  function handleBackdropClick(e) {
    if (e.target === e.currentTarget) onClose?.();
  }

  return (
    <div
      className="fixed inset-0 z-[155] bg-black/70 backdrop-blur-[4px]"
      onClick={handleBackdropClick}
    >
      <div className="flex h-[100dvh] items-end justify-center overflow-hidden px-0 md:items-center md:px-6">
        <div
          className="flex h-[78dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[28px] border border-white/10 bg-[#1a1230] text-white shadow-[0_24px_80px_rgba(0,0,0,0.45)] md:h-auto md:max-h-[88vh] md:rounded-[28px]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shrink-0 border-b border-white/10 px-5 py-4">
            <div className="mx-auto mb-3 h-1.5 w-14 rounded-full bg-white/15 md:hidden" />
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-[12px] font-black uppercase tracking-[0.12em] text-violet-200/70">
                  Navegação da agenda
                </div>
                <div className="mt-1 text-[20px] font-black">Escolher mês ou data</div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="rounded-[14px] border border-white/10 bg-[#241b3d] px-4 py-2 text-[13px] font-extrabold"
              >
                Fechar
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
            <div className="space-y-5">
              <div className="rounded-[20px] border border-white/10 bg-[#1e1535] p-4">
                <div className="text-[11px] font-black uppercase tracking-[0.1em] text-white/45">
                  Seleção rápida
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <label className="space-y-2">
                    <span className="text-[12px] font-bold text-white/65">Ano</span>
                    <input
                      type="number"
                      value={tempYear}
                      onChange={(e) =>
                        setTempYear(Number(e.target.value || new Date().getFullYear()))
                      }
                      className="w-full rounded-[14px] border border-white/10 bg-[#241b3d] px-4 py-3 text-[15px] font-extrabold text-white outline-none"
                    />
                  </label>

                  <label className="space-y-2">
                    <span className="text-[12px] font-bold text-white/65">Mês</span>
                    <select
                      value={tempMonth}
                      onChange={(e) => setTempMonth(Number(e.target.value))}
                      className="w-full rounded-[14px] border border-white/10 bg-[#241b3d] px-4 py-3 text-[15px] font-extrabold text-white outline-none"
                    >
                      {months.map((month, index) => (
                        <option key={month} value={index + 1}>
                          {month}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    onApplyMonth?.(tempYear, tempMonth);
                    onClose?.();
                  }}
                  className="mt-4 w-full rounded-[16px] bg-gradient-to-r from-violet-500 to-fuchsia-500 px-5 py-4 text-[15px] font-black text-white"
                >
                  Ir para mês selecionado
                </button>
              </div>

              <div className="rounded-[20px] border border-white/10 bg-[#1e1535] p-4">
                <div className="text-[11px] font-black uppercase tracking-[0.1em] text-white/45">
                  Data específica
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
                  <input
                    type="date"
                    value={tempDate}
                    onChange={(e) => setTempDate(e.target.value)}
                    className="rounded-[14px] border border-white/10 bg-[#241b3d] px-4 py-3 text-[15px] font-extrabold text-white outline-none"
                  />

                  <button
                    type="button"
                    onClick={() => {
                      if (!tempDate) return;
                      onApplyDate?.(tempDate);
                      onClose?.();
                    }}
                    className="rounded-[16px] border border-white/10 bg-white/10 px-5 py-4 text-[14px] font-black text-white"
                  >
                    Ir para data
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function rolesFrom(value){return (Array.isArray(value)?value:[value]).flatMap(v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[()]/g,' ').replace(/\b(voz|vocal) masculina e feminina\b/g,'voz masculina, voz feminina').replace(/\bvocal masculino e feminino\b/g,'voz masculina, voz feminina').replace(/\bvoz\s+(?=piano\b|teclado\b)/g,'voz, ').split(/[,;|/]|\s+e\s+/).map(s=>s.trim()).filter(Boolean)).map(s=>{if(/^(piano|pianista|teclado|tecladista|tecado|keys|keyboard)$/.test(s))return 'teclado';if(/^(voz masculina|vocal masculino|cantor masculino|cantor|voz homem)$/.test(s))return 'voz masculina';if(/^(voz feminina|vocal feminino|cantora feminina|cantora|voz mulher)$/.test(s))return 'voz feminina';if(/^(voz|vocal|solo vocal)$/.test(s))return 'voz';if(/^(violino|violinista|violin)$/.test(s))return 'violino';if(/^(violao|violonista)$/.test(s))return 'violao';if(/^(sax|saxofone|saxofonista)$/.test(s))return 'sax';if(/^(guitarra|guitarrista)$/.test(s))return 'guitarra';if(/^(baixo|baixista|contrabaixo)$/.test(s))return 'baixo';if(/^(bateria|baterista)$/.test(s))return 'bateria';return s;});}

function canSeeScaleCoverage(member){return member?.isAdmin===true||(member?.is_active===true&&member?.workspace_id==='f36dcd9b-22a9-487a-bf2e-691d17bd6294'&&['b74d3a6a-5565-4602-892f-7f9a9e29c13d','8bb955e4-6f67-487c-9beb-f124ab264d80'].includes(member?.id));}

function scaleCoverage(item,rows,member){if(!canSeeScaleCoverage(member)||!item?.isGlobalAgenda||!Array.isArray(rows)||!item.eventId)return null;const available=new Map();for(const row of rows){if(String(row.event_id)!==String(item.eventId)||row.is_active===false||!['confirmed','pending'].includes(String(row.status||'').toLowerCase())||!row.musician_id)continue;const roles=rolesFrom(row.role);if(roles.length&&roles.every(r=>/^(som|sonorizacao|tecnico de som|operador de som)$/.test(r)))continue;available.set(String(row.musician_id),roles);}if(!available.size)return {state:'empty',label:'Escala não montada'};const services=Array.isArray(item.serviceSpecs)?item.serviceSpecs.filter(s=>rolesFrom(s.roles).length):[];const requirements=services.length?services.map(s=>({roles:rolesFrom(s.roles),formation:s.formation})): [{roles:rolesFrom(item.instruments),formation:item.formation}];const formationCount=v=>({solo:1,duo:2,trio:3,quarteto:4,quinteto:5,sexteto:6,septeto:7,octeto:8}[String(v||'').trim().toLowerCase()]||0);let hasRequirements=false;const missing=[];for(const req of requirements){const required=req.roles.slice().sort((a,b)=>Number(a==='voz')-Number(b==='voz'));const roster=[...available.values()];const count=Math.max(required.length,formationCount(req.formation));if(!count)continue;hasRequirements=true;const assigned=new Map();function match(i,seen){for(let j=0;j<roster.length;j++){if(seen.has(j)||!roster[j].some(r=>r===required[i]||(required[i]==='voz'&&['voz masculina','voz feminina'].includes(r))))continue;seen.add(j);if(!assigned.has(j)||match(assigned.get(j),seen)){assigned.set(j,i);return true;}}return false;}for(let i=0;i<required.length;i++)if(!match(i,new Set()))missing.push(required[i]);if(available.size<count)missing.push('músicos faltantes');}if(!hasRequirements)return null;return missing.length?{state:'partial',label:'Escala parcial: '+[...new Set(missing)].join(', ')}:{state:'complete',label:'Escala montada'};}

function EventActionButton({ children, onClick, scaleState }) {
  const tone = scaleState?.state === 'empty' ? 'border-red-400/55 bg-red-500/15 text-red-300' : scaleState?.state === 'partial' ? 'border-orange-400/55 bg-orange-500/15 text-orange-300' : 'border-[#352a55] bg-[#241b3d] text-[#f1eeff]';
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick?.();
      }}
      title={scaleState?.label}
      aria-label={scaleState?.label}
      className={`flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-[12px] border px-3 py-2 text-[12px] font-extrabold transition active:scale-[0.98] ${tone}`}
    >
      {children}
    </button>
  );
}

function SectionDivider({ label }) {
  return (
    <div className="flex items-center gap-3 px-1 pt-2">
      <div className="h-px flex-1 bg-white/10" />
      <div className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-white/40">
        {label}
      </div>
      <div className="h-px flex-1 bg-white/10" />
    </div>
  );
}

function getAgendaVisualMeta(item) {
  const isCompleted = isEventDone(item);
  if (isCompleted) {
    return {
      label: 'CONCLUÍDO',
      badgeClass: 'border-slate-300/25 bg-slate-500/15 text-slate-200',
      cardClass: 'border-slate-400/20 bg-[linear-gradient(135deg,rgba(100,116,139,.12),#17151d)]',
      railClass: 'bg-slate-500',
    };
  }

  const isGlobalAgenda = item?.isGlobalAgenda === true || item?.sourceFlags?.globalAgenda === true;
  const isPersonalInvite = item?.isPersonalInvite === true || item?.sourceFlags?.personalInvite === true || !isGlobalAgenda;
  const status = String(item?.inviteStatus || '').trim().toLowerCase();

  if (isPersonalInvite && status === 'pending') {
    return {
      label: 'MEU CONVITE • RESPONDER',
      badgeClass: 'border-amber-300/30 bg-amber-500/15 text-amber-200',
      cardClass: 'border-amber-400/35 bg-[linear-gradient(135deg,rgba(245,158,11,.12),#1e1535)]',
      railClass: 'bg-amber-400',
    };
  }

  if (isPersonalInvite && status === 'declined') {
    return {
      label: 'MEU CONVITE • RECUSADO',
      badgeClass: 'border-rose-300/30 bg-rose-500/15 text-rose-200',
      cardClass: 'border-rose-400/30 bg-[linear-gradient(135deg,rgba(244,63,94,.10),#1e1535)]',
      railClass: 'bg-rose-500',
    };
  }

  if (isPersonalInvite) {
    return {
      label: 'MINHA ESCALA • CONFIRMADO',
      badgeClass: 'border-emerald-300/30 bg-emerald-500/15 text-emerald-200',
      cardClass: 'border-emerald-400/35 bg-[linear-gradient(135deg,rgba(16,185,129,.12),#1e1535)]',
      railClass: 'bg-emerald-500',
    };
  }

  return {
    label: 'AGENDA GLOBAL',
    badgeClass: 'border-violet-300/25 bg-violet-500/12 text-violet-200',
    cardClass: 'border-[#352a55] bg-[#1e1535]',
    railClass: 'bg-violet-500',
  };
}

function EventCard({
  item,
  member,
  scaleRows,
  onOpenScale,
  onOpenRepertoire,
  onOpenMaps,
  onOpenDetails,
}) {
  const countdown = getCountdown(item);
  const done = isEventDone(item);
  const arrivalTime = addHoursToTime(item?.eventTime, -2);
  const formationTone = getFormationTone(item?.formation);
  const agendaVisual = getAgendaVisualMeta(item);
  const scaleState = !done ? scaleCoverage(item, scaleRows, member) : null;
  const canEditBandNotes = member?.isAdmin === true || member?.canManageSchedules === true;
  const workspaceId = member?.workspaceId || member?.workspace_id || '';

  return (
    <article
      onClick={() => onOpenDetails?.(item)}
      className={`relative overflow-hidden rounded-[18px] border p-[18px] text-[#f1eeff] shadow-[0_4px_20px_rgba(0,0,0,.3)] transition active:scale-[0.995] xl:rounded-[22px] xl:p-[20px] ${agendaVisual.cardClass}`}
    >
      <div className={`absolute left-0 top-0 h-full w-[4px] ${agendaVisual.railClass}`} />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[15px] font-black tracking-[-0.02em] text-white xl:text-[16px]">
            📅 {formatDateBR(item?.eventDate)} • {getWeekdayLabel(item?.eventDate)} •{' '}
            {formatTimeShort(item?.eventTime)}
          </div>
        </div>

        <div
          className={`shrink-0 rounded-full border px-2 py-1 text-[11px] font-bold ${countdown.className}`}
        >
          {countdown.label}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.08em] ${agendaVisual.badgeClass}`}>
          {agendaVisual.label}
        </span>
      </div>

      <div className="mt-2 text-[17px] font-black tracking-[-0.02em] xl:text-[19px]">
        {done ? '✅ ' : ''}
        {item?.clientName || 'Evento'}
      </div>

      <div className="mt-2 flex items-start gap-2 text-[13px] font-semibold text-[#a89ec8] xl:text-[14px]">
        <span className="shrink-0">📍</span>
        <span className="line-clamp-1">{item?.locationName || '-'}</span>
      </div>

      {item?.serviceSpecs?.length ? <ServiceSpecsSummary row={{ service_specs: item.serviceSpecs }} /> : null}
      <div className="mt-1 flex items-start gap-2 text-[13px] font-semibold text-[#a89ec8] xl:text-[14px]">
        <span className="shrink-0">🎵</span>
        <span className="line-clamp-1">{item?.instruments || item?.formation || '-'}</span>
      </div>

      <div className="mt-1 flex items-start gap-2 text-[13px] font-semibold text-[#a89ec8] xl:text-[14px]">
        <span className="shrink-0">🕑</span>
        <span>Chegada às {arrivalTime}</span>
      </div>

      {item?.hasReception && (item?.receptionDurationLabel || Number(item?.receptionHours)>0) ? (
        <div className="mt-1 flex items-start gap-2 text-[13px] font-semibold text-[#a89ec8] xl:text-[14px]">
          <span className="shrink-0">🕓</span>
          <span>Receptivo: {item.receptionDurationLabel || `${item.receptionHours}h`}</span>
        </div>
      ) : null}

      {item?.hasAntesala ? (
        <div className="mt-1 flex items-start gap-2 text-[13px] font-semibold text-[#a89ec8] xl:text-[14px]">
          <span className="shrink-0">🎶</span>
          <span>
            Antessala (recepção dos convidados):{' '}
            {item?.antesalaDurationMinutes
              ? `${item.antesalaDurationMinutes} min`
              : 'Incluída'}
          </span>
        </div>
      ) : null}

      {item?.hasSound ? (
        <div className="mt-1 flex items-start gap-2 text-[13px] font-semibold text-[#a89ec8] xl:text-[14px]">
          <span className="shrink-0">🔊</span>
          <span>Com sonorização</span>
        </div>
      ) : null}

      <span
        className={`mt-3 inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-extrabold ${formationTone}`}
      >
        🎼 {item?.formation || '-'}
      </span>

      <div className="absolute right-[18px] top-[46%] z-10 -translate-y-1/2">
        <BandNotesButton
          eventId={item?.eventId}
          eventName={item?.clientName}
          eventDate={item?.eventDate}
          eventTime={item?.eventTime}
          initialNotes={item?.bandNotes}
          initialUpdatedAt={item?.bandNotesUpdatedAt}
          initialUpdatedBy={item?.bandNotesUpdatedBy}
          canEdit={canEditBandNotes}
          workspaceId={workspaceId}
          dark
        />
      </div>

      <div className="mt-[14px] flex flex-wrap gap-2">
        <EventActionButton onClick={() => onOpenScale(item)} scaleState={scaleState}>
          {scaleState && scaleState.state !== 'complete' ? <Users size={15} aria-hidden="true" /> : '👥'} Escala
        </EventActionButton>

        <EventActionButton onClick={() => onOpenRepertoire(item)}>
          🎼 Repertório
        </EventActionButton>

        <EventActionButton onClick={() => onOpenMaps(item)}>
          🗺 Maps
        </EventActionButton>
      </div>
      {item?.eventId && <Link onClick={e=>e.stopPropagation()} href={'/membro/live/'+encodeURIComponent(item.eventId)} className="mt-3 flex min-h-12 items-center gap-2.5 rounded-[13px] border border-violet-300/20 bg-violet-500/15 px-3 py-2 text-violet-100 transition active:scale-[.98] active:bg-violet-500/25">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-violet-500/20" aria-hidden="true"><Radio size={17}/></span>
        <span className="min-w-0 flex-1"><span className="block text-[13px] font-bold tracking-wide">Harmonics Live</span><span className="block text-[10px] font-medium text-violet-200/65">Preparar e executar</span></span>
        <ChevronRight size={17} className="text-violet-300" aria-hidden="true"/>
      </Link>}
      {item?.eventId && !done && canEditBandNotes && <Link onClick={e=>e.stopPropagation()} href={'/membro/live/'+encodeURIComponent(item.eventId)+'?prepare=1'} className="mt-2 flex min-h-11 items-center gap-2 rounded-xl border border-white/10 bg-white/[.035] px-3 text-[12px] font-semibold text-violet-200">
        <BookOpen size={16}/><span className="flex-1">Preparar repertório</span><ChevronRight size={16}/>
      </Link>}
    </article>
  );
}

function getMonthLabel(date) {
  return new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function isSameMonth(dateValue, baseDate) {
  if (!dateValue) return false;
  const date = new Date(`${dateValue}T12:00:00`);
  if (Number.isNaN(date.getTime())) return false;

  return (
    date.getFullYear() === baseDate.getFullYear() &&
    date.getMonth() === baseDate.getMonth()
  );
}

function sortByEventDateAsc(items = []) {
  return [...items].sort((a, b) => {
    const aTime = new Date(
      `${a?.eventDate || ''}T${normalizeTimeStrict(a?.eventTime) || '00:00'}`
    ).getTime();
    const bTime = new Date(
      `${b?.eventDate || ''}T${normalizeTimeStrict(b?.eventTime) || '00:00'}`
    ).getTime();

    return aTime - bTime;
  });
}

export default function MembroEscalasTab({
  member,
  confirmados = [],
  scaleRows,
  onOpenRepertoire,
  onOpenMaps,
  onOpenScale,
}) {
  const [currentMonth, setCurrentMonth] = useState(
    () => {
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth(), 1);
    }
  );
  const [pickerOpen, setPickerOpen] = useState(false);

  const monthItems = useMemo(() => {
    return sortByEventDateAsc(confirmados).filter((item) =>
      isSameMonth(item?.eventDate, currentMonth)
    );
  }, [confirmados, currentMonth]);

  const hojeDoMes = useMemo(
    () =>
      monthItems.filter((item) => {
        const days = getDaysDiff(item?.eventDate);
        return days === 0 && !isEventDone(item);
      }),
    [monthItems]
  );

  const proximosDoMes = useMemo(
    () =>
      monthItems.filter((item) => {
        const days = getDaysDiff(item?.eventDate);
        return typeof days === 'number' && days > 0 && !isEventDone(item);
      }),
    [monthItems]
  );

  const concluidosDoMes = useMemo(
    () => monthItems.filter((item) => isEventDone(item)),
    [monthItems]
  );

  const monthLabel = useMemo(() => {
    const label = getMonthLabel(currentMonth);
    return label.charAt(0).toUpperCase() + label.slice(1);
  }, [currentMonth]);

  function goPrevMonth() {
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  }

  function goNextMonth() {
    setCurrentMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  }

  function applyMonth(year, month) {
    setCurrentMonth(new Date(year, month - 1, 1));
  }

  function applyDate(dateValue) {
    const date = new Date(`${dateValue}T12:00:00`);
    if (Number.isNaN(date.getTime())) return;
    setCurrentMonth(new Date(date.getFullYear(), date.getMonth(), 1));
  }

  function handleOpenDetails(item) {
    onOpenScale?.(item);
  }

  return (
    <section className="space-y-4 xl:space-y-5">
      <div className="rounded-[28px] border border-white/10 bg-[linear-gradient(135deg,#0f0a1e_0%,#1a1040_50%,#2d1b69_100%)] px-5 py-4 shadow-[0_18px_40px_rgba(0,0,0,0.20)] xl:px-6 xl:py-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-black xl:h-10 xl:w-10">
              <span className="font-serif text-[13px] italic text-white xl:text-[14px]">H</span>
            </div>

            <div className="min-w-0">
              <div className="text-[18px] font-black text-white xl:text-[20px]">Harmonics</div>
              <div className="text-[11px] font-semibold text-[#a89ec8] xl:text-[12px]">
                {member?.name || 'Membro'} • Member
              </div>
            </div>
          </div>

          <span className="rounded-full bg-gradient-to-r from-violet-600 to-violet-300 px-3 py-1 text-[10px] font-extrabold tracking-[0.05em] text-white">
            MEMBER
          </span>
        </div>
      </div>

      <div className="grid grid-cols-[56px_1fr_56px] items-center gap-4 px-1 xl:grid-cols-[64px_1fr_64px]">
        <button
          type="button"
          onClick={goPrevMonth}
          className="flex h-14 w-14 items-center justify-center rounded-[12px] border border-[#352a55] bg-[#1e1535] text-[20px] font-extrabold text-white active:scale-[0.95] xl:h-16 xl:w-16 xl:text-[22px]"
        >
          ◀
        </button>

        <button
          type="button"
          onClick={() => setPickerOpen(true)}
          className="w-full rounded-[12px] border border-[#352a55] bg-[#1e1535] px-4 py-4 text-center text-[20px] font-black text-white shadow-[0_4px_20px_rgba(0,0,0,.24)] xl:py-5 xl:text-[24px]"
        >
          {monthLabel}
        </button>

        <button
          type="button"
          onClick={goNextMonth}
          className="flex h-14 w-14 items-center justify-center rounded-[12px] border border-[#352a55] bg-[#1e1535] text-[20px] font-extrabold text-white active:scale-[0.95] xl:h-16 xl:w-16 xl:text-[22px]"
        >
          ▶
        </button>
      </div>

      <div className="flex gap-2 overflow-x-auto px-1 pb-1">
        <MonthChip value={monthItems.length} label="eventos" />
        <MonthChip value={hojeDoMes.length} label="hoje" tone="rose" />
        <MonthChip value={proximosDoMes.length} label="próximos" tone="amber" />
        <MonthChip value={concluidosDoMes.length} label="concluídos" tone="emerald" />
      </div>

      {monthItems.length === 0 ? (
        <div className="rounded-[16px] border border-dashed border-white/10 bg-white/5 px-5 py-10 text-center text-[15px] font-bold text-white/60">
          Nenhuma escala em {monthLabel}
        </div>
      ) : (
        <div className="space-y-3">
          {hojeDoMes.length > 0 ? <SectionDivider label="⚡ Hoje" /> : null}
          {hojeDoMes.map((item) => (
            <EventCard
              key={item.id}
              item={item}
              member={member}
              scaleRows={scaleRows}
              onOpenScale={onOpenScale}
              onOpenRepertoire={onOpenRepertoire}
              onOpenMaps={onOpenMaps}
              onOpenDetails={handleOpenDetails}
            />
          ))}

          {proximosDoMes.length > 0 ? <SectionDivider label="🗓 Próximos" /> : null}
          {proximosDoMes.map((item) => (
            <EventCard
              key={item.id}
              item={item}
              member={member}
              scaleRows={scaleRows}
              onOpenScale={onOpenScale}
              onOpenRepertoire={onOpenRepertoire}
              onOpenMaps={onOpenMaps}
              onOpenDetails={handleOpenDetails}
            />
          ))}

          {concluidosDoMes.length > 0 ? <SectionDivider label="✅ Concluídos" /> : null}
          {concluidosDoMes.map((item) => (
            <EventCard
              key={item.id}
              item={item}
              member={member}
              scaleRows={scaleRows}
              onOpenScale={onOpenScale}
              onOpenRepertoire={onOpenRepertoire}
              onOpenMaps={onOpenMaps}
              onOpenDetails={handleOpenDetails}
            />
          ))}
        </div>
      )}

      <MonthPicker
        open={pickerOpen}
        currentMonth={currentMonth}
        onClose={() => setPickerOpen(false)}
        onApplyMonth={applyMonth}
        onApplyDate={applyDate}
      />
    </section>
  );
}
