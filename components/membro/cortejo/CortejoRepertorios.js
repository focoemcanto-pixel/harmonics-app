'use client';

// Repertórios · vinil. Mesmos props, mês, contadores e critério "disponível" da MembroRepertoriosTab.
// O disco escolhido mostra a ordem real das músicas; "Abrir repertório" abre o resumo real
// (player, letras, tom, PDF, importação, curadoria e Live), sem duplicar nenhuma dessas funções.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, PlayCircle } from 'lucide-react';
import { formatTimeShort } from '../../../lib/membro/membro-invites';
import { getMonthLabel, isSameMonth, sortByEventDateAsc, isEventDone } from '../MembroEscalasTab';
import { prefersLight } from './cortejo-engine';

const SIG = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const SECTIONS = { antessala: 'Antessala', cortejo: 'Cortejo', cerimonia: 'Cerimônia', saida: 'Saída', receptivo: 'Receptivo' };
const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const available = i => (Array.isArray(i?.repertorioItems) && i.repertorioItems.length > 0) || (Array.isArray(i?.youtubeUrls) && i.youtubeUrls.length > 0) || !!i?.repertorioPdfUrl;
const songs = i => Array.isArray(i?.repertorioItems) && i.repertorioItems.length ? [...i.repertorioItems].sort((a, b) => Number(a?.ordem ?? a?.item_order ?? 0) - Number(b?.ordem ?? b?.item_order ?? 0)) : (Array.isArray(i?.youtubeUrls) ? i.youtubeUrls.map((u, n) => ({ ordem: n + 1, musica: `Faixa ${n + 1}` })) : []);
const shortDate = iso => { const d = new Date(iso + 'T12:00:00'); return Number.isNaN(d.getTime()) ? '' : `${SIG[d.getDay()]} · ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };

export default function CortejoRepertorios({ repertorios = [], onOpenRepertoire, active }) {
  const [month, setMonth] = useState(() => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), 1); });
  const items = useMemo(() => sortByEventDateAsc(repertorios).filter(i => isSameMonth(i?.eventDate, month)), [repertorios, month]);
  const disp = items.filter(available);
  const label = (l => l.charAt(0).toUpperCase() + l.slice(1))(getMonthLabel(month));
  const first = Math.max(0, items.findIndex(i => !isEventDone(i)));
  const [sel, setSel] = useState(first);
  useEffect(() => { setSel(first); }, [month]); // eslint-disable-line react-hooks/exhaustive-deps
  const k = Math.min(sel, Math.max(0, items.length - 1)); const cur = items[k];
  const rowRef = useRef(null);
  // carrossel ligado à rolagem: --t (posição relativa ao centro) e --g (giro) por disco
  useEffect(() => {
    const row = rowRef.current; if (!row || !active) return; let raf = 0;
    const paint = () => { raf = 0; const mid = row.scrollLeft + row.clientWidth / 2; row.querySelectorAll('.am-lp').forEach(b => { const c = b.offsetLeft + b.offsetWidth / 2; const t = Math.max(-1.5, Math.min(1.5, (c - mid) / (b.offsetWidth || 1))); b.style.setProperty('--t', t.toFixed(3)); b.style.setProperty('--g', (row.scrollLeft / 3).toFixed(1) + 'deg'); }); };
    const center = smooth => { const b = row.querySelector(`.am-lp[data-i="${k}"]`); if (b) row.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - row.clientWidth / 2, behavior: smooth && !prefersLight() ? 'smooth' : 'auto' }); paint(); };
    center(false);
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(paint); };
    const ro = new ResizeObserver(() => center(false)); ro.observe(row);
    row.addEventListener('scroll', onScroll, { passive: true });
    return () => { row.removeEventListener('scroll', onScroll); ro.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, [active, items.length, month]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = i => { setSel(i); const row = rowRef.current; const b = row?.querySelector(`.am-lp[data-i="${i}"]`); if (b) row.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - row.clientWidth / 2, behavior: prefersLight() ? 'auto' : 'smooth' }); };

  const list = cur ? songs(cur) : [];
  const grouped = list.reduce((acc, s) => { const sec = SECTIONS[norm(s.section)] || ''; const last = acc[acc.length - 1]; if (!last || last.sec !== sec) acc.push({ sec, rows: [s] }); else last.rows.push(s); return acc; }, []);
  let n = 0;
  return <section className="am-aba am-reps" aria-labelledby="am-rp-h">
    <div className="am-pad">
      <header className="am-cab"><p className="am-sob">Repertórios</p><h1 id="am-rp-h">Repertórios</h1><p>Estudo e referências de cada evento</p></header>
      <div className="am-mes">
        <button type="button" aria-label="Mês anterior" onClick={() => setMonth(p => new Date(p.getFullYear(), p.getMonth() - 1, 1))}><ChevronLeft className="ic" aria-hidden="true" /></button>
        <b>{label}</b>
        <button type="button" aria-label="Próximo mês" onClick={() => setMonth(p => new Date(p.getFullYear(), p.getMonth() + 1, 1))}><ChevronRight className="ic" aria-hidden="true" /></button>
      </div>
      <dl className="am-cont"><div><dt>Eventos</dt><dd>{items.length}</dd></div><div><dt>Disponíveis</dt><dd>{disp.length}</dd></div><div><dt>Pendentes</dt><dd>{items.length - disp.length}</dd></div></dl>
    </div>
    {items.length ? <>
      <section ref={rowRef} className="am-discos" aria-label={`Repertórios de ${label}`} tabIndex={0}>
        {items.map((i, idx) => { const ok = available(i); const qt = songs(i).length;
          return <button key={i.id || i.eventId} type="button" className="am-lp" data-i={idx} aria-pressed={idx === k} onClick={() => pick(idx)}
            aria-label={`${i.clientName || 'Evento'}, ${shortDate(i.eventDate)}: ${ok ? (qt ? qt + ' músicas' : 'disponível') : 'repertório não enviado'}`}>
            <span className="am-vin" aria-hidden="true"><i className="am-sulco" /><i className="am-rot"><b>{ok ? (qt || '✓') : '—'}</b><small>{ok ? (qt ? 'músicas' : 'disponível') : 'sem repertório'}</small></i></span><span className="am-agulha" aria-hidden="true" />
            <span className="am-capa" aria-hidden="true" style={{ '--h': `${(idx * 23) % 70 - 30}deg` }}><i className="am-arte" /><small>{shortDate(i.eventDate)}</small><b>{i.clientName || 'Evento'}</b><em>{ok ? 'Disponível' : 'Não enviado'}</em></span>
          </button>; })}
      </section>
      <div className="am-pad" aria-live="polite">{cur ? <section className="am-fx">
        <div className="am-fxh"><h2 className="am-h2">{cur.clientName || 'Evento'}</h2><p><b>{available(cur) ? (list.length ? `${list.length} músicas` : 'Disponível') : 'Não enviado'}</b> · {shortDate(cur.eventDate)}{cur.eventTime ? ' · ' + formatTimeShort(cur.eventTime) : ''}</p></div>
        <button type="button" className="am-b1 am-w" onClick={() => onOpenRepertoire(cur)}><PlayCircle className="ic" aria-hidden="true" /><span>{available(cur) ? 'Abrir repertório' : 'Ver detalhes do repertório'}</span></button>
        {!available(cur) ? <p className="am-vazio">O cliente ainda não enviou o repertório deste evento.</p> : grouped.map((g, gi) => <div key={gi}>
          {g.sec ? <h3 className="am-sx">{g.sec}</h3> : null}
          <ol className="am-mus">{g.rows.map(s => { n++; return <li key={n}><button type="button" className="am-mus-b" onClick={() => onOpenRepertoire(cur)}><span className="am-n">{String(n).padStart(2, '0')}</span><span className="am-mus-t">{s.musica || s.title || `Faixa ${n}`}</span></button></li>; })}</ol>
        </div>)}
      </section> : null}</div>
    </> : <div className="am-pad"><div className="am-vz"><p><b>Nenhum repertório neste mês</b></p><p>Use as setas para navegar entre os meses e encontrar outros eventos.</p></div></div>}
  </section>;
}
