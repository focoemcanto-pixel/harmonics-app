'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import MemberLink from './MemberLink';
import { CalendarDays, CalendarCheck, Bell, Music2, Search, MapPin, Clock, Users, PlayCircle, Radio, MessageCircle, ChevronLeft, ChevronRight, AlertTriangle, X } from 'lucide-react';
import { formatDateBR, formatTimeShort, addHoursToTime } from '../../lib/membro/membro-invites';
import { buildHome, greeting, homeScaleCoverage, searchEvents } from '@/lib/membro/home-model.mjs';
import { buildWhatsAppUrl, resolveSupportWhatsAppConfig } from '@/lib/whatsapp/support-config';
import { MemberAgendaEventCard } from './MembroEscalasTab';

const panel='rounded-[22px] border border-violet-200/10 bg-[#1b142c]';
const action='flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[.06] px-3 text-xs font-bold text-violet-100 transition active:scale-[.98] disabled:opacity-40';
const labels={empty:'Escalas não montadas',partial:'Escalas incompletas',pending:'Repertórios pendentes',review:'Revisões solicitadas'};
const tone={empty:'text-red-300 bg-red-500/10',partial:'text-orange-300 bg-orange-500/10',pending:'text-amber-300 bg-amber-500/10',review:'text-violet-200 bg-violet-500/10'};
const dateLabel=day=>new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'}).format(new Date(day+'T12:00:00Z'));

function Metric({Icon,value,label,style,onClick}){
  return <button type="button" onClick={onClick} className={'min-w-0 rounded-2xl border border-white/10 p-3 text-left transition active:scale-[.98] '+style}>
    <Icon size={18} aria-hidden="true"/><div className="mt-2 text-[26px] font-black leading-none tabular-nums">{value}</div>
    <div className="mt-2 text-[11px] font-semibold leading-tight text-white/70">{label}</div>
  </button>;
}

export function EventHero({item,member,scaleRows,onGoRepertoire,onOpenScale,onOpenMaps,ready,today}){
  const coverage=homeScaleCoverage(item,scaleRows,member);
  const role=(!item.isGlobalAgenda||item.isPersonalInvite)&&item.inviteStatus==='confirmed'?item.suggestedRoleName:'';
  const arrival=item.eventTime?addHoursToTime(item.eventTime,-2):'';
  const days=Math.round((Date.parse(item.eventDate)-Date.parse(today))/86400000);
  const label=days===0?'Hoje':days===1?'Amanhã':'Em '+days+' dias';
  return <article className="overflow-hidden rounded-[24px] border border-violet-300/20 bg-[linear-gradient(145deg,#322052_0%,#211636_48%,#171125_100%)] p-4 shadow-[0_15px_40px_rgba(0,0,0,.24)] sm:p-5">
    <div className="flex items-center justify-between gap-2"><span className="rounded-full border border-violet-200/20 bg-violet-400/15 px-3 py-1 text-xs font-bold text-violet-100">{label}</span><CalendarDays size={20} className="text-violet-300"/></div>
    <h3 className="mt-3 break-words text-2xl font-black tracking-tight text-white">{item.clientName||'Evento'}</h3>
    <p className="mt-1 text-sm font-semibold text-violet-200 capitalize">{dateLabel(item.eventDate)} · {formatTimeShort(item.eventTime)}</p>
    {item.locationName&&<div className="mt-3 flex items-start gap-2 text-sm text-white/70"><MapPin size={16} className="mt-0.5 shrink-0"/><span>{item.locationName}</span></div>}
    <div className="my-4 grid grid-cols-2 gap-3 border-y border-white/10 py-3 text-sm">
      {item.formation&&<div><div className="text-xs text-white/50">Formação</div><div className="font-bold text-white">{item.formation}</div></div>}
      {arrival&&<div><div className="flex items-center gap-1 text-xs text-white/50"><Clock size={13}/> Chegada</div><div className="font-bold text-white">{arrival}</div></div>}
      {role&&<div className="col-span-2"><div className="text-xs text-white/50">Minha função</div><div className="font-bold text-white">{role}</div></div>}
    </div>
    <button type="button" onClick={()=>onGoRepertoire(item)} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-600 px-3 text-sm font-extrabold text-white active:bg-violet-500"><PlayCircle size={19}/>{ready?'Estudar repertório':'Ver repertório'}</button>
    <div className="mt-2 grid grid-cols-2 gap-2">
      <button type="button" onClick={()=>onOpenScale(item)} title={coverage?.label} className={action+' '+(coverage?.state==='empty'?'!border-red-400/40 !bg-red-500/10 !text-red-300':coverage?.state==='partial'?'!border-orange-400/40 !bg-orange-500/10 !text-orange-300':'')}><Users size={16}/> Escala</button>
      <button type="button" disabled={!item.locationName} onClick={()=>onOpenMaps(item)} className={action}><MapPin size={16}/> Rota</button>
    </div>
    <MemberLink href={'/membro/live/'+encodeURIComponent(item.eventId)} className="mt-3 flex min-h-12 items-center gap-3 rounded-xl border border-violet-300/15 bg-violet-400/10 px-3 py-2 text-violet-100"><Radio size={19}/><span className="flex-1 text-sm font-bold">Harmonics Live <span className="block text-[11px] font-normal text-white/55">Preparar e executar</span></span><ChevronRight size={16}/></MemberLink>
  </article>;
}

