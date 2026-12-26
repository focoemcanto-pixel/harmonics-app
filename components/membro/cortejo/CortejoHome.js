'use client';

// Home do Portal do Membro 2.0 · Cortejo Amethyst. Mesmos props, dados e ações da MembroHomeTab:
// só a camada visual muda. "Data é movimento": trocar a data move o cortejo na sequência real de quadros.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, MapPin, Users, Radio, PlayCircle, MessageCircle, Search, X, CalendarDays, AlertTriangle, Music2 } from 'lucide-react';
import MemberLink from '../MemberLink';
import { ResultList } from '../MembroHomeTab';
import { getCountdown, isEventDone } from '../MembroEscalasTab';
import { addHoursToTime, formatTimeShort } from '../../../lib/membro/membro-invites';
import { buildHome, greeting, homeScaleCoverage, searchEvents } from '@/lib/membro/home-model.mjs';
import { weekOf, weekIndex, addDays, dateOf, sceneForDay, FRAME_BASE } from '@/lib/membro/cortejo-scene.mjs';
import { buildWhatsAppUrl, resolveSupportWhatsAppConfig } from '@/lib/whatsapp/support-config';
import { CortejoEngine, prefersLight } from './cortejo-engine';

const HX_WORKSPACE = 'f36dcd9b-22a9-487a-bf2e-691d17bd6294';
const DIAS = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];
const SIGLAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const LABELS = { empty: 'Escalas não montadas', partial: 'Escalas incompletas', pending: 'Repertórios pendentes', review: 'Revisões solicitadas' };
const DAY_KEY = 'hx:membro:cortejo:dia';

const longDate = iso => { const d = dateOf(iso); return `${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`; };
// Participação pessoal × agenda autorizada (eixos separados do tempo; regra atual de isDone preservada).
export function participation(item) {
  if (isEventDone(item)) return { c: 'passado', label: 'Concluído' };
  if (item.isGlobalAgenda && !item.isPersonalInvite) return { c: 'geral', label: 'Agenda geral' };
  if (item.inviteStatus && item.inviteStatus !== 'confirmed') return { c: 'convite', label: 'Convite' };
  return { c: 'minha', label: 'Minha escala' };
}

function DayCard({ item, big, ready, member, scaleRows, onOpenScale, onOpenMaps, onGoRepertoire }) {
  const p = participation(item);
  const countdown = getCountdown(item);
  const tempo = String(countdown?.label || '').replace(/[^\p{L}\p{N} ]/gu, '').trim();
  const coverage = homeScaleCoverage(item, scaleRows, member);
  const role = (!item.isGlobalAgenda || item.isPersonalInvite) && item.inviteStatus === 'confirmed' ? item.suggestedRoleName : '';
  const arrival = item.eventTime ? addHoursToTime(item.eventTime, -2) : '';
  const extras = [item.hasAntesala && 'Antessala', item.hasReception && (item.receptionHours ? `Receptivo ${item.receptionHours}` : 'Receptivo'), item.hasSound && 'Som'].filter(Boolean);
  return <article className={'am-ev' + (big ? '' : ' am-ev-s')} data-c={p.c} data-event-id={item.eventId}>
    <p className="am-sit">{tempo && p.c !== 'passado' ? <span className="sit am-tempo">{tempo}</span> : null}<span className="sit" data-c={p.c}>{p.label}</span></p>
    <h3><button type="button" onClick={() => onOpenScale(item)}>{item.clientName || 'Evento'}</button></h3>
    {item.locationName ? <p className="am-lug"><MapPin className="ic" aria-hidden="true" /><span>{item.locationName}</span></p> : null}
    <dl className="am-fatos">
      <div><dt>Horário</dt><dd>{formatTimeShort(item.eventTime) || '—'}</dd></div>
      <div><dt>Chegada</dt><dd>{arrival || '—'}</dd></div>
      <div><dt>Formação</dt><dd>{item.formation || '—'}</dd></div>
      {role ? <div><dt>Minha função</dt><dd>{role}</dd></div> : null}
    </dl>
    {extras.length ? <p className="am-ex">{extras.map(x => <span key={x}>{x}</span>)}</p> : null}
    <div className="am-ac">
      <button type="button" className="am-b1" onClick={() => onGoRepertoire(item)}><PlayCircle className="ic" aria-hidden="true" /><span>{ready ? 'Estudar repertório' : 'Ver repertório'}</span></button>
      <button type="button" className="am-b2" data-cobertura={coverage?.state || undefined} title={coverage?.label} onClick={() => onOpenScale(item)}><Users className="ic" aria-hidden="true" /><span>Escala</span></button>
      <button type="button" className="am-b2" disabled={!item.locationName} onClick={() => onOpenMaps(item)}><MapPin className="ic" aria-hidden="true" /><span>Rota</span></button>
      <MemberLink href={'/membro/live/' + encodeURIComponent(item.eventId)} className="am-b2"><Radio className="ic" aria-hidden="true" /><span>Live</span></MemberLink>
    </div>
  </article>;
}

