'use client';

// Hoje = o artefato aprovado "Harmonics Hoje: Instrumento" (claude.ai, slug 26bbe4a0-6676-4951-931c-83af7faae6b0,
// versão 1797990258-8186), portado com a mesma marcação, CSS (hoje-instrumento.css), física do dial, luz e gestos.
// Só a origem dos dados mudou: tudo vem do Harmonics real; as ações levam às telas reais.
import { getSaoPauloTodayISO } from '@/lib/dashboard/dashboard-data.mjs';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useAdminShell } from '@/components/admin/shell/AdminShellContext';
import { alternarSom, ouvirSom, restaurarSom, toca } from '@/components/instrumento/som';
import { dia, hora, longo, mes, reais, semana } from '@/components/instrumento/datas';
import { montarPainel } from '@/lib/escalas/painel.mjs';
import { buildMonthlyFinancialSeries } from '@/lib/finance/calculateFinancialSummary';
import { buscarShows, colunasDaMesa, conflitoNaData, entregarNovoPreContrato, escalaDosMeses, FORMACOES, FORMACOES_RAPIDAS, INICIO, montarShows, PASSO } from '@/lib/hoje/instrumento.mjs';

const contar = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const quem = (nome, data) => [nome, data ? `${dia(data)} ${mes(data)}` : ''].filter(Boolean).join(', ');
const meioDiaSP = () => new Date(`${getSaoPauloTodayISO()}T12:00:00`);
const F_NOME_MES = new Intl.DateTimeFormat('pt-BR', { month: 'long' });
const nomeMes = (chave) => F_NOME_MES.format(new Date(`${chave}-15T12:00:00`));
const calmo = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const G = { sol: 'Solicitações', pen: 'Pendências', avi: 'Avisos' };
const SINAL = { resolve: 392, novo: 196, aba: 120, mes: 247, chip: 140, show: 294 };
const sinal = (t) => toca(SINAL[t] || 180, t === 'aba' || t === 'chip' ? 'square' : 'triangle', t === 'aba' || t === 'chip' ? 0.05 : 0.7, 0.09);