function TodayCarousel({ items, readyIds, today, ...eventProps }) {
  const track = useRef(null);
  const [position, setPosition] = useState(0);
  const index = Math.min(position, items.length - 1);
  const move = next => {
    const scroller = track.current;
    const slide = scroller?.children[next];
    if (slide) scroller.scrollTo({ left: slide.offsetLeft, behavior: 'instant' });
  };
  const onScroll = event => {
    const scroller = event.currentTarget;
    const spacing = scroller.children[1]?.offsetLeft;
    if (spacing) setPosition(Math.round(scroller.scrollLeft / spacing));
  };
  const arrow = 'grid size-11 place-items-center rounded-xl border border-white/10 text-violet-100 disabled:opacity-30';
  return <div className="space-y-2" role="group" aria-label="Carrossel de eventos de hoje">
    <div ref={track} onScroll={onScroll} className="relative flex snap-x snap-mandatory gap-3 overflow-x-auto [scrollbar-width:none]">
      {items.map((item, i) => <div key={item.eventId} className="w-full min-w-0 shrink-0 snap-start" role="group" aria-label={`Evento ${i + 1} de ${items.length}`}>
        <EventHero item={item} ready={readyIds.has(item.eventId)} today={today} {...eventProps} />
      </div>)}
    </div>
    <div className="flex items-center justify-center gap-3">
      <button type="button" aria-label="Evento anterior" disabled={index === 0} onClick={() => move(index - 1)} className={arrow}><ChevronLeft size={18} /></button>
      <span className="min-w-12 text-center text-xs tabular-nums text-white/65" aria-live="polite">{index + 1} de {items.length}</span>
      <button type="button" aria-label="Próximo evento" disabled={index === items.length - 1} onClick={() => move(index + 1)} className={arrow}><ChevronRight size={18} /></button>
    </div>
  </div>;
}

export function ResultList({items,member,scaleRows,onOpenScale,onGoRepertoire,onOpenMaps,restored}){
  const [expanded,setExpanded]=useState('');
  return <div className="space-y-2">
    {items.length===0&&<p className="rounded-xl bg-white/[.04] p-4 text-sm text-white/55">Nenhum evento encontrado.</p>}
    {items.map(item=><div key={item.eventId} className={panel+' overflow-hidden'}>
      <button type="button" aria-expanded={restored?undefined:expanded===item.eventId} onClick={()=>restored?onOpenScale(item):setExpanded(old=>old===item.eventId?'':item.eventId)} className="flex min-h-16 w-full items-center gap-3 p-3 text-left">
        <div className="grid h-12 w-12 shrink-0 place-content-center rounded-xl bg-violet-500/15 text-center text-violet-200"><span className="text-lg font-black leading-none">{item.eventDate.slice(8)}</span><span className="mt-1 text-[10px] font-bold">{item.eventDate.slice(5,7)}/{item.eventDate.slice(0,4)}</span></div>
        <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-white">{item.clientName||'Evento'}</p><p className="truncate text-xs text-white/55">{formatTimeShort(item.eventTime)} · {item.locationName||item.formation||'Evento'}</p></div><ChevronRight size={17} className={'shrink-0 text-violet-300 transition '+(expanded===item.eventId?'rotate-90':'')}/>
      </button>
      {expanded===item.eventId&&<div className="border-t border-white/10 p-2"><MemberAgendaEventCard item={item} member={member} scaleRows={scaleRows} onOpenScale={onOpenScale} onOpenRepertoire={onGoRepertoire} onOpenMaps={onOpenMaps} onOpenDetails={onOpenScale}/></div>}
    </div>)}
  </div>;
}