export default function CortejoHome({ member, workspaceId, syncStatus, agendaItems = [], repertorios = [], scaleRows = [], resumo, onGoAgenda, onGoRepertoire, onGoPendentes, onOpenScale, onOpenMaps, restored }) {
  const [now, setNow] = useState(() => new Date());
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [limit, setLimit] = useState(12);
  // Relógio de 60 s só com o app visível; ao voltar, atualiza na hora (HM-27).
  useEffect(() => {
    const tick = () => { if (!document.hidden) setNow(new Date()); };
    const id = setInterval(tick, 60000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, []);
  const model = useMemo(() => buildHome({ agendaItems, repertorios, scaleRows, member, now }), [agendaItems, repertorios, scaleRows, member, now]);
  const { today, study, attention } = model;
  // dia escolhido persiste na sessão só enquanto "hoje" não muda (retomada sem voltar a uma data velha)
  const [picked, setPicked] = useState(() => { try { return JSON.parse(sessionStorage.getItem(DAY_KEY) || 'null'); } catch { return null; } });
  const day = picked?.ref === today && picked.day ? picked.day : today;
  const setDay = d => setPicked({ ref: today, day: d });
  useEffect(() => { try { sessionStorage.setItem(DAY_KEY, JSON.stringify({ ref: today, day })); } catch {} }, [day, today]);

  const readyIds = useMemo(() => new Set(repertorios.map(i => i.eventId)), [repertorios]);
  const week = useMemo(() => weekOf(day).map(iso => ({ iso, events: model.events.filter(e => e.eventDate === iso) })), [day, model.events]);
  const k = weekIndex(day);
  const dayEvents = week[k].events;
  const scene = sceneForDay(dayEvents);
  const next = model.next;
  const results = useMemo(() => query.trim() ? searchEvents(model.events, query) : filter === 'study' ? study : filter === 'month' ? model.events.filter(i => i.eventDate.slice(0, 7) === today.slice(0, 7)) : attention?.[filter] || [], [query, filter, model, study, today, attention]);
  const showResults = !!query.trim() || !!filter;
  const selectFilter = v => { setQuery(''); setFilter(v); setLimit(12); };
  const changeQuery = v => { setQuery(v); setFilter(''); setLimit(12); };
  const support = resolveSupportWhatsAppConfig();
  const supportUrl = buildWhatsAppUrl(support.phone, 'Olá! Sou ' + (member?.name || 'membro da Harmonics') + '. Preciso de ajuda com o painel do membro.');
  const showSupport = workspaceId === HX_WORKSPACE;
  const eventProps = { member, scaleRows, onOpenScale, onGoRepertoire, onOpenMaps };

  // motor da cena: monta uma vez; cada troca de dia move o alvo (mesma semana anima, outra semana corta)
  const secRef = useRef(null), cvRef = useRef(null), engRef = useRef(null), weekRef = useRef(week[0].iso), pillRef = useRef(null);
  const dayRef = useRef(day);
  useLayoutEffect(() => { dayRef.current = day; }, [day]);
  useEffect(() => {
    if (showResults || !secRef.current || !cvRef.current) return;
    const eng = new CortejoEngine({
      onDragStep: kk => pillRef.current?.style.setProperty('--k', Math.max(0, Math.min(6, kk))),
      onDragEnd: kk => setDay(addDays(weekOf(dayRef.current)[0], kk)),
    });
    engRef.current = eng; eng.mount(secRef.current, cvRef.current); eng.go(weekIndex(dayRef.current), { instant: true });
    weekRef.current = weekOf(dayRef.current)[0];
    return () => { eng.destroy(); engRef.current = null; };
  }, [showResults]);
  useEffect(() => {
    const eng = engRef.current; if (!eng) return;
    const monday = week[0].iso; const sameWeek = monday === weekRef.current; weekRef.current = monday;
    eng.go(k, { instant: !sameWeek });
    pillRef.current?.style.setProperty('--k', k);
  }, [day, k, week]);
  const [swap, setSwap] = useState(0);
  const choose = iso => { if (iso !== day) { setDay(iso); setSwap(v => v + 1); } };
  const onDaysKey = e => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); choose(addDays(day, e.key === 'ArrowRight' ? 1 : -1)); } };
  const d = dateOf(day);

  return <section className="am-home" aria-label="Início">
    <div className="am-pad">
      <header className="am-top">
        <span className="am-mono" aria-hidden="true">H</span>
        <span className="am-marca"><b>Harmonics</b><small>Central do membro{syncStatus === 'live' ? <span className="am-sync" role="img" aria-label="Conectado em tempo real" /> : null}{syncStatus === 'offline' ? ' · Offline' : ''}</small></span>
        {showSupport ? <a href={supportUrl} target="_blank" rel="noopener noreferrer" aria-label="Suporte pelo WhatsApp" className="am-r"><MessageCircle className="ic" aria-hidden="true" /></a> : null}
      </header>
      <div className="am-ola"><p className="am-hoje">{new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(today + 'T12:00:00Z'))}</p><h1>{greeting(member?.name, now).replace(/!$/, '')}</h1><p>Cada data, um novo encontro.</p></div>
      <div className="am-bq"><Search className="ic" aria-hidden="true" /><input aria-label="Buscar evento por data, nome ou local" value={query} onChange={e => changeQuery(e.target.value)} placeholder="Buscar por data, nome ou local" />{showResults ? <button type="button" aria-label="Limpar busca" className="am-r" onClick={() => selectFilter('')}><X className="ic" aria-hidden="true" /></button> : null}</div>
      <label className="am-bq-data"><CalendarDays className="ic" aria-hidden="true" />Escolher data<input type="date" aria-label="Escolher data no cortejo" value={day} onChange={e => { if (e.target.value) { changeQuery(''); choose(e.target.value); } }} /></label>
    </div>

    {showResults ? <div className="am-pad hl-lista" aria-label="Resultados da busca">
      <h2 className="am-h2">{query.trim() ? 'Resultados' : LABELS[filter] || (filter === 'study' ? 'Para estudar' : 'Eventos do mês')} <small className="am-nota">· {results.length} evento(s)</small></h2>
      <ResultList key={query + '|' + filter} items={results.slice(0, limit)} restored={restored} {...eventProps} />
      {results.length > limit ? <button type="button" className="am-b3 am-w" onClick={() => setLimit(v => v + 12)}>Mostrar mais</button> : null}
      <button type="button" className="am-b3 am-w" onClick={() => selectFilter('')}>Voltar ao início</button>
    </div> : <>
      <section ref={secRef} className="am-cortejo" role="group" aria-label="Cortejo da semana: arraste para mudar a data" data-k={k} data-cena={scene} style={{ '--k': k }}>
        <img className="am-poster" src={FRAME_BASE + 'poster-mini.jpg'} alt="" aria-hidden="true" fetchPriority="high" />
        <canvas ref={cvRef} className="am-cv" aria-hidden="true" />
        <img className="am-neutro" src={FRAME_BASE + 'neutro.webp'} alt="" aria-hidden="true" loading="lazy" decoding="async" />
        <span className="am-bok" aria-hidden="true" /><span className="am-grao" aria-hidden="true" /><span className="am-scrim" aria-hidden="true" />
        <p className="am-quando" aria-live="polite"><small>{DIAS[d.getUTCDay()]}</small><b>{longDate(day)}</b></p>
        <div className="am-setas">
          <button type="button" className="am-seta" aria-label="Semana anterior" onClick={() => choose(addDays(day, -7))}><ChevronLeft className="ic" aria-hidden="true" /></button>
          <button type="button" className="am-seta" aria-label="Próxima semana" onClick={() => choose(addDays(day, 7))}><ChevronRight className="ic" aria-hidden="true" /></button>
        </div>
        <div className="am-sem" role="group" aria-label={`Semana de ${longDate(week[0].iso)} a ${longDate(week[6].iso)}`}>
          <div className="am-dias" onKeyDown={onDaysKey}>
            <span ref={pillRef} className="am-pil" style={{ '--k': k }} aria-hidden="true" />
            {week.map(w => { const wd = dateOf(w.iso); const q = Math.min(3, w.events.length); const isToday = w.iso === today;
              return <button key={w.iso} type="button" aria-pressed={w.iso === day} data-hoje={isToday ? 1 : undefined} onClick={() => choose(w.iso)}
                aria-label={`${DIAS[wd.getUTCDay()]}, ${longDate(w.iso)}${isToday ? ', hoje' : ''}: ${w.events.length ? w.events.length + ' compromisso' + (w.events.length > 1 ? 's' : '') : 'sem compromissos'}`}>
                <small>{SIGLAS[wd.getUTCDay()]}</small><b>{wd.getUTCDate()}</b><i data-q={q || undefined} aria-hidden="true" />
              </button>; })}
          </div>
        </div>
      </section>
      <div className="am-pad">
        <section key={swap} className={'am-dia' + (swap && !prefersLight() ? ' troca' : '')} aria-live="polite">
          <div className="am-h2l"><h2 className="am-h2">{day === today ? 'Hoje' : `${DIAS[d.getUTCDay()]}, ${longDate(day)}`}</h2><button type="button" className="am-lk" onClick={onGoAgenda}>Ver agenda</button></div>
          {dayEvents.length ? dayEvents.map((item, i) => <DayCard key={item.eventId} item={item} big={i === 0} ready={readyIds.has(item.eventId)} {...eventProps} />) : <p className="am-vazio">Nenhum compromisso neste dia.</p>}
          {next && !dayEvents.some(e => e.eventId === next.eventId) ? <section className="am-prox"><h2 className="am-h2">Próximo evento</h2><DayCard item={next} big ready={readyIds.has(next.eventId)} {...eventProps} /></section> : null}
          {!next && !dayEvents.length ? <><p className="am-vazio">Nenhum evento futuro na sua agenda.</p><button type="button" className="am-b3 am-w" onClick={onGoAgenda}>Abrir agenda</button></> : null}
        </section>
        <div className="am-ind">
          <button type="button" onClick={onGoPendentes}><b>{resumo?.pendentes || 0}</b><span>Convites</span></button>
          <button type="button" onClick={() => selectFilter('month')}><b>{model.monthCount}</b><span>Este mês</span></button>
          <button type="button" onClick={() => selectFilter('study')}><b>{study.length}</b><span>Para estudar</span></button>
        </div>
        <section className="am-sec">
          <h2 className="am-h2">Preparação musical</h2>
          {study.length ? <button type="button" className="am-prep" onClick={() => onGoRepertoire(study[0])}>
            <span className="am-anel am-anel-ic" aria-hidden="true"><Music2 className="ic" /></span>
            <span><small>Estudar repertório</small><b>{study[0].clientName}</b><em>{study[0].eventDate.split('-').reverse().slice(0, 2).join('/')}{Array.isArray(study[0].repertorioItems) && study[0].repertorioItems.length ? ` · ${study[0].repertorioItems.length} músicas` : ''}</em></span>
            <ChevronRight className="ic" aria-hidden="true" />
          </button> : <p className="am-vazio">Ainda não há repertórios disponíveis para os próximos eventos.</p>}
        </section>
        {attention ? <section className="am-sec am-al" aria-labelledby="am-atencao">
          <h2 className="am-h2" id="am-atencao">Atenção operacional</h2>
          {Object.keys(LABELS).map(key => <button type="button" key={key} data-tom={key === 'empty' ? 'critico' : undefined} onClick={() => selectFilter(key)}>
            <i aria-hidden="true">{key === 'empty' || key === 'partial' ? <Users className="ic" /> : <AlertTriangle className="ic" />}</i><span>{LABELS[key]}</span><b>{attention[key].length}</b>
          </button>)}
          <p className="am-nota">Próximos eventos da agenda autorizada.</p>
        </section> : null}
      </div>
    </>}
  </section>;
}
