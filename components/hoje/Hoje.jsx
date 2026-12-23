'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Bell, Plus, Search, Volume2, VolumeX } from 'lucide-react';
import { useAdminShell } from '@/components/admin/shell/AdminShellContext';
import { alternarSom, ouvirSom, restaurarSom } from '@/components/instrumento/som';
import Dial from '@/components/instrumento/Dial';
import { dia, hora, longo, mes, reais, semana } from '@/components/instrumento/datas';
import { diasAte, montarPainel } from '@/lib/escalas/painel.mjs';
import { buildMonthlyFinancialSeries } from '@/lib/finance/calculateFinancialSummary';

const CANCELADO = /^cancel/i;
const contar = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const quem = (nome, data) => [nome, data ? `${dia(data)} ${mes(data)}` : ''].filter(Boolean).join(', ');
const nomeMes = (chave) => new Date(`${chave}-15T12:00:00`).toLocaleDateString('pt-BR', { month: 'long' });

/** Resumo de equipe para Hoje. 403 = sem permissão (não mostra); falha = sem leitura (nunca zero). */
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

// Data do cabeçalho e "começa em": só no navegador (evita divergência entre servidor e aparelho).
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

// Luz do palco (artefato Instrumento): acompanha o dedo/mouse e a rolagem; parada com movimento reduzido.
function useLuz() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const r = document.documentElement.style; let lx = 0.3; let la = lx; let raf = 0;
    const mexe = (e) => { lx = e.clientX / window.innerWidth; if (!raf) raf = requestAnimationFrame(pinta); };
    const pinta = () => {
      raf = 0; la += (lx - la) * 0.2; const rol = Math.min(1, window.scrollY / Math.max(1, window.innerHeight));
      r.setProperty('--lx', ((la - 0.5) * 2).toFixed(3)); r.setProperty('--ly', `${(rol * 60).toFixed(1)}px`); r.setProperty('--luz', `${(rol * 22 + la * 20).toFixed(1)}deg`);
      if (Math.abs(lx - la) > 0.002) raf = requestAnimationFrame(pinta);
    };
    const rola = () => { if (!raf) raf = requestAnimationFrame(pinta); };
    window.addEventListener('pointermove', mexe, { passive: true }); window.addEventListener('scroll', rola, { passive: true }); pinta();
    return () => { window.removeEventListener('pointermove', mexe); window.removeEventListener('scroll', rola); cancelAnimationFrame(raf); ['--lx', '--ly', '--luz'].forEach((k) => r.removeProperty(k)); };
  }, []);
}

function useSom() {
  const [som, setSom] = useState(false);
  useEffect(() => { const sai = ouvirSom(setSom); restaurarSom(); return sai; }, []);
  return som;
}

function Item({ href, titulo, detalhe, acao, tom }) {
  return (
    <li><Link href={href} className="hx-tarefa"><i data-tom={tom} aria-hidden="true" /><span><b>{titulo}</b>{detalhe ? <small>{detalhe}</small> : null}</span><u>{acao}</u></Link></li>
  );
}

function Rolo({ valor }) {
  const texto = reais(valor);
  return (
    <span className="hx-rolo" role="img" aria-label={texto} key={texto}>
      {[...texto].map((c, i) => (/\d/.test(c) ? <i key={`${i}${c}`} style={{ '--d': Number(c), '--i': i }}><u aria-hidden="true">{'0123456789'.split('').map((n) => <s key={n}>{n}</s>)}</u></i> : <i key={i} className="fx">{c}</i>))}
    </span>
  );
}