export default function MembroHomeTab({member,workspaceId,syncStatus,agendaItems=[],repertorios=[],scaleRows=[],resumo,onGoAgenda,onGoRepertoire,onGoPendentes,onOpenScale,onOpenMaps,restored}){
  const [now,setNow]=useState(()=>new Date());
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState('');
  const [limit,setLimit]=useState(12);
  useEffect(()=>{const id=setInterval(()=>setNow(new Date()),60000);return ()=>clearInterval(id);},[]);
  const model=useMemo(()=>buildHome({agendaItems,repertorios,scaleRows,member,now}),[agendaItems,repertorios,scaleRows,member,now]);
  const {today,todayEvents,next,study,week,attention}=model;
  const readyIds=useMemo(()=>new Set(repertorios.map(item=>item.eventId)),[repertorios]);
  const featured=todayEvents[0]||next;
  const results=useMemo(()=>query.trim()?searchEvents(model.events,query):filter==='study'?study:filter==='month'?model.events.filter(i=>i.eventDate.slice(0,7)===today.slice(0,7)):attention?.[filter]||[],[query,filter,model,study,today,attention]);
  const showResults=!!query.trim()||!!filter;
  const selectFilter=value=>{setQuery('');setFilter(value);setLimit(12);};
  const changeQuery=value=>{setQuery(value);setFilter('');setLimit(12);};
  const support=resolveSupportWhatsAppConfig();
  const supportUrl=buildWhatsAppUrl(support.phone,'Olá! Sou '+(member?.name||'membro da Harmonics')+'. Preciso de ajuda com o painel do membro.');
  // The existing support destination belongs to Harmonics, not other SaaS workspaces.
  const showSupport=workspaceId==='f36dcd9b-22a9-487a-bf2e-691d17bd6294';
  const eventProps={member,scaleRows,onOpenScale,onGoRepertoire,onOpenMaps};
  return <section className="space-y-5">
    <header className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-2xl border border-violet-200/15 bg-violet-600/15 font-serif text-xl italic text-white">H</div><div><div className="text-lg font-black tracking-tight text-white">Harmonics</div><div className="flex items-center gap-1.5 text-xs text-violet-200/65">Central do membro {syncStatus==='live'&&<span title="Conectado em tempo real" aria-label="Conectado em tempo real" className="h-1.5 w-1.5 rounded-full bg-emerald-400"/>}{syncStatus==='offline'&&<span className="text-amber-200">· Offline</span>}</div></div></div>
      {showSupport&&<a href={supportUrl} target="_blank" rel="noopener noreferrer" aria-label="Suporte pelo WhatsApp" className="grid h-11 w-11 place-items-center rounded-2xl border border-emerald-300/20 bg-emerald-500/10 text-emerald-300"><MessageCircle size={21}/></a>}
    </header>
    <div><p className="text-[11px] font-bold uppercase tracking-[.12em] text-violet-200/65">{dateLabel(today)}</p><h1 className="mt-1 break-words text-[30px] font-black tracking-[-.045em] text-white sm:text-4xl">{greeting(member?.name,now)}</h1><p className="mt-1 text-sm text-white/60">Sua agenda e preparação musical em um só lugar.</p></div>
    <div className="space-y-2">
      <div className="flex min-h-12 items-center gap-3 rounded-2xl border border-violet-200/15 bg-[#1b142c] px-4 focus-within:border-violet-400"><Search size={20} className="shrink-0 text-violet-300"/><input aria-label="Buscar evento por data, nome ou local" value={query} onChange={e=>changeQuery(e.target.value)} placeholder="Buscar por data, nome ou local..." className="min-w-0 flex-1 bg-transparent py-3 text-base text-white outline-none placeholder:text-white/40"/>{showResults&&<button type="button" aria-label="Limpar busca" onClick={()=>selectFilter('')} className="grid h-9 w-9 shrink-0 place-items-center text-white/60"><X size={18}/></button>}</div>
      <div className="flex items-center gap-2"><label className="flex min-h-10 items-center gap-2 text-xs font-medium text-violet-200"><CalendarDays size={16}/> Escolher data <input type="date" aria-label="Escolher data do evento" value={/^\d{4}-\d{2}-\d{2}$/.test(query)?query:''} onChange={e=>changeQuery(e.target.value)} className="min-w-0 rounded-lg border border-white/10 bg-[#1b142c] p-2 text-xs text-white [color-scheme:dark]"/></label></div>
    </div>
    {showResults?<section className="space-y-3" aria-label="Resultados da busca"><div className="flex items-center justify-between"><h2 className="text-base font-black text-white">{query.trim()?'Resultados':labels[filter]||(filter==='study'?'Para estudar':'Eventos do mês')}</h2><span className="text-xs text-white/55">{results.length} evento(s)</span></div><ResultList key={query+'|'+filter} items={results.slice(0,limit)} restored={restored} {...eventProps}/>{results.length>limit&&<button type="button" className={action+' w-full'} onClick={()=>setLimit(v=>v+12)}>Mostrar mais</button>}<button type="button" className={action+' w-full'} onClick={()=>selectFilter('')}>Voltar ao início</button></section>:<>
      <div className="grid grid-cols-3 gap-2 sm:gap-3"><Metric Icon={Bell} label="Convites" value={resumo?.pendentes||0} style="bg-amber-500/10 text-amber-200" onClick={onGoPendentes}/><Metric Icon={CalendarCheck} label="Este mês" value={model.monthCount} style="bg-emerald-500/10 text-emerald-200" onClick={()=>selectFilter('month')}/><Metric Icon={Music2} label="Para estudar" value={study.length} style="bg-violet-500/15 text-violet-200" onClick={()=>selectFilter('study')}/></div>
      <div className="grid items-start gap-5 lg:grid-cols-[1.25fr_1fr]">
        <div className="min-w-0 space-y-3"><div className="flex items-center justify-between"><h2 className="text-base font-black text-white">{todayEvents.length ? 'Agenda de hoje' : 'Próximo evento'}</h2><button type="button" onClick={onGoAgenda} className="text-xs font-bold text-violet-300">Ver agenda</button></div>
          {todayEvents.length > 1 ? <TodayCarousel key={today} items={todayEvents} readyIds={readyIds} today={today} {...eventProps}/> : featured ? <EventHero item={featured} ready={readyIds.has(featured.eventId)} today={today} {...eventProps}/> : <div className={panel+' p-5 text-sm text-white/60'}>Nenhum evento futuro na sua agenda. <button type="button" onClick={onGoAgenda} className="mt-3 block font-bold text-violet-300">Abrir agenda</button></div>}
        </div>
        <div className="space-y-5">
          <section className="space-y-3"><h2 className="text-base font-black text-white">Sua semana</h2><div className="grid grid-cols-7 gap-1.5">{week.map((day,i)=><button type="button" key={day.date} aria-label={formatDateBR(day.date)+', '+day.events.length+' eventos'} onClick={()=>changeQuery(day.date)} className={'flex min-h-[72px] min-w-0 flex-col items-center justify-center gap-1 rounded-xl border '+(day.date===today?'border-violet-400 bg-violet-600/40':'border-white/10 bg-[#1b142c]')}><span className="text-[10px] font-bold text-white/60">{['SEG','TER','QUA','QUI','SEX','SÁB','DOM'][i]}</span><span className="text-base font-black text-white">{Number(day.date.slice(8))}</span><span className={'h-1.5 w-1.5 rounded-full '+(day.events.length?'bg-violet-300':'bg-transparent')}/></button>)}</div></section>
          <section className="space-y-3"><h2 className="text-base font-black text-white">Preparação musical</h2>{study.length?<button type="button" onClick={()=>onGoRepertoire(study[0])} className={panel+' flex w-full items-center gap-3 p-4 text-left'}><div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-violet-500/20 text-violet-300"><Music2 size={22}/></div><div className="min-w-0 flex-1"><div className="text-sm font-bold text-white">Estudar repertório</div><div className="truncate text-xs text-white/55">{study[0].clientName}</div></div><PlayCircle size={22} className="shrink-0 text-violet-300"/></button>:<p className={panel+' p-4 text-sm text-white/55'}>Ainda não há repertórios disponíveis para os próximos eventos.</p>}</section>
          {attention&&<section className="space-y-3"><div className="flex items-center gap-2"><AlertTriangle size={17} className="text-violet-300"/><h2 className="text-base font-black text-white">Atenção operacional</h2></div><div className="space-y-2">{Object.keys(labels).map(key=><button type="button" key={key} onClick={()=>selectFilter(key)} className={'flex min-h-12 w-full items-center gap-3 rounded-xl border border-white/10 px-3 py-2 text-left '+tone[key]}>{key==='empty'||key==='partial'?<Users size={18}/>:<Music2 size={18}/>}<span className="flex-1 text-sm font-bold">{labels[key]}</span><span className="text-xl font-black tabular-nums">{attention[key].length}</span><ChevronRight size={16}/></button>)}</div><p className="text-xs text-white/45">Próximos eventos da agenda autorizada.</p></section>}
        </div>
      </div>
    </>}
  </section>;
}
