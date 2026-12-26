'use client';

// Agenda · espelho de violino com arco. Mesmos props, mês, grupos e ações da MembroEscalasTab; o cartão
// mantém cada função do cartão real (observações da banda, serviços, receptivo, antessala, som, preparar).
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Clock, MapPin, Users, Music2, Map as MapIcon, Radio, BookOpen } from 'lucide-react';
import MemberLink from '../MemberLink';
import ServiceSpecsSummary from '@/components/contracts/ServiceSpecsSummary';
import BandNotesButton from '@/components/events/BandNotesButton';
import { scaleCoverage } from '@/lib/escalas/coverage-policy.mjs';
import { addHoursToTime, formatTimeShort } from '../../../lib/membro/membro-invites';
import { MonthPicker, getAgendaVisualMeta, getCountdown, getDaysDiff, getMonthLabel, isEventDone, isSameMonth, sortByEventDateAsc } from '../MembroEscalasTab';
import { prefersLight } from './cortejo-engine';

const SIG = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const STRING = { minha: 0, convite: 1, geral: 2, passado: 3 };
const LEGEND = { minha: 'Minha escala', convite: 'Convite pendente', geral: 'Agenda global', passado: 'Passado, cancelado ou recusado' };

// mesmo critério do cartão atual (getAgendaVisualMeta), só traduzido para as quatro cordas
export function agendaString(item) {
  const label = getAgendaVisualMeta(item).label;
  if (/CONCLU/.test(label) || /RECUSADO/.test(label)) return 'passado';
  if (/RESPONDER/.test(label)) return 'convite';
  if (/GLOBAL/.test(label)) return 'geral';
  return 'minha';
}
const dayOf = item => Number(String(item?.eventDate || '').slice(8, 10)) || 0;

function AgendaCard({ item, member, scaleRows, onOpenScale, onOpenRepertoire, onOpenMaps }) {
  const done = isEventDone(item);
  const meta = getAgendaVisualMeta(item);
  const c = agendaString(item);
  const countdown = String(getCountdown(item)?.label || '').replace(/[^\p{L}\p{N} ]/gu, '').trim();
  const scale = !done ? scaleCoverage(item, scaleRows, member) : null;
  const canEditNotes = member?.isAdmin === true || member?.canManageSchedules === true;
  const workspaceId = member?.workspaceId || member?.workspace_id || '';
  const d = new Date(item.eventDate + 'T12:00:00');
  const arrival = addHoursToTime(item?.eventTime, -2);
  const label = meta.label.charAt(0) + meta.label.slice(1).toLowerCase();
  return <article className="am-ag" data-c={c} data-dia={dayOf(item)} data-event-id={item.eventId}>
    <button type="button" className="am-ld" onClick={() => onOpenScale(item)} aria-label={`Abrir escala de ${item.clientName || 'evento'}, ${SIG[d.getDay()]} ${d.getDate()} de ${MES[d.getMonth()]}`}><small>{SIG[d.getDay()]}</small><b>{d.getDate()}</b><small>{MES[d.getMonth()]}</small><i aria-hidden="true" /></button>
    <div className="am-agc">
      <p className="am-sit"><span className="sit" data-c={c}>{label}</span>{countdown && !/Conclu/i.test(countdown) ? <span className="sit am-tempo">{countdown}</span> : null}</p>
      <h3><button type="button" onClick={() => onOpenScale(item)}>{item.clientName || 'Evento'}</button></h3>
      <p className="am-lin"><Clock className="ic" aria-hidden="true" /><b>{formatTimeShort(item.eventTime) || '—'}</b><span>chegada {arrival || '—'}</span></p>
      <p className="am-lin"><MapPin className="ic" aria-hidden="true" /><span>{item.locationName || '—'}</span></p>
      <p className="am-lin"><Users className="ic" aria-hidden="true" /><span>{item.formation || '—'}{item.instruments ? ' · ' + item.instruments : ''}</span></p>
      {item?.serviceSpecs?.length ? <div className="am-specs"><ServiceSpecsSummary row={{ service_specs: item.serviceSpecs }} /></div> : null}
      {(item.hasReception && (item.receptionDurationLabel || Number(item.receptionHours) > 0)) || item.hasAntesala || item.hasSound ? <p className="am-ex">
        {item.hasReception && (item.receptionDurationLabel || Number(item.receptionHours) > 0) ? <span>Receptivo {item.receptionDurationLabel || `${item.receptionHours}h`}</span> : null}
        {item.hasAntesala ? <span>Antessala {item.antesalaDurationMinutes ? `${item.antesalaDurationMinutes} min` : 'incluída'}</span> : null}
        {item.hasSound ? <span>Com sonorização</span> : null}
      </p> : null}
      <div className="am-notas"><BandNotesButton eventId={item.eventId} eventName={item.clientName} eventDate={item.eventDate} eventTime={item.eventTime} initialNotes={item.bandNotes} initialUpdatedAt={item.bandNotesUpdatedAt} initialUpdatedBy={item.bandNotesUpdatedBy} canEdit={canEditNotes} workspaceId={workspaceId} dark /></div>
      <div className="am-ic">
        <button type="button" data-cobertura={scale?.state || undefined} title={scale?.label} aria-label={scale?.label ? 'Escala: ' + scale.label : 'Escala'} onClick={() => onOpenScale(item)}><Users className="ic" aria-hidden="true" /><span>Escala</span></button>
        <button type="button" onClick={() => onOpenRepertoire(item)}><Music2 className="ic" aria-hidden="true" /><span>Repertório</span></button>
        <button type="button" onClick={() => onOpenMaps(item)}><MapIcon className="ic" aria-hidden="true" /><span>Maps</span></button>
        {item.eventId ? <MemberLink href={'/membro/live/' + encodeURIComponent(item.eventId)}><Radio className="ic" aria-hidden="true" /><span>Live</span></MemberLink> : null}
      </div>
      {item.eventId && !done && canEditNotes ? <MemberLink className="am-b3 am-w" href={'/membro/live/' + encodeURIComponent(item.eventId) + '?prepare=1'}><BookOpen className="ic" aria-hidden="true" /><span>Preparar repertório</span></MemberLink> : null}
    </div>
  </article>;
}