// Ícones do artefato (traço 1.7).
const I = {
  sino: 'M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500a2 2 0 0 0 4 0',
  som: 'M4 10v4h3l5 4V6l-5 4zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11',
  mudo: 'M4 10v4h3l5 4V6l-5 4zM16 10l5 5M21 10l-5 5',
  mais: 'M12 5v14M5 12h14',
  hoje: 'M4 12 12 5l8 7M6.500 10.500V19h11v-8.500',
  menu: 'M5 8h14M5 12h14M5 16h9',
};
function Ic({ n, t = 22 }) {
  return (
    <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {n === 'busca' ? <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.300-4.300" /></> : null}
      {n === 'escalas' ? <><circle cx="8" cy="9" r="3" /><circle cx="16.5" cy="10" r="2.5" /><path d="M2.500 19c.5-3.500 2.500-5 5.500-5s5 1.500 5.500 5M15.500 15c3 0 5 1 5.500 4" /></> : null}
      {n === 'eventos' ? <><rect x="4" y="5.5" width="16" height="14" rx="2.5" /><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4" /></> : null}
      {I[n] ? <path d={I[n]} /> : null}
    </svg>
  );
}

function useEquipes(recarga) {
  const [estado, setEstado] = useState({ fase: 'lendo', painel: [] });
  useEffect(() => {
    let vivo = true;
    fetch('/api/scales')
      .then(async (res) => {
        const json = await res.json().catch(() => null);
        if (!vivo) return;
        if (res.status === 401 || res.status === 403) { setEstado({ fase: 'oculto', painel: [] }); return; }
        if (!res.ok || !json?.ok) throw new Error(json?.message || 'Falha ao ler escalas');
        setEstado({ fase: 'pronto', painel: montarPainel({ eventos: json.eventos || [], escalas: json.escalas || [], invites: json.invites || [] }) });
      })
      .catch(() => { if (vivo) setEstado({ fase: 'falha', painel: [] }); });
    return () => { vivo = false; };
  }, [recarga]);
  return estado;
}

// Relógio só no navegador (servidor e aparelho podem divergir).
function useAgora() {
  const [agora, setAgora] = useState(null);
  useEffect(() => { setAgora(new Date()); const t = setInterval(() => setAgora(new Date()), 60e3); return () => clearInterval(t); }, []);
  return agora;
}
function comecaEm(horaShow, agora) {
  const [h, m] = String(horaShow || '').split(':').map(Number);
  if (!agora || !Number.isFinite(h)) return '';
  const falta = Math.round((h * 60 + (m || 0)) - (agora.getHours() * 60 + agora.getMinutes()));
  if (falta <= 0) return 'Já começou.';
  if (falta < 60) return `Começa em ${falta} ${falta === 1 ? 'minuto' : 'minutos'}.`;
  const horas = Math.round(falta / 60);
  return `Começa em ${horas} ${horas === 1 ? 'hora' : 'horas'}.`;
}

function useSom() {
  const [som, setSom] = useState(false);
  useEffect(() => { const sai = ouvirSom(setSom); restaurarSom(); return sai; }, []);
  return som;
}

// Contador de rolo do artefato: os dígitos rolam e, ao parar, viram o próprio número (sem a fita 0–9 escondida).
function Rolo({ valor }) {
  const s = reais(valor).replace(/\s/g, ' ');
  const [parado, setParado] = useState(false);
  useEffect(() => {
    if (calmo()) { setParado(true); return undefined; }
    setParado(false); const t = setTimeout(() => setParado(true), 900 + s.length * 50 + 120);
    return () => clearTimeout(t);
  }, [s]);
  return (
    <span className="rolo" role="img" aria-label={s} key={s}>
      {[...s].map((c, i) => (/\d/.test(c)
        ? <i key={i} style={{ '--d': c, '--i': i }} aria-hidden="true">{parado ? c : <u>0123456789</u>}</i>
        : <i key={i} className="fx" aria-hidden="true">{c}</i>))}
    </span>
  );
}

// Mesa de cabos do artefato (SVG 350 de largura), com a escala real.
function Patch({ linhas, colunas }) {
  const X0 = 74; const W = (350 - X0) / Math.max(1, colunas.length); const H = 44 + linhas.length * 31;
  const jaques = []; const fios = []; const piscas = [];
  linhas.forEach(([chave, nome, cor], k) => {
    const y = 22 + k * 31;
    jaques.push(<g key={`n${k}`}><circle cx="7" cy={y} r="5" fill={cor} stroke="#4b4238" strokeWidth="1" /><text x="17" y={y + 5}>{nome}</text></g>);
    colunas.forEach((col, i) => {
      const x = X0 + W * i + W / 2; const e = col.estados[chave];
      if (!e) { jaques.push(<path key={`d${k}-${i}`} d={`M${x - 5} ${y}h10`} stroke="#6d6459" strokeWidth="2" />); return; }
      jaques.push(<g key={`j${k}-${i}`}><circle cx={x} cy={y} r="11" fill="url(#hxi-jk)" /><circle cx={x} cy={y} r="6" fill="#0b0610" /></g>);
      if (e === 'confirmado') {
        const fx = x - 9 + k * 6; const c = `M${x} ${y}C${x + 3} ${y + 34} ${fx + (i % 2 ? -9 : 9)} ${H - 26} ${fx} ${H + 10}`;
        fios.push(<g key={`f${k}-${i}`}><path d={c} stroke="rgba(30,18,10,.32)" strokeWidth="5" transform="translate(4 5)" /><path d={c} stroke={cor} strokeWidth="4.5" /><path d={c} stroke="rgba(255,255,255,.4)" strokeWidth="1.2" transform="translate(-1 0)" /><circle cx={x} cy={y} r="8" fill={cor} stroke="rgba(40,24,10,.5)" /><circle cx={x - 2} cy={y - 3} r="2.6" fill="rgba(255,255,255,.75)" /></g>);
      } else if (e === 'aguardando') {
        piscas.push(<g key={`p${k}-${i}`}><circle cx={x} cy={y} r="7" fill="#ff5c3a" className="pis" /><circle cx={x - 2} cy={y - 2} r="2.5" fill="#ffd9cc" /></g>);
      }
    });
  });
  return (
    <div className="patch">
      <svg viewBox={`0 0 350 ${H}`} role="img" aria-label={colunas.map((c) => `${c.nome}: ${c.prontos} de ${c.total} confirmados`).join('. ')}>
        <defs><radialGradient id="hxi-jk" cx=".35" cy=".3"><stop stopColor="#fff3cf" /><stop offset=".45" stopColor="#c9a55e" /><stop offset="1" stopColor="#5a3f18" /></radialGradient></defs>
        {jaques}<g fill="none" strokeLinecap="round">{fios}</g>{piscas}
      </svg>
      <div className="pl">{colunas.map((c) => <span key={c.id} className={c.aberta ? 'ab' : ''}>{dia(c.data)}<small>{c.prontos}/{c.total}</small></span>)}</div>
    </div>
  );
}

export default function Hoje({ events, summary, erro, parcial, pronto, antesalas, validacao, activities, activitiesLoading, recarga, onRecarregar, indicadores }) {
  const router = useRouter();
  const shell = useAdminShell();
  const equipes = useEquipes(recarga);
  const agora = useAgora();
  const som = useSom();
  const raiz = useRef(null); const kn = useRef(null); const tx = useRef(null); const th = useRef(null); const tam = useRef(null); const novoRef = useRef(null);
  const fis = useRef({ ang: 0, alvo: 0, vel: 0, arr: null, rol: 0, lx: 0.3, la: 0.3 });
  const [sel, setSel] = useState(0);
  const [aba, setAba] = useState('sol');
  const [mesSel, setMesSel] = useState(null);
  const [folha, setFolha] = useState(null);
  const [nv, setNv] = useState(true);
  const [atual, setAtual] = useState('topo');
  const [voz, setVoz] = useState('');
  const volta = useRef(null);

  // Antes do relógio do cliente (1ª pintura, também no servidor): meio-dia do dia de São Paulo, igual nos dois lados.
  const referencia = agora || meioDiaSP();
  const shows = useMemo(() => montarShows(events, equipes.painel, referencia), [events, equipes.painel, agora]); // eslint-disable-line react-hooks/exhaustive-deps
  const n = shows.length;
  const i0 = Math.min(sel, Math.max(0, n - 1));
  const show = shows[i0];
  const mesa = useMemo(() => colunasDaMesa(equipes.painel, referencia), [equipes.painel, agora]); // eslint-disable-line react-hooks/exhaustive-deps
  const meses = useMemo(() => escalaDosMeses(buildMonthlyFinancialSeries(events, 6)), [events]);

  const semLeitura = Boolean(erro) || !summary;
  const incompleto = Boolean(parcial) || !pronto;
  const abertas = equipes.painel.filter((card) => card.aberta);
  const falhas = activities.filter((a) => a.iconColor === 'text-red-600');

  // Filas reais no formato do artefato: título, quem, ação.
  const itens = {
    sol: [
      ...antesalas.map((e) => ({ k: `an-${e.id}`, href: `/eventos/${e.id}`, t: 'Antessala pedida', q: quem(e.client_name, e.event_date), a: 'Responder', n: 1 })),
      summary?.ajustesSolicitadosPendentes > 0 && { k: 'aj', href: summary.ajusteSolicitadoMaisUrgente?.precontractId ? `/pre-contratos?edit=${summary.ajusteSolicitadoMaisUrgente.precontractId}&highlightAdjustment=1` : '/pre-contratos', t: contar(summary.ajustesSolicitadosPendentes, 'ajuste de contrato', 'ajustes de contrato'), q: quem(summary.ajusteSolicitadoMaisUrgente?.clientName, summary.ajusteSolicitadoMaisUrgente?.eventDate), a: 'Revisar', n: summary.ajustesSolicitadosPendentes },
      summary?.revisoesSolicitadas > 0 && { k: 'rv', href: '/repertorios?status=AGUARDANDO_REVISAO', t: contar(summary.revisoesSolicitadas, 'revisão de repertório', 'revisões de repertório'), q: quem(summary.revisaoSolicitadaMaisUrgente?.clientName, summary.revisaoSolicitadaMaisUrgente?.eventDate), a: 'Revisar', n: summary.revisoesSolicitadas },
    ].filter(Boolean),
    pen: [
      validacao.total > 0 && { k: 'pg', href: validacao.urgentEventId ? `/pagamentos?filtro=validacao&eventId=${encodeURIComponent(validacao.urgentEventId)}` : '/pagamentos?filtro=validacao', t: contar(validacao.total, 'comprovante para conferir', 'comprovantes para conferir'), q: quem(validacao.urgentClientName, validacao.urgentEventDate), a: 'Conferir', n: validacao.total },
      summary?.contratosPendentes > 0 && { k: 'ct', href: '/contratos', t: contar(summary.contratosPendentes, 'contrato pendente', 'contratos pendentes'), q: 'Resolva antes dos shows', a: 'Abrir', n: summary.contratosPendentes },
      abertas.length > 0 && { k: 'es', href: `/escalas?event=${abertas[0].eventId}`, t: contar(abertas.length, 'equipe para fechar', 'equipes para fechar'), q: `Primeira: ${quem(abertas[0].clientName, abertas[0].eventDate)}. ${abertas[0].situacao.label}`, a: 'Resolver', n: abertas.length },
    ].filter(Boolean),
    avi: falhas.length ? [{ k: 'fl', href: '/automacoes/logs', t: contar(falhas.length, 'falha de envio', 'falhas de envio'), q: falhas[0].description, a: 'Ver', n: falhas.length }] : [],
  };
  const total = (k) => itens[k].reduce((s, it) => s + it.n, 0);
  // Zero só aparece quando tudo foi lido; leitura falha ou incompleta mostra traço.
  const duvida = { sol: semLeitura || incompleto, pen: semLeitura || incompleto || equipes.fase === 'falha' || equipes.fase === 'lendo', avi: activitiesLoading };
  const conta = (k) => (total(k) === 0 && duvida[k] ? '–' : total(k));
  const nAvisos = total('avi');
  const dataHoje = agora ? (() => { const t = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); })() : '\u00a0';

  // ---------- dial (cena.js do artefato) ----------
  const gira = useCallback(() => { kn.current?.style.setProperty('--a', `${fis.current.ang + INICIO}deg`); }, []);
  const leva = useCallback((i) => {
    const t = tam.current; const f = t?.querySelectorAll('a.face-l')[i];
    if (f) t.scrollTo({ left: f.offsetLeft + f.offsetWidth / 2 - t.clientWidth / 2, behavior: calmo() ? 'auto' : 'smooth' });
  }, []);
  const selRef = useRef(0); selRef.current = i0;
  const muda = useCallback((i) => { if (i !== selRef.current) { selRef.current = i; setSel(i); toca(160 + i * 22, 'square', 0.05, 0.05); navigator.vibrate?.(8); } }, []);
  const vai = useCallback((i) => {
    if (!n) return;
    i = Math.max(0, Math.min(n - 1, i)); fis.current.alvo = i * PASSO; muda(i); leva(i);
    if (calmo()) { fis.current.ang = fis.current.alvo; gira(); }
  }, [n, muda, leva, gira]);
  const an = (e) => { const r = kn.current.getBoundingClientRect(); return (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI; };
  const onDown = (e) => { if (!n) return; fis.current.arr = { u: an(e), a: fis.current.alvo, m: 0 }; kn.current.setPointerCapture?.(e.pointerId); kn.current.classList.add('seg'); };
  const onMove = (e) => {
    const arr = fis.current.arr; if (!arr) return;
    let d = an(e) - arr.u; arr.u = an(e); if (d > 180) d -= 360; if (d < -180) d += 360;
    arr.m += Math.abs(d); arr.a = Math.max(-12, Math.min((n - 1) * PASSO + 12, arr.a + d)); fis.current.alvo = arr.a;
    muda(Math.max(0, Math.min(n - 1, Math.round(arr.a / PASSO))));
    if (calmo()) { fis.current.ang = arr.a; gira(); }
  };
  const onUp = (e) => {
    const arr = fis.current.arr; if (!arr) return;
    if (arr.m < 4) { let g = an(e) + 90; if (g > 180) g -= 360; vai(Math.round((g - INICIO) / PASSO)); } else vai(selRef.current);
    fis.current.arr = null; kn.current.classList.remove('seg');
  };
  const onKey = (e) => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (d) { e.preventDefault(); vai(selRef.current + d); } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); vai(e.key === 'Home' ? 0 : n - 1); }
  };

  // Visor: o nome cabe numa linha (como no artefato, o tipo encolhe em vez de cortar).
  useLayoutEffect(() => {
    const h = th.current; const t = tx.current; if (!h || !t) return;
    h.style.fontSize = ''; const cab = t.clientWidth - 40;
    if (h.scrollWidth > cab) h.style.fontSize = `${(parseFloat(getComputedStyle(h).fontSize) * cab / h.scrollWidth) * 0.98}px`;
  }, [show?.id, show?.nome]);

  // Tambor da agenda: faces giram em perspectiva conforme a rolagem.
  const tambor = useCallback(() => {
    const t = tam.current; if (!t) return; const c = t.scrollLeft + t.clientWidth / 2;
    t.querySelectorAll('.face').forEach((f) => {
      const q = Math.max(-1.6, Math.min(1.6, (f.offsetLeft + f.offsetWidth / 2 - c) / (t.clientWidth * 0.5)));
      f.style.transform = `perspective(700px) translateX(${-q * 18}px) translateZ(${-Math.abs(q) * 70}px) rotateY(${q * 34}deg)`; f.style.setProperty('--sb', Math.min(0.55, Math.abs(q) * 0.6)); /* desvio d1 (opção B, autorizado pelo dono): sombra lateral até 55% (artefato: 75%) */
    });
  }, []);
  useEffect(() => { requestAnimationFrame(tambor); window.addEventListener('resize', tambor); return () => window.removeEventListener('resize', tambor); }, [tambor, n]);

  // Mola do dial + luz do palco + rolagem (tique do artefato). Movimento reduzido: um quadro só.
  useEffect(() => {
    const f = fis.current; const r = raiz.current; let raf = 0; let ult = 0; let y0 = window.scrollY; let vel = 0;
    const mexe = (e) => { if (e.pointerType === 'mouse' || e.pointerType === 'touch') f.lx = e.clientX / window.innerWidth; };
    const passo = (dt) => {
      f.vel += ((f.alvo - f.ang) * 170 - f.vel * 19) * dt; f.ang += f.vel * dt; gira();
      f.la += (f.lx - f.la) * 0.05;
      r?.style.setProperty('--lx', ((f.la - 0.5) * 2).toFixed(3)); r?.style.setProperty('--ly', `${(f.rol * 60).toFixed(1)}px`); r?.style.setProperty('--luz', `${(f.rol * 22 + f.la * 20).toFixed(1)}deg`);
    };
    const tique = (t) => {
      const dt = Math.min(0.05, (t - ult) / 1000 || 0.016); ult = t; const y = window.scrollY;
      vel += ((y - y0) / Math.max(1, window.innerHeight) - vel) * 0.25; y0 = y; f.rol += (y / window.innerHeight - f.rol) * 0.14;
      if (!document.hidden) passo(dt); raf = requestAnimationFrame(tique);
    };
    if (calmo()) { f.ang = f.alvo; passo(0.016); return undefined; }
    window.addEventListener('pointermove', mexe, { passive: true }); raf = requestAnimationFrame(tique);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('pointermove', mexe); };
  }, [gira]);

  // Um só botão principal por tela: o + do dock aparece quando a tecla grande sai de vista.
  useEffect(() => {
    const el = novoRef.current; if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((e) => setNv(e.at(-1).isIntersecting), { threshold: 0.5 }); io.observe(el);
    return () => io.disconnect();
  }, []);
  // Dock marca a seção em que a pessoa está.
  useEffect(() => {
    const onde = () => {
      const y = window.scrollY < 40 ? 0 : window.innerHeight * 0.45; const t = (id) => document.getElementById(id)?.getBoundingClientRect();
      const a = t('agenda'); const e = t('escalas');
      setAtual(a && a.top < y && a.bottom > y ? 'agenda' : e && e.top < y && e.bottom > y ? 'escalas' : 'topo');
    };
    window.addEventListener('scroll', onde, { passive: true }); onde();
    return () => window.removeEventListener('scroll', onde);
  }, []);

  const ir = (id) => document.getElementById(id)?.scrollIntoView({ behavior: calmo() ? 'auto' : 'smooth', block: 'start' });
  const abreFila = (k) => { setAba(k); ir('decidir'); };

  // ---------- folhas (diálogos do artefato) ----------
  const abre = (f) => { if (!folha) volta.current = document.activeElement; setFolha(f); };
  const fecha = useCallback(() => { setFolha(null); requestAnimationFrame(() => { const v = volta.current; (v?.isConnected ? v : novoRef.current)?.focus({ preventScroll: true }); }); }, []);
  const folhaRef = useRef(null);
  useEffect(() => {
    if (!folha) return undefined;
    const h = folhaRef.current?.querySelector('h2'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    const k = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); fecha(); return; }
      if (e.key !== 'Tab') return;
      const f = [...(folhaRef.current?.querySelectorAll('button,input,a[href]') || [])]; const a = document.activeElement;
      if (!f.length) return;
      if (e.shiftKey && (a === f[0] || !f.includes(a))) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && a === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    };
    document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k);
  }, [folha?.tipo, fecha]); // eslint-disable-line react-hooks/exhaustive-deps

  const verShow = (s) => { sinal('show'); abre({ tipo: 'show', s }); };
  const novo = (dados = {}) => { abre({ tipo: 'novo', dados: { tipo: 'Casamento', form: 'Quarteto', ...dados } }); };

  // ---------- dinheiro ----------
  const kMes = mesSel ?? meses.length - 1; const mAtual = meses[kMes]; const ehAtual = kMes === meses.length - 1;
  const recebido = Number(summary?.recebido ?? 0); const contratado = Number(summary?.receitaContratada ?? mAtual?.valor ?? 0);

  const lista = itens[aba]; const incerto = duvida[aba];
  const primeiraAberta = mesa.colunas.find((c) => c.aberta) || null;
  const nAbertas = abertas.length;

  // data-pronto: só existe depois da hidratação (o efeito do relógio rodou); a medição de interatividade espera por ele.
  return (
    <div ref={raiz} className={`hxi${nv ? ' nv' : ''}`} data-instrumento="" data-pronto={agora ? '' : undefined}>
      <div id="fundo" aria-hidden="true"><i /></div>
      <div className="mesa" inert={folha ? true : undefined}>
        <div className="esq">
          <header className="cabe">
            <h1>Harmonics<span>{dataHoje}</span></h1>
            <button type="button" className="ib" aria-label="Buscar" onClick={() => abre({ tipo: 'buscar' })}><Ic n="busca" /></button>
            <button type="button" className="ib" aria-pressed={som} aria-label={som ? 'Desligar som' : 'Ligar som'} onClick={() => alternarSom()}><Ic n={som ? 'som' : 'mudo'} /></button>
            <button type="button" className="ib" id="sino" aria-label={nAvisos ? `Avisos: ${nAvisos}` : 'Avisos'} onClick={() => abreFila('avi')}><Ic n="sino" />{nAvisos ? <b aria-hidden="true">{nAvisos}</b> : null}</button>
          </header>
          <section className="hero" aria-labelledby="th">
            <div id="cena">
              {n ? (
                <div
                  ref={kn} className="dial" role="slider" tabIndex={0} aria-label="Girar entre os próximos shows" aria-valuemin={1} aria-valuemax={n} aria-valuenow={i0 + 1}
                  aria-valuetext={show ? [show.nome, longo(show.data, show.dias), show.equipe].filter(Boolean).join(', ') : undefined}
                  onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} onKeyDown={onKey}
                >
                  <div className="brilho" />
                  {shows.map((s, i) => (
                    <span key={s.id} className={`marca${s.aberto ? ' ab' : ''}${i === i0 ? ' on' : ''}`} style={{ '--g': `${i * PASSO + INICIO}deg` }}>
                      <b>{dia(s.data)}{i === 0 || mes(s.data) !== mes(shows[i - 1].data) ? <small>{mes(s.data)}</small> : null}</b>
                    </span>
                  ))}
                  {shows.some((s) => s.aberto) ? <span className="legd"><i />equipe aberta</span> : null}
                  <div className="base" /><div className="anelz" /><div className="botao"><div className="topo" /><i className="ind" /></div>
                </div>
              ) : (
                <div ref={kn} className="dial parado" role="img" aria-label="Sem shows futuros">
                  <div className="brilho" /><span className="legd">sem shows futuros</span>
                  <div className="base" /><div className="botao"><div className="topo" /><i className="ind" /></div>
                </div>
              )}
            </div>
            <div className="tx" ref={tx} aria-live="polite">
              {show ? (
                <>
                  <p className="q">{longo(show.data, show.dias)}{show.hora ? `, às ${hora(show.hora)}` : ''}</p>
                  <h2 id="th" ref={th}>{show.nome}</h2>
                  <p className="lo">{show.dias === 0 ? [`${show.local || 'Local a definir'}.`, comecaEm(show.hora, agora)].filter(Boolean).join(' ') : `${[show.local || 'Local a definir', show.equipe].filter(Boolean).join('. ')}.`}</p>
                  <button type="button" className="ver" aria-label={`Ver show de ${show.nome}`} onClick={() => verShow(show)}>Ver show <span aria-hidden="true">›</span></button>
                </>
              ) : (
                <>
                  <p className="q">Próximos shows</p>
                  <h2 id="th" ref={th}>{semLeitura ? 'Sem leitura' : 'Agenda livre'}</h2>
                  <p className="lo">{semLeitura ? 'Tente carregar de novo.' : 'Nenhum show futuro marcado.'}</p>
                </>
              )}
            </div>
          </section>
          <button type="button" className="novo" ref={novoRef} onClick={() => novo()}><Ic n="mais" /><span>Novo pré-contrato</span></button>
          <section className="tira" aria-label="Contadores de decisão">
            {Object.entries(G).map(([k, nome]) => <button key={k} type="button" className={total(k) ? '' : 'nada'} aria-label={`${nome}: ${conta(k)}, abrir em Para decidir`} onClick={() => abreFila(k)}><b aria-hidden="true">{conta(k)}</b>{nome}</button>)}
          </section>
        </div>

        <div className="dir">
          <section id="decidir" aria-labelledby="td">
            <h2 id="td">Para decidir</h2>
            {erro ? <p className="hxi-alerta" role="alert"><span>{erro}</span><button type="button" className="ac" onClick={onRecarregar}>Carregar de novo</button></p> : null}
            {parcial ? <p className="hxi-alerta" role="status"><span>{parcial}</span><button type="button" className="ac" onClick={onRecarregar}>Ler de novo</button></p> : null}
            <div className="abas" role="group" aria-label="Tipo">
              {Object.entries(G).map(([k, nome]) => <button key={k} type="button" aria-pressed={k === aba} onClick={() => { setAba(k); sinal('aba'); }}>{nome} <b>{conta(k)}</b></button>)}
              <i className="mola" aria-hidden="true" />
            </div>
            <ul id="lista" key={aba}>
              {lista.map((it, k) => (
                <li key={it.k} className="it" style={{ '--n': k }}>
                  <div><h3>{it.t}</h3>{it.q ? <p>{it.q}</p> : null}</div>
                  <Link className="ac" href={it.href} aria-label={`${it.a}: ${it.t}`}>{it.a}</Link>
                </li>
              ))}
              {!lista.length ? <li className="zero">{incerto ? 'A leitura ainda não terminou. Nada confirmado até aqui.' : `Nada aqui. ${G[aba]} em dia.`}</li> : null}
            </ul>
          </section>

          {equipes.fase === 'oculto' ? null : (
            <section id="escalas" aria-labelledby="te">
              <h2 id="te">Escalas</h2>
              <div id="resumo">
                {equipes.fase === 'lendo' ? <p className="zero">Lendo as escalas…</p> : null}
                {equipes.fase === 'falha' ? <p className="zero" role="status">Não foi possível ler as escalas agora.</p> : null}
                {equipes.fase === 'pronto' && mesa.colunas.length ? (
                  <>
                    <Patch linhas={mesa.linhas} colunas={mesa.colunas} />
                    <p className="lg"><span><i className="cb" />confirmado</span><span><i className="es" />aguardando</span><span><i className="va" />vaga</span><span><i className="nn" />não precisa</span></p>
                  </>
                ) : null}
                {equipes.fase === 'pronto' ? (
                  <p className="rs">
                    <strong>{nAbertas ? contar(nAbertas, 'show com equipe aberta', 'shows com equipe aberta') : 'Sem escalas a fechar'}</strong>
                    <span className={primeiraAberta ? undefined : 'ok'}>{primeiraAberta ? `${longo(primeiraAberta.data, primeiraAberta.dias)}: ${primeiraAberta.situacao.toLowerCase()}.` : mesa.colunas.length ? 'Todas as equipes fechadas.' : 'Nenhum show com escala por perto.'}</span>
                  </p>
                ) : null}
                <Link className="ac" href={primeiraAberta ? `/escalas?event=${primeiraAberta.id}` : '/escalas'}>Abrir Escalas</Link>
              </div>
            </section>
          )}

          <section id="agenda" aria-labelledby="ta">
            <h2 id="ta">Agenda</h2>
            <div id="ag">
              {n ? (
                <div className="tambor" ref={tam} tabIndex={0} role="group" aria-label="Próximos shows" onScroll={tambor}>
                  <i className="face vazia" aria-hidden="true" />
                  {shows.map((s, i) => (
                    <Link key={s.id} href={`/eventos/${s.id}`} className="face-l" onFocus={() => vai(i)}>
                      <span className={`face${s.aberto ? ' ab' : ''}`}><b>{dia(s.data)}</b><span>{[semana(s.data), mes(s.data), hora(s.hora)].filter(Boolean).join(', ')}</span><strong>{s.nome}</strong>{s.equipe ? <em>{s.equipe}</em> : null}</span>
                    </Link>
                  ))}
                  <i className="face vazia" aria-hidden="true" />
                </div>
              ) : <p className="zero">{semLeitura ? 'Sem leitura da agenda agora.' : 'Nenhum show futuro na agenda.'}</p>}
              <p className="hxi-mais"><Link className="ac" href="/eventos">Abrir agenda completa</Link></p>
            </div>
          </section>

          <section id="dinheiro" aria-labelledby="tm">
            <h2 id="tm">Dinheiro</h2>
            <div id="din">
              {semLeitura || !mAtual ? <p className="zero">Sem leitura do dinheiro agora.</p> : (
                <>
                  <div className="conta">
                    <Rolo valor={ehAtual ? recebido : mAtual.valor} />
                    <p>{ehAtual ? <>recebidos de {reais(contratado)} em {nomeMes(mAtual.key)}. Falta receber <b>{reais(summary?.emAberto)}</b>.</> : `contratados em ${nomeMes(mAtual.key)}.`}</p>
                  </div>
                  <div className="regs" role="group" aria-label="Contratado por mês">
                    {meses.map((m, i) => (
                      <button key={m.key} type="button" aria-pressed={i === kMes} aria-label={`${nomeMes(m.key)}, ${reais(m.valor)} contratados`} onClick={() => { setMesSel(i); sinal('mes'); }}>
                        <span className="tr"><i style={{ '--h': m.h }}>{i === meses.length - 1 && contratado ? <u style={{ height: `${Math.min(100, (recebido / contratado) * 100)}%` }} /> : null}</i></span>
                        <b>{nomeMes(m.key).slice(0, 3)}<small>{m.mil}</small></b>
                      </button>
                    ))}
                  </div>
                  <p className="lg"><span><i className="rc" />recebido</span><span>Valores em mil reais</span></p>
                </>
              )}
              <p className="hxi-mais"><Link className="ac" href="/pagamentos/operacional">Abrir Dinheiro</Link></p>
              {indicadores ? <details className="hxi-numeros"><summary>Números da operação</summary><div className="hxi-numeros-miolo">{indicadores}</div></details> : null}
            </div>
          </section>
        </div>
      </div>

      <nav className="dock" aria-label="Principal" inert={folha ? true : undefined}>
        <button type="button" aria-current={atual === 'topo' ? 'page' : undefined} onClick={() => { vai(0); window.scrollTo({ top: 0, behavior: calmo() ? 'auto' : 'smooth' }); }}><Ic n="hoje" />Hoje</button>
        <button type="button" aria-current={atual === 'escalas' ? 'true' : undefined} onClick={() => (document.getElementById('escalas') ? ir('escalas') : router.push('/escalas'))}><Ic n="escalas" />Escalas</button>
        <button type="button" className="mais" aria-label="Novo pré-contrato" onClick={() => novo()}><Ic n="mais" t={26} /><span>Pré-contrato</span></button>
        <button type="button" aria-current={atual === 'agenda' ? 'true' : undefined} onClick={() => ir('agenda')}><Ic n="eventos" />Eventos</button>
        <button type="button" onClick={() => shell?.openMore?.()}><Ic n="menu" />Mais</button>
      </nav>
      <div className="sr" role="status">{voz}</div>

      {folha ? (
        <div className="veu" onClick={(e) => { if (e.target === e.currentTarget) fecha(); }}>
          <div className="folha" role="dialog" aria-modal="true" aria-label={{ novo: 'Novo pré-contrato', confere: 'Conferir pré-contrato', show: folha.s?.nome, buscar: 'Buscar' }[folha.tipo]} ref={folhaRef}>
            {folha.tipo === 'novo' ? <FolhaNovo dados={folha.dados} events={events} onFecha={fecha} onConfere={(d) => setFolha({ tipo: 'confere', dados: d })} /> : null}
            {folha.tipo === 'confere' ? <FolhaConfere dados={folha.dados} events={events} onVolta={() => setFolha({ tipo: 'novo', dados: folha.dados })} onCria={() => { sinal('novo'); setVoz('Abrindo o pré-contrato preenchido'); router.push(entregarNovoPreContrato(folha.dados)); }} /> : null}
            {folha.tipo === 'show' ? <FolhaShow s={folha.s} onFecha={fecha} /> : null}
            {folha.tipo === 'buscar' ? <FolhaBusca events={events} onVer={(s) => setFolha({ tipo: 'show', s })} onTelas={() => { setFolha(null); shell?.openSearch?.(); }} onFecha={fecha} /> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

const TIPOS_RAPIDOS = ['Casamento', 'Corporativo', 'Aniversário'];
const ROTULOS = { tipo: 'Tipo de evento', form: 'Formação', rform: 'Formação do receptivo', horas: 'Horas de receptivo' };

// Fila de teclas do artefato. "mais" = opções da fonte real reveladas pela tecla "+" (nada inventado);
// a escolhida fora da fila rápida continua visível e pressionada com o "+" fechado.
function Chips({ nome, opcoes, valor, onMuda, mais = null, onAbreMais }) {
  const id = `l-${nome}`;
  const [aberto, setAberto] = useState(false);
  const extras = (mais || []).filter((o) => !opcoes.includes(o));
  const visiveis = aberto ? [...opcoes, ...extras] : (valor && extras.includes(valor) ? [...opcoes, valor] : opcoes);
  // O "+" só existe quando há opções escondidas de verdade (lista já conhecida); aberto, continua visível para recolher.
  const temMais = extras.length > 0 || aberto;
  const grupo = useRef(null);
  return (
    <>
      <p className="leg" id={id}>{ROTULOS[nome]}</p>
      <div className="chips" role="group" aria-labelledby={id} id={`g-${nome}`} ref={grupo}>
        {visiveis.map((o) => <button key={o} type="button" aria-pressed={o === valor} onClick={() => { onMuda(o); sinal('chip'); }}>{o}</button>)}
        {onAbreMais && temMais ? (
          <button type="button" className="mais" aria-expanded={aberto} aria-controls={`g-${nome}`} aria-label={`Mais opções de ${ROTULOS[nome].toLowerCase()}`}
            onClick={(e) => {
              if (!aberto) onAbreMais();
              setAberto(!aberto); sinal('chip');
              // Fechar sem extras tira o "+" da tela: o foco vai para a última tecla da fila, não para o corpo da página.
              if (aberto && !extras.length) requestAnimationFrame(() => [...(grupo.current?.querySelectorAll('button') || [])].at(-1)?.focus({ preventScroll: true }));
              else e.currentTarget.focus({ preventScroll: true });
            }}>{aberto ? '−' : '+'}</button>
        ) : null}
      </div>
    </>
  );
}

// Tipos ativos do workspace (mesma fonte do formulário completo), carregados só ao abrir o "+".
function useTiposDoWorkspace() {
  const [tipos, setTipos] = useState(null);
  const carregar = useCallback(() => {
    if (tipos) return;
    fetch('/api/admin/event-types', { credentials: 'include', cache: 'no-store' })
      .then((r) => r.json()).then((j) => setTipos(j?.ok ? (j.eventTypes || []).filter((t) => t?.is_active !== false && t?.name) : []))
      .catch(() => setTipos([]));
  }, [tipos]);
  return [tipos, carregar];
}

function FolhaNovo({ dados, events, onFecha, onConfere }) {
  const [f, setF] = useState({ nome: dados.nome || '', data: dados.data || '', valor: dados.valor ? String(dados.valor) : '', tipo: dados.tipo, tipoId: dados.tipoId || '', form: dados.form,
    receptivo: dados.receptivo ? { horas: 1, form: '', instrumentos: '', ...dados.receptivo } : null });
  const [aviso, setAviso] = useState('');
  const [tipos, carregarTipos] = useTiposDoWorkspace();
  // Tipos do workspace lidos ao abrir a folha (uma leitura curta): o "+" de Tipo só aparece se houver tipos além dos rápidos.
  useEffect(() => { carregarTipos(); }, [carregarTipos]);
  const hojeISO = useMemo(() => getSaoPauloTodayISO(), []);
  const c = conflitoNaData(events, f.data);
  const dica = !f.data ? '' : c ? `Já existe ${c.client_name || 'um show'} nesse dia${c.event_time ? `, às ${hora(c.event_time)}` : ''}.` : 'Data livre na agenda.';
  const nomesTipos = tipos === null ? null : tipos.map((t) => t.name);
  const mudaTipo = (o) => {
    const t = (tipos || []).find((x) => x.name === o);
    setF({ ...f, tipo: o, tipoId: t?.id || '' });
  };
  const mudaRec = (campo, v) => setF({ ...f, receptivo: { ...f.receptivo, [campo]: v } });
  const envia = (e) => {
    e.preventDefault();
    const nome = f.nome.trim(); const v = Number(String(f.valor).replace(/,\d{0,2}$/, '').replace(/\D/g, ''));
    if (!nome || !f.data || !v) { setAviso(!nome ? 'Escreva o nome do cliente.' : !f.data ? 'Escolha a data.' : 'Escreva o valor.'); document.getElementById(!nome ? 'n-nome' : !f.data ? 'n-data' : 'n-valor')?.focus(); return; }
    const receptivo = f.receptivo ? { horas: Number(f.receptivo.horas) || 1, form: f.receptivo.form || '', instrumentos: String(f.receptivo.instrumentos || '').trim() } : null;
    onConfere({ nome, data: f.data, valor: v, tipo: f.tipo, tipoId: f.tipoId, form: f.form, receptivo });
  };
  return (
    <>
      <h2>Novo pré-contrato</h2>
      <p>Você confere tudo antes de enviar ao cliente.</p>
      <form onSubmit={envia} noValidate>
        <label className="campo">Cliente<input id="n-nome" autoComplete="off" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} /></label>
        <div className="par">
          <label className="campo">Data<input id="n-data" type="date" min={hojeISO} value={f.data} onChange={(e) => { setF({ ...f, data: e.target.value }); setAviso(''); }} /></label>
          <label className="campo">Valor (R$)<input id="n-valor" inputMode="numeric" autoComplete="off" value={f.valor} onChange={(e) => setF({ ...f, valor: e.target.value })} /></label>
        </div>
        <p className="aviso" role="status">{aviso || dica}</p>
        <Chips nome="tipo" opcoes={TIPOS_RAPIDOS} valor={f.tipo} onMuda={mudaTipo} mais={nomesTipos} onAbreMais={carregarTipos} />
        <Chips nome="form" opcoes={FORMACOES_RAPIDAS} valor={f.form} onMuda={(o) => setF({ ...f, form: o })} mais={FORMACOES} onAbreMais={() => {}} />
        <div className="chips rec">
          <button type="button" aria-pressed={Boolean(f.receptivo)} aria-expanded={Boolean(f.receptivo)} aria-controls="n-receptivo" onClick={() => { setF({ ...f, receptivo: f.receptivo ? null : { horas: 1, form: '', instrumentos: '' } }); sinal('chip'); }}>Receptivo</button>
        </div>
        {f.receptivo ? (
          <div className="receptivo" id="n-receptivo">
            <Chips nome="horas" opcoes={['1', '2', '3', '4', '5', '6']} valor={String(f.receptivo.horas)} onMuda={(o) => mudaRec('horas', Number(o) || 1)} />
            <Chips nome="rform" opcoes={FORMACOES_RAPIDAS} valor={f.receptivo.form} onMuda={(o) => mudaRec('form', o)} mais={FORMACOES} onAbreMais={() => {}} />
            <label className="campo">Instrumentos do receptivo (opcional)<input id="n-rinstr" autoComplete="off" maxLength={120} value={f.receptivo.instrumentos} onChange={(e) => mudaRec('instrumentos', e.target.value)} /></label>
          </div>
        ) : null}
        <div className="pe"><button type="button" className="ac sec" onClick={onFecha}>Cancelar</button><button type="submit" className="ac pri">Conferir</button></div>
      </form>
    </>
  );
}

function FolhaConfere({ dados, events, onVolta, onCria }) {
  const c = conflitoNaData(events, dados.data);
  const quando = new Date(`${dados.data}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const r = dados.receptivo;
  const linhas = [['Cliente', dados.nome], ['Data', quando], ['Evento', dados.tipo], ['Formação', dados.form], ['Valor', reais(dados.valor)]];
  if (r) linhas.push(['Receptivo', `${r.horas} h${r.form ? ` · ${r.form}` : ''}`]);
  if (r?.instrumentos) linhas.push(['Instrumentos do receptivo', r.instrumentos]);
  return (
    <>
      <h2>Conferir</h2>
      <p>O cliente só recebe quando você enviar o link.</p>
      {linhas.map(([k, v]) => <div className="dado" key={k}><span>{k}</span><b>{v || '—'}</b></div>)}
      {r ? <p className="aviso">O valor do receptivo é calculado no formulário completo, com as regras do workspace.</p> : null}
      {c ? <p className="aviso">Atenção: já existe {c.client_name || 'um show'} nesse dia{c.event_time ? `, às ${hora(c.event_time)}` : ''}.</p> : null}
      <div className="pe"><button type="button" className="ac sec" onClick={onVolta}>Voltar</button><button type="button" className="ac pri" onClick={onCria}>Continuar</button></div>
    </>
  );
}

function FolhaShow({ s, onFecha }) {
  return (
    <>
      <h2>{s.nome}</h2>
      <p>{longo(s.data, s.dias)}{s.hora ? `, às ${hora(s.hora)}` : ''}</p>
      <div className="dado"><span>Local</span><b>{s.local || 'A definir'}</b></div>
      <div className="dado"><span>Formação</span><b>{s.formacao || 'A definir'}</b></div>
      <div className="dado"><span>Equipe</span><b><Link href={`/escalas?event=${s.id}`}>{s.equipe || 'Abrir Escalas'}</Link></b></div>
      <div className="dado"><span>Contrato</span><b>{s.valor ? reais(s.valor) : 'A definir'}</b></div>
      <div className="pe"><button type="button" className="ac sec" onClick={onFecha}>Fechar</button><Link className="ac pri" href={`/eventos/${s.id}`}>Abrir show</Link></div>
    </>
  );
}

function FolhaBusca({ events, onVer, onTelas, onFecha }) {
  const [q, setQ] = useState('');
  const achados = useMemo(() => {
    return buscarShows(events, q);
  }, [q, events]);
  return (
    <>
      <h2>Buscar</h2>
      <label className="campo">Show ou local<input autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <ul>
        {achados.map((s) => <li key={s.id} className="it"><div><h3>{s.nome}</h3><p>{longo(s.data)}</p></div><button type="button" className="ac" aria-label={`Ver ${s.nome}`} onClick={() => onVer(s)}>Ver</button></li>)}
        {!achados.length ? <li className="zero">Nada encontrado.</li> : null}
      </ul>
      <div className="pe"><button type="button" className="ac sec" onClick={onFecha}>Fechar</button><button type="button" className="ac sec" onClick={onTelas}>Buscar telas</button></div>
    </>
  );
}