function Dinheiro({ events, summary, semLeitura }) {
  const meses = useMemo(() => buildMonthlyFinancialSeries(events, 6), [events]);
  const [escolhido, setEscolhido] = useState(meses.length - 1);
  const topo = Math.max(1, ...meses.map((item) => item.receitaContratada));
  const atual = escolhido === meses.length - 1;
  const mesAtual = meses[escolhido];
  if (semLeitura || !mesAtual) return <p className="hx-vazio">Sem leitura do dinheiro agora.</p>;
  const recebido = Number(summary?.recebido ?? 0);
  const contratado = Number(summary?.receitaContratada ?? mesAtual.receitaContratada);
  return (
    <div>
      <Rolo valor={atual ? recebido : mesAtual.receitaContratada} />
      <p className="mb-4 mt-2 text-[17px] text-slate-500">{atual ? `recebidos de ${reais(contratado)} em ${nomeMes(mesAtual.key)}. Falta receber ${reais(summary?.emAberto)}.` : `contratados em ${nomeMes(mesAtual.key)}.`}</p>
      <div className="hx-regs" role="group" aria-label="Contratado por mês">
        {meses.map((item, i) => (
          <button key={item.key} type="button" aria-pressed={i === escolhido} aria-label={`${nomeMes(item.key)}: ${reais(item.receitaContratada)} contratados`} onClick={() => setEscolhido(i)}>
            <span><i style={{ '--h': item.receitaContratada / topo }} /></span><b>{nomeMes(item.key).slice(0, 3)}<small>{Math.round(item.receitaContratada / 100) / 10}</small></b>
          </button>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 text-[15px] text-slate-500"><span>Contratado, em mil reais</span><Link href="/pagamentos/operacional" className="hx-liga">Abrir Dinheiro</Link></div>
    </div>
  );
}

function Agenda({ shows, foco, onFoco }) {
  if (!shows.length) return <p className="hx-vazio">Nenhum show futuro na agenda.</p>;
  return (
    <div>
      <div className="hx-tambor" role="group" aria-label="Próximos shows" tabIndex={0}>
        {shows.map((show, i) => (
          <Link key={show.id} href={`/eventos/${show.id}`} className={show.aberta ? 'ab' : ''} onFocus={() => { if (i !== foco) onFoco(i); }}>
            <b>{dia(show.data)}</b><span>{[semana(show.data), mes(show.data), hora(show.hora)].filter(Boolean).join(', ')}</span><strong>{show.nome}</strong>{show.equipe ? <em>{show.equipe}</em> : null}
          </Link>
        ))}
      </div>
      <Link href="/eventos" className="hx-liga mt-2">Abrir agenda completa</Link>
    </div>
  );
}

export default function Hoje({ firstName, events, summary, erro, parcial, pronto, antesalas, validacao, activities, activitiesLoading, recarga, onRecarregar, atalhos, indicadores }) {
  const equipes = useEquipes(recarga);
  const shell = useAdminShell();
  const agora = useAgora();
  const som = useSom();
  useLuz();
  const [sel, setSel] = useState(0);
  const [painel, setPainel] = useState('decidir');
  const [fila, setFila] = useState('');

  const shows = useMemo(() => {
    const porId = new Map(equipes.painel.map((card) => [String(card.eventId), card]));
    const futuros = events
      .filter((e) => e.event_date && diasAte(e.event_date) >= 0 && !CANCELADO.test(String(e.status || '')))
      .sort((a, b) => `${a.event_date}${a.event_time || ''}`.localeCompare(`${b.event_date}${b.event_time || ''}`))
      .slice(0, 8);
    return futuros.map((e) => {
      const card = porId.get(String(e.id));
      return { id: e.id, nome: e.client_name || 'Evento', data: e.event_date, hora: e.event_time, local: e.location_name, dias: diasAte(e.event_date), aberta: Boolean(card?.aberta), equipe: card?.situacao.label || '' };
    });
  }, [events, equipes.painel]);
  const indice = Math.min(sel, Math.max(0, shows.length - 1));
  const show = shows[indice];

  const semLeitura = Boolean(erro) || !summary;
  const incompleto = Boolean(parcial) || !pronto;
  const abertas = equipes.painel.filter((card) => card.aberta);
  const falhas = activities.filter((a) => a.iconColor === 'text-red-600');

  const itens = {
    solicitacoes: [
      ...antesalas.map((e) => ({ k: `an-${e.id}`, href: `/eventos/${e.id}`, titulo: 'Antessala pedida', detalhe: quem(e.client_name, e.event_date), acao: 'Responder', tom: 'red', n: 1 })),
      summary?.ajustesSolicitadosPendentes > 0 && { k: 'aj', href: summary.ajusteSolicitadoMaisUrgente?.precontractId ? `/pre-contratos?edit=${summary.ajusteSolicitadoMaisUrgente.precontractId}&highlightAdjustment=1` : '/pre-contratos', titulo: contar(summary.ajustesSolicitadosPendentes, 'ajuste de contrato', 'ajustes de contrato'), detalhe: quem(summary.ajusteSolicitadoMaisUrgente?.clientName, summary.ajusteSolicitadoMaisUrgente?.eventDate), acao: 'Revisar', tom: 'amber', n: summary.ajustesSolicitadosPendentes },
      summary?.revisoesSolicitadas > 0 && { k: 'rv', href: '/repertorios?status=AGUARDANDO_REVISAO', titulo: contar(summary.revisoesSolicitadas, 'revisão de repertório', 'revisões de repertório'), detalhe: quem(summary.revisaoSolicitadaMaisUrgente?.clientName, summary.revisaoSolicitadaMaisUrgente?.eventDate), acao: 'Revisar', tom: 'amber', n: summary.revisoesSolicitadas },
    ].filter(Boolean),
    pendencias: [
      validacao.total > 0 && { k: 'pg', href: validacao.urgentEventId ? `/pagamentos?filtro=validacao&eventId=${encodeURIComponent(validacao.urgentEventId)}` : '/pagamentos?filtro=validacao', titulo: contar(validacao.total, 'comprovante para validar', 'comprovantes para validar'), detalhe: quem(validacao.urgentClientName, validacao.urgentEventDate), acao: 'Validar', tom: 'amber', n: validacao.total },
      summary?.contratosPendentes > 0 && { k: 'ct', href: '/contratos', titulo: contar(summary.contratosPendentes, 'contrato pendente', 'contratos pendentes'), detalhe: 'Resolva antes dos shows', acao: 'Abrir', tom: 'amber', n: summary.contratosPendentes },
      abertas.length > 0 && { k: 'es', href: `/escalas?event=${abertas[0].eventId}`, titulo: contar(abertas.length, 'equipe para fechar', 'equipes para fechar'), detalhe: `Primeira: ${quem(abertas[0].clientName, abertas[0].eventDate)}. ${abertas[0].situacao.label}`, acao: 'Resolver', tom: 'red', n: abertas.length },
    ].filter(Boolean),
    avisos: falhas.length ? [{ k: 'fl', href: '/automacoes/logs', titulo: contar(falhas.length, 'falha de envio', 'falhas de envio'), detalhe: falhas[0].description, acao: 'Ver', tom: 'red', n: falhas.length }] : [],
  };
  const total = (chave) => itens[chave].reduce((soma, item) => soma + item.n, 0);
  // Zero só aparece quando tudo foi lido. Leitura falha ou incompleta mostra traço.
  const duvida = { solicitacoes: semLeitura || incompleto, pendencias: semLeitura || incompleto || equipes.fase === 'falha' || equipes.fase === 'lendo', avisos: activitiesLoading };
  const mostra = (chave) => (total(chave) === 0 && duvida[chave] ? '–' : total(chave));
  const FILAS = [['solicitacoes', 'Solicitações'], ['pendencias', 'Pendências'], ['avisos', 'Avisos']];
  const abrirFila = (chave) => { setPainel('decidir'); setFila(chave); requestAnimationFrame(() => document.getElementById('hx-painel')?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })); };
  const nAvisos = total('avisos');
  const dataHoje = agora ? (() => { const t = agora.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }); return t[0].toUpperCase() + t.slice(1); })() : '';
  const lista = fila ? itens[fila] : [...itens.solicitacoes, ...itens.pendencias, ...itens.avisos];
  const incerto = fila ? duvida[fila] : FILAS.some(([chave]) => duvida[chave]);

  return (
    <div className="hx-hoje">
      <div className="hx-fundo-vivo" aria-hidden="true"><i /></div>
      <div className="hx-hoje-palco">
        <header className="hx-cabe md:hidden">
          <h1>Harmonics<span>{dataHoje || '\u00a0'}</span></h1>
          <button type="button" className="hx-ib" aria-label="Buscar tela" onClick={() => shell?.openSearch?.()}><Search size={22} aria-hidden="true" /></button>
          <button type="button" className="hx-ib" aria-pressed={som} aria-label={som ? 'Desligar som' : 'Ligar som'} onClick={() => alternarSom()}>{som ? <Volume2 size={22} aria-hidden="true" /> : <VolumeX size={22} aria-hidden="true" />}</button>
          <button type="button" className="hx-ib" aria-label={nAvisos ? `Avisos: ${nAvisos}` : 'Avisos'} onClick={() => abrirFila('avisos')}><Bell size={22} aria-hidden="true" />{nAvisos ? <b aria-hidden="true">{nAvisos}</b> : null}</button>
        </header>
        <h1 className="sr-only hidden md:block" style={{ left: 0 }}>Hoje{firstName ? `, ${firstName}` : ''}</h1>
        <section className="hx-letreiro" aria-live="polite" aria-label="Show em destaque">
          {show ? (
            <div key={show.id}>
              <p>{longo(show.data, show.dias)}{show.hora ? `, às ${hora(show.hora)}` : ''}</p>
              <h2>{show.nome}</h2>
              {show.dias === 0
                ? <p>{`${show.local || 'Local a definir'}.`}{comecaEm(show.hora, agora) ? <><br />{comecaEm(show.hora, agora)}</> : null}</p>
                : <p>{`${[show.local || 'Local a definir', show.equipe].filter(Boolean).join('. ')}.`}</p>}
              <Link href={`/eventos/${show.id}`} aria-label={`Ver show de ${show.nome}`}>Ver show <span aria-hidden="true">›</span></Link>
            </div>
          ) : <div><p>Próximos shows</p><h2>{semLeitura ? 'Sem leitura' : 'Agenda livre'}</h2><p>{semLeitura ? 'Tente carregar de novo.' : 'Nenhum show futuro marcado.'}</p></div>}
        </section>
        <Dial shows={shows} sel={indice} onSel={setSel} />
        <Link href="/pre-contratos" className="hx-tecla hx-novo"><Plus size={24} aria-hidden="true" />Novo pré-contrato</Link>
        <div className="hx-tira" role="group" aria-label="Fila do dia">
          {FILAS.map(([chave, nome]) => (
            <button key={chave} type="button" aria-pressed={painel === 'decidir' && fila === chave} data-zero={!total(chave) || undefined} onClick={() => { setPainel('decidir'); setFila(fila === chave && painel === 'decidir' ? '' : chave); document.getElementById('hx-painel')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }}><b>{mostra(chave)}</b>{nome}</button>
          ))}
        </div>
      </div>

      <div className="hx-hoje-mesa" id="hx-painel">
        {erro ? <div className="hx-aviso erro mb-4 flex flex-wrap items-center justify-between gap-3" role="alert"><span>{erro}</span><button type="button" className="hx-tecla hx-bt" onClick={onRecarregar}>Carregar de novo</button></div> : null}
        {parcial ? <div className="hx-aviso mb-4 flex flex-wrap items-center justify-between gap-3" role="status"><span>{parcial}</span><button type="button" className="min-h-11 font-semibold underline underline-offset-4" onClick={onRecarregar}>Ler de novo</button></div> : null}
        <div className="hx-chave" role="group" aria-label="Painéis de hoje">
          {[['decidir', 'Para decidir'], ['agenda', 'Agenda'], ['dinheiro', 'Dinheiro'], ['mais', 'Números']].map(([chave, nome]) => <button key={chave} type="button" aria-pressed={painel === chave} onClick={() => setPainel(chave)}>{nome}</button>)}
        </div>

        <div className="hx-hoje-painel" key={painel}>
          {painel === 'decidir' ? (
            <>
              <ul className="hx-tarefas">
                {lista.map((item) => <Item key={item.k} href={item.href} titulo={item.titulo} detalhe={item.detalhe} acao={item.acao} tom={item.tom} />)}
                {!lista.length ? <li className="hx-vazio">{incerto ? 'A leitura ainda não terminou. Nada confirmado até aqui.' : fila ? 'Nada nesta fila.' : 'Tudo em dia. Nada espera por você.'}</li> : null}
              </ul>
              {equipes.fase === 'falha' ? <p className="mt-3 text-[15px] text-amber-800" role="status">Não foi possível ler as escalas agora. <Link className="hx-liga" href="/escalas">Abrir Escalas</Link></p> : null}
              {equipes.fase === 'pronto' && equipes.painel.length && fila !== 'avisos' && fila !== 'solicitacoes' ? (
                <Link href="/escalas" className="hx-resumo-escalas">
                  <span className="hx-luzes" aria-hidden="true">{equipes.painel.slice(0, 12).map((card) => <i key={card.eventId} data-tom={card.situacao.tone} />)}</span>
                  <span>{equipes.painel.length - abertas.length} de {contar(equipes.painel.length, 'equipe fechada', 'equipes fechadas')}</span><u>Escalas</u>
                </Link>
              ) : null}
            </>
          ) : null}
          {painel === 'agenda' ? <Agenda shows={shows} foco={indice} onFoco={setSel} /> : null}
          {painel === 'dinheiro' ? <Dinheiro events={events} summary={summary} semLeitura={semLeitura} /> : null}
          {painel === 'mais' ? indicadores : null}
        </div>
        <nav className="hx-atalhos" aria-label="Atalhos">{atalhos.filter((item) => !['/pre-contratos', '/escalas'].includes(item.href)).map((item) => <Link key={item.href + item.label} href={item.href} className="hx-liga">{item.label}</Link>)}</nav>
      </div>
    </div>
  );
}