export default function CortejoAgenda({ member, confirmados = [], scaleRows, onOpenRepertoire, onOpenMaps, onOpenScale, focusEventId, active }) {
  const [month, setMonth] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const [pickerOpen, setPickerOpen] = useState(false);
  const items = useMemo(() => sortByEventDateAsc(confirmados).filter(i => isSameMonth(i?.eventDate, month)), [confirmados, month]);
  const hoje = items.filter(i => getDaysDiff(i?.eventDate) === 0 && !isEventDone(i));
  const prox = items.filter(i => { const d = getDaysDiff(i?.eventDate); return typeof d === 'number' && d > 0 && !isEventDone(i); });
  const fim = items.filter(i => isEventDone(i));
  const label = (l => l.charAt(0).toUpperCase() + l.slice(1))(getMonthLabel(month));
  const nd = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const now = new Date(); const isThisMonth = now.getFullYear() === month.getFullYear() && now.getMonth() === month.getMonth();
  const byDay = useMemo(() => { const m = {}; items.forEach(i => { (m[dayOf(i)] = m[dayOf(i)] || []).push(i); }); return m; }, [items]);
  const strings = [0, 1, 2, 3].filter(k => k !== 2 || items.some(i => agendaString(i) === 'geral') || member?.canViewAllEvents || member?.canManageSchedules);
  // dia escolhido pertence ao mês: ao trocar de mês volta ao padrão (hoje, ou o 1º evento) sem efeito extra
  const monthKey = month.getFullYear() * 12 + month.getMonth();
  const [picked, setPicked] = useState(null);
  const sel = picked && picked.mk === monthKey ? picked.d : (isThisMonth ? now.getDate() : (items[0] ? dayOf(items[0]) : 1));
  const setSel = d => setPicked({ mk: monthKey, d });

  const rootRef = useRef(null), neckRef = useRef(null), bowRef = useRef(null), lock = useRef(0);
  // posiciona o arco e o violino no dia, e centraliza o traste na faixa
  const placeBow = (d, smooth) => {
    const neck = neckRef.current; if (!neck) return; const fret = neck.querySelector(`.am-tr[data-d="${d}"]`); if (!fret) return;
    const x = fret.offsetLeft + fret.offsetWidth / 2; if (bowRef.current) bowRef.current.style.transform = `translateX(${x}px)`;
    neck.scrollTo({ left: Math.max(0, x - neck.clientWidth / 2), behavior: smooth && !prefersLight() ? 'smooth' : 'auto' });
    const vi = rootRef.current?.querySelector('.am-violino');
    if (vi && smooth && !prefersLight()) { const b = vi.querySelector('.am-brilho'); b?.classList.remove('on'); void b?.offsetWidth; b?.classList.add('on'); }
    if (fret.dataset.tem && smooth && !prefersLight()) neck.querySelectorAll('.am-cordas i').forEach((s, k) => { if (fret.querySelector(`em[data-k="${k}"]`)) { s.classList.remove('vib'); void s.offsetWidth; s.classList.add('vib'); } });
  };
  useEffect(() => { if (active) placeBow(sel, false); }); // remede depois de mostrar a aba (largura real)
  // tocar no dia: o arco desliza primeiro; depois a lista vai ao cartão daquele dia (ou ao próximo, por data)
  const goDay = (d, { highlightId } = {}) => {
    setSel(d); placeBow(d, true);
    const run = () => {
      const cards = [...(rootRef.current?.querySelectorAll('.am-ag') || [])];
      const card = (highlightId && cards.find(c => c.dataset.eventId === String(highlightId))) || cards.find(c => +c.dataset.dia === d) || cards.filter(c => +c.dataset.dia > d).sort((a, b) => a.dataset.dia - b.dataset.dia)[0];
      if (!card) return;
      lock.current = Date.now() + 1200;
      card.scrollIntoView({ behavior: prefersLight() ? 'auto' : 'smooth', block: 'start' });
      card.classList.remove('am-real'); void card.offsetWidth; card.classList.add('am-real');
      clearTimeout(card._t); card._t = setTimeout(() => card.classList.remove('am-real'), 2200);
    };
    const vi = rootRef.current?.querySelector('.am-violino'); const visible = vi && vi.getBoundingClientRect().bottom > 0;
    if (prefersLight() || !visible) run(); else setTimeout(run, 750);
  };
  // convite aceito: abre o mês do evento e mostra o cartão
  // (troca de mês durante a renderização, padrão do React para estado derivado de prop; o destaque roda uma vez por convite)
  const focusEv = focusEventId && active ? confirmados.find(i => String(i.eventId) === String(focusEventId)) : null;
  const [focusSeen, setFocusSeen] = useState(null);
  if (focusEv?.eventDate && focusSeen !== focusEventId) {
    setFocusSeen(focusEventId);
    const fd = new Date(focusEv.eventDate + 'T12:00:00'); const fm = new Date(fd.getFullYear(), fd.getMonth(), 1);
    if (fm.getTime() !== month.getTime()) setMonth(fm);
  }
  const focusDone = useRef(null);
  useEffect(() => {
    if (!focusEv?.eventDate || focusDone.current === focusEventId) return;
    const d = new Date(focusEv.eventDate + 'T12:00:00');
    if (d.getFullYear() !== month.getFullYear() || d.getMonth() !== month.getMonth()) return;
    focusDone.current = focusEventId;
    const t = setTimeout(() => goDay(d.getDate(), { highlightId: focusEventId }), 450); return () => clearTimeout(t);
  }, [focusEv, focusEventId, month]); // eslint-disable-line react-hooks/exhaustive-deps
  // rolar a lista acompanha o arco
  useEffect(() => {
    if (!active) return; let raf = 0;
    const onScroll = () => { if (raf || Date.now() < lock.current) return; raf = requestAnimationFrame(() => { raf = 0; const top = 190; const c = [...(rootRef.current?.querySelectorAll('.am-ag') || [])].find(x => x.getBoundingClientRect().bottom > top); const d = c ? +c.dataset.dia : null; if (d && d !== sel) { setSel(d); placeBow(d, false); } }); };
    window.addEventListener('scroll', onScroll, { passive: true }); return () => { window.removeEventListener('scroll', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, [active, sel]); // eslint-disable-line react-hooks/exhaustive-deps

  const groups = [['hoje', 'Hoje e em andamento', hoje], ['prox', 'Próximos', prox], ['fim', 'Concluídos', fim]].filter(g => g[2].length);
  const cardProps = { member, scaleRows, onOpenScale, onOpenRepertoire, onOpenMaps };
  return <section ref={rootRef} className="am-aba am-agenda" aria-labelledby="am-ag-h">
    <div className="am-pad">
      <header className="am-cab"><p className="am-sob">Agenda</p><h1 id="am-ag-h">Agenda</h1><p>{items.length} evento{items.length === 1 ? '' : 's'} em {label}</p></header>
      <div className="am-mes">
        <button type="button" aria-label="Mês anterior" onClick={() => setMonth(p => new Date(p.getFullYear(), p.getMonth() - 1, 1))}><ChevronLeft className="ic" aria-hidden="true" /></button>
        <button type="button" className="am-mes-r" aria-label={`Escolher mês: ${label}`} onClick={() => setPickerOpen(true)}><b>{label}</b></button>
        <button type="button" aria-label="Próximo mês" onClick={() => setMonth(p => new Date(p.getFullYear(), p.getMonth() + 1, 1))}><ChevronRight className="ic" aria-hidden="true" /></button>
      </div>
    </div>
    <div className="am-violino" style={{ '--dia': ((sel - 1) / Math.max(1, nd - 1)).toFixed(3) }} aria-hidden="true">
      <img src="/membro/cortejo/obj/violino.webp" alt="" decoding="async" /><span className="am-brilho" /><img className="am-arco2" src="/membro/cortejo/obj/arco.webp" alt="" decoding="async" /><b className="am-vdia">{sel}</b>
    </div>
    <section ref={neckRef} className="am-braco" aria-label={`Dias de ${label}`} tabIndex={0}>
      <div className="am-esp" style={{ '--nd': nd }}>
        <span className="am-cordas" aria-hidden="true">{strings.map(k => <i key={k} data-k={k} />)}</span>
        {Array.from({ length: nd }, (_, i) => { const d = i + 1; const l = byDay[d] || []; const w = new Date(month.getFullYear(), month.getMonth(), d).getDay(); const isToday = isThisMonth && d === now.getDate();
          return <button key={d} type="button" className="am-tr" data-d={d} data-tem={l.length ? 1 : undefined} data-hoje={isToday ? 1 : undefined} aria-pressed={d === sel} onClick={() => goDay(d)}
            aria-label={`${d} de ${label}${isToday ? ', hoje' : ''}: ${l.length ? l.map(x => LEGEND[agendaString(x)]).join(', ') : 'sem eventos'}`}>
            <small>{'DSTQQSS'[w]}</small><b>{d}</b>{l.map(x => { const k = strings.indexOf(STRING[agendaString(x)]); return <em key={x.id || x.eventId} data-c={agendaString(x)} data-k={k} style={{ '--k': k }} />; })}
          </button>; })}
        <span ref={bowRef} className="am-arco" aria-hidden="true"><i /></span>
      </div>
    </section>
    <div className="am-pad">
      <ul className="am-leg" aria-label="Legenda">{strings.map(k => { const c = Object.keys(STRING).find(x => STRING[x] === k); return <li key={c} data-c={c}><i aria-hidden="true" />{LEGEND[c]}</li>; })}</ul>
      <dl className="am-cont"><div><dt>Hoje</dt><dd>{hoje.length}</dd></div><div><dt>Próximos</dt><dd>{prox.length}</dd></div><div><dt>Concluídos</dt><dd>{fim.length}</dd></div></dl>
      {groups.length ? groups.map(([k, title, list]) => <section key={k} className="am-gr" data-g={k}><h2 className="am-h2">{title}</h2>{list.map(item => <AgendaCard key={item.id || item.eventId} item={item} {...cardProps} />)}</section>)
        : <p className="am-vazio">Nenhuma escala em {label}.</p>}
    </div>
    <MonthPicker open={pickerOpen} currentMonth={month} onClose={() => setPickerOpen(false)} onApplyMonth={(y, m) => setMonth(new Date(y, m - 1, 1))} onApplyDate={v => { const d = new Date(`${v}T12:00:00`); if (!Number.isNaN(d.getTime())) setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }} />
  </section>;
}
