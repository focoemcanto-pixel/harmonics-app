'use client';

import { useId, useMemo, useState } from 'react';
import Link from 'next/link';
import BandNotesButton from '@/components/events/BandNotesButton';
import SmartEmptyState from '@/components/onboarding/SmartEmptyState';
import { dia, hora, mes, semana } from '@/components/instrumento/datas';
import { formatOperationalStatus } from '@/components/admin/AdminEventCard';

const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const chave = (data) => `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}`;
const tomDo = (status) => {
  const valor = String(status || '').toLowerCase();
  if (/cancel/.test(valor)) return 'cancelado';
  if (/confirm/.test(valor)) return 'confirmado';
  if (/done|execut/.test(valor)) return 'feito';
  return 'rascunho';
};

// A Agenda só sabe quantos escalados confirmaram, não se o resto é vaga, recusa ou resposta pendente:
// por isso fala em equipe incompleta ("Equipe 2/5"), nunca em "confirmar".
const faltaNaEquipe = (equipe) => (!equipe ? '' : !equipe.totalMusicians ? 'Sem equipe' : equipe.confirmedMusicians < equipe.totalMusicians ? `Equipe ${equipe.confirmedMusicians}/${equipe.totalMusicians}` : '');
const emLista = (itens) => (itens.length > 1 ? `${itens.slice(0, -1).join(', ')} e ${itens[itens.length - 1]}` : itens[0] || '');
const LEGENDA = [['rascunho', 'falta algo'], ['confirmado', 'confirmado'], ['feito', 'realizado'], ['cancelado', 'cancelado']];

function Folhinha({ equipes, eventos, mesVisto, diaVisto, onMes, onDia }) {
  const [ano, numero] = mesVisto.split('-').map(Number);
  const primeiro = new Date(ano, numero - 1, 1);
  const total = new Date(ano, numero, 0).getDate();
  const hoje = new Date();
  const hojeIso = `${chave(hoje)}-${String(hoje.getDate()).padStart(2, '0')}`;
  const porDia = new Map();
  for (const ev of eventos) {
    const iso = String(ev.event_date || '').slice(0, 10);
    if (iso.startsWith(mesVisto)) porDia.set(iso, [...(porDia.get(iso) || []), ev]);
  }
  const mover = (passo) => onMes(chave(new Date(ano, numero - 1 + passo, 1)));
  const tomDoPonto = (ev) => (faltaNaEquipe(equipes?.get(String(ev.id))) ? 'rascunho' : tomDo(ev.status));
  const tons = new Set([...porDia.values()].flat().map(tomDoPonto));
  // No mês corrente, as semanas que já passaram ficam dobradas.
  const [inteiro, setInteiro] = useState(false);
  const domingo = hoje.getDate() - hoje.getDay();
  const dobra = mesVisto === chave(hoje) && domingo > 1 && !inteiro ? domingo : 1;
  const nome = primeiro.toLocaleDateString('pt-BR', { month: 'long' });

  return (
    <section className="hx-folhinha" aria-label={`Calendário de ${nome} de ${ano}`}>
      <div className="hx-espiral" aria-hidden="true" />
      <header>
        <button type="button" onClick={() => mover(-1)} aria-label="Mês anterior">‹</button>
        <h2 aria-live="polite">{nome}<small>{ano}</small></h2>
        <button type="button" onClick={() => mover(1)} aria-label="Próximo mês">›</button>
      </header>
      <div className="hx-dias" key={mesVisto}>
        {SEMANA.map((letra, i) => <span key={i} aria-hidden="true">{letra}</span>)}
        {Array.from({ length: total }, (_, i) => {
          const iso = `${mesVisto}-${String(i + 1).padStart(2, '0')}`;
          const shows = porDia.get(iso) || [];
          if (i + 1 < dobra) return null;
          const estilo = i === 0 ? { gridColumnStart: primeiro.getDay() + 1 } : undefined;
          const marca = iso === hojeIso ? 'date' : undefined;
          if (!shows.length) return <i key={iso} style={estilo} aria-current={marca}>{i + 1}</i>;
          return (
            <button key={iso} type="button" style={estilo} aria-current={marca} aria-pressed={diaVisto === iso} onClick={() => onDia(diaVisto === iso ? '' : iso)} aria-label={`Dia ${i + 1}, ${shows.length === 1 ? shows[0].client_name || 'um show' : `${shows.length} shows`}`}>
              {i + 1}
              <span aria-hidden="true">{shows.slice(0, 3).map((ev) => <em key={ev.id} data-tom={tomDoPonto(ev)} />)}</span>
            </button>
          );
        })}
      </div>
      {tons.size ? <p className="hx-dias-legenda">{LEGENDA.filter(([tom]) => tons.has(tom)).map(([tom, nome]) => <span key={tom}><em data-tom={tom} aria-hidden="true" />{nome}</span>)}</p> : null}
      {mesVisto === chave(hoje) && domingo > 1 ? <button type="button" className="hx-dobra" aria-expanded={inteiro} onClick={() => setInteiro(!inteiro)}>{inteiro ? 'Só daqui para frente' : 'Ver o mês inteiro'}</button> : null}
    </section>
  );
}

function Pagamento({ ev, op }) {
  const salvando = op.salvandoPagamentoId === ev.id;
  return (
    <div className="hx-acerto">
      <label className="hx-campo">Valor recebido<input type="number" inputMode="decimal" value={op.valorPagamento} onChange={(e) => op.setValorPagamento(e.target.value)} placeholder="0" /></label>
      <div className="hx-acoes">
        <button type="button" className="hx-laca" disabled={salvando} onClick={() => op.salvarPagamento(ev, 'parcial')}>{salvando ? 'Salvando...' : 'Registrar parcial'}</button>
        <button type="button" className="hx-liga" disabled={salvando} onClick={() => op.salvarPagamento(ev, 'total')}>Quitar total</button>
        <button type="button" className="hx-liga" disabled={salvando} onClick={() => { op.setPagamentoAbertoId(null); op.setValorPagamento(''); }}>Cancelar</button>
      </div>
    </div>
  );
}

function Compromisso({ ev, op, aberto, selecionando, grupo }) {
  const contrato = op.contractsByEventId.get(String(ev.id));
  const acoes = op.getQuickActions(ev, op.contractsByEventId);
  const gerando = op.gerandoContratoId === ev.id;
  const excluindo = op.excluindoEventoId === ev.id;
  const telefone = String(ev.whatsapp_phone || '').replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  const escala = op.scaleSummaryByEventId.get(String(ev.id)) || { totalMusicians: 0, confirmedMusicians: 0 };
  const faltaGente = faltaNaEquipe(op.scaleSummaryByEventId.get(String(ev.id)));
  const pedeAntesala = String(ev.antesala_request_status || '').trim().toLowerCase() === 'pending' && Boolean(ev.antesala_requested_by_client);
  const faltaContrato = op.isContratoPendente(ev, op.contractsByEventId);
  const faltaPagamento = op.isFinanceiroPendente(ev);
  const pendencias = [faltaContrato && 'contrato', faltaPagamento && 'pagamento'].filter(Boolean);
  const rascunho = acoes.canConfirm && tomDo(ev.status) === 'rascunho';
  // O que falta, em ordem: evento ainda a confirmar vem primeiro; depois, a mesma ordem do rótulo do resumo.
  const falta = [
    rascunho && ['confirmar', 'confirmar o evento'],
    faltaContrato && ['contrato', 'assinar o contrato'],
    faltaPagamento && acoes.canRegisterPayment && ['receber', Number(ev.open_amount) > 0 ? `receber ${op.formatMoney(ev.open_amount)}` : 'receber o pagamento'],
    faltaGente && ['escala', escala.totalMusicians ? `fechar a equipe (${escala.confirmedMusicians} de ${escala.totalMusicians} confirmados)` : 'montar a equipe'],
  ].filter(Boolean);
  // A tecla resolve a primeira pendência; a seguinte e "Abrir evento" vão ao lado; o resto fica em "Mais ações".
  const principal = falta[0]?.[0] || 'abrir';
  const naLinha = [...new Set([principal, falta[1]?.[0], 'abrir'].filter(Boolean))];
  const classe = (qual) => (qual === principal ? 'hx-tecla' : 'hx-liga');
  const tecla = {
    contrato: (qual) => <button key="contrato" type="button" className={classe(qual)} disabled={gerando} onClick={() => op.abrirContratoRapido(ev)}>{gerando ? 'Gerando...' : contrato?.link ? 'Abrir contrato' : 'Gerar contrato'}</button>,
    receber: (qual) => (acoes.canRegisterPayment ? <button key="receber" type="button" className={classe(qual)} aria-expanded={op.pagamentoAbertoId === ev.id} onClick={() => { op.setValorPagamento(''); op.setPagamentoAbertoId((atual) => (atual === ev.id ? null : ev.id)); }}>Receber</button> : null),
    escala: (qual) => <button key="escala" type="button" className={classe(qual)} onClick={() => op.abrirEscala(ev)}>Escala</button>,
    confirmar: (qual) => (acoes.canConfirm ? <button key="confirmar" type="button" className={classe(qual)} onClick={() => op.confirmarRapido(ev)}>Confirmar</button> : null),
    abrir: (qual) => <Link key="abrir" href={`/eventos/${ev.id}`} className={classe(qual)}>Abrir evento</Link>,
  };
  const numeros = [
    ['Acertado', op.formatMoney(ev.agreed_amount)], ['Quitado', op.formatMoney(ev.paid_amount)],
    ['Em aberto', op.formatMoney(ev.open_amount)], ['Lucro', op.formatMoney(ev.profit_amount)],
  ];

  return (
    <li className="hx-compromisso" data-tom={tomDo(ev.status)} data-destaque={op.guiaId === String(ev.id) || undefined}>
      {selecionando ? <input type="checkbox" checked={op.selectedEventIdsSet.has(String(ev.id))} onChange={(e) => op.toggleEventoSelecionado(ev.id, e.target.checked)} aria-label={`Selecionar ${ev.client_name || 'evento'}`} /> : null}
      <details name={grupo} open={aberto || undefined}>
        <summary>
          <time dateTime={ev.event_date || undefined}><b>{ev.event_date ? dia(String(ev.event_date).slice(0, 10)) : '–'}</b>{ev.event_date ? `${semana(String(ev.event_date).slice(0, 10))}, ${mes(String(ev.event_date).slice(0, 10))}` : 'sem data'}</time>
          <span className="min-w-0"><b>{ev.client_name || 'Sem nome'}</b><small>{[hora(ev.event_time), ev.location_name].filter(Boolean).join(', ') || 'Local a definir'}</small></span>
          <em data-falta={pendencias.length || faltaGente ? "" : undefined}>{pendencias.length === 2 ? '2 pendências' : pendencias[0] ? `Falta ${pendencias[0]}` : faltaGente || formatOperationalStatus(ev.status)}</em>
        </summary>
        <div className="hx-compromisso-corpo">
          {op.ultimoPagamentoAtualizadoId === ev.id ? <p role="status" className="hx-aviso">Pagamento atualizado.</p> : null}
          {pedeAntesala ? <p className="hx-aviso">O cliente pediu antessala: {ev.antesala_duration_minutes ? `${ev.antesala_duration_minutes} min` : 'duração não informada'}, acréscimo de {op.formatMoney(Number(ev.antesala_price_increment || 0))}. <Link href={`/eventos/${ev.id}`}>Decidir no evento</Link></p> : null}
          <p className="hx-sit hx-compromisso-falta" data-tom={falta.length ? 'amber' : 'emerald'}>{falta.length ? `Falta ${emLista(falta.map(([, texto]) => texto))}.` : 'Tudo certo para este show.'}</p>
          <div className="hx-acoes">{naLinha.map((qual) => tecla[qual](qual))}</div>
          {op.pagamentoAbertoId === ev.id ? <Pagamento ev={ev} op={op} /> : null}
          <dl className="hx-dados hx-dados-4">{numeros.map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}</dl>
          <details className="hx-mais">
            <summary><span className="hx-liga">Mais ações</span></summary>
            <div className="hx-acoes">
              {Object.keys(tecla).filter((qual) => !naLinha.includes(qual)).map((qual) => tecla[qual](qual))}
              {telefone ? <a className="hx-liga" href={`https://wa.me/55${telefone}`} target="_blank" rel="noreferrer">WhatsApp</a> : null}
              <button type="button" className="hx-liga" onClick={() => op.iniciarEdicao(ev)}>Editar</button>
              {contrato?.link ? <button type="button" className="hx-liga" onClick={() => op.copiarLinkContrato(ev)}>Copiar link do contrato</button> : null}
              <label className="hx-liga hx-mais-nota"><BandNotesButton eventId={ev.id} eventName={ev.client_name} eventDate={ev.event_date} eventTime={ev.event_time || ''} initialNotes={ev.band_notes || ''} initialUpdatedAt={ev.band_notes_updated_at || ''} initialUpdatedBy={ev.band_notes_updated_by || ''} canEdit workspaceId={ev.workspace_id || ''} dark={false} compact />Instruções da banda</label>
              <button type="button" className="hx-liga perigo" disabled={excluindo} onClick={() => op.solicitarExclusaoEvento(ev)}>{excluindo ? 'Excluindo...' : 'Excluir'}</button>
            </div>
          </details>
        </div>
      </details>
    </li>
  );
}

export default function FolhinhaAgenda({ eventos, filtrados, agrupados, resumo, resumoOperacao, filtros, selecao, op }) {
  const grupo = useId();
  const [diaVisto, setDiaVisto] = useState('');
  const [selecionando, setSelecionando] = useState(false);
  const [limite, setLimite] = useState(12);
  const { busca, setBusca, viewMode, setViewMode, monthFilter, onMes, sortMode, setSortMode, meses, VIEW_MODES, SORT_MODES, operacaoFiltro, setOperacaoFiltro } = filtros;
  const mesVisto = monthFilter !== 'all' ? monthFilter : chave(new Date());

  const recorte = useMemo(() => {
    const passa = {
      contrato: (ev) => op.isContratoPendente(ev, op.contractsByEventId),
      financeiro: (ev) => op.isFinanceiroPendente(ev),
      proximos: (ev) => op.isUpcomingEvent(ev.event_date, 7),
      rascunhos: (ev) => op.isRascunho(ev),
    }[operacaoFiltro] || (() => true);
    const noDia = (ev) => !diaVisto || String(ev.event_date || '').slice(0, 10) === diaVisto;
    const porAdicao = sortMode !== SORT_MODES[0];
    if (porAdicao) return { proximos: filtrados.filter((ev) => noDia(ev) && passa(ev)), realizados: [] };
    return { proximos: agrupados.proximos.filter((ev) => noDia(ev) && passa(ev)), realizados: agrupados.realizados.filter((ev) => noDia(ev) && passa(ev)) };
  }, [agrupados, filtrados, diaVisto, operacaoFiltro, op, sortMode, SORT_MODES]);
  const total = recorte.proximos.length + recorte.realizados.length;
  const chaves = [['todos', 'Todos', resumo.total], ['contrato', 'Contrato', resumoOperacao.contratos], ['financeiro', 'Receber', resumoOperacao.financeiros], ['proximos', '7 dias', resumoOperacao.proximos], ['rascunhos', 'Rascunho', resumoOperacao.rascunhos]];
  const visiveis = chaves.filter(([id, , conta]) => id === 'todos' || (Number(conta) !== 0 && !(id === 'proximos' && Number(conta) === Number(resumo.total))) || operacaoFiltro === id);
  // Sem centavos quando os três são redondos: sobra respiro entre os valores em 390 px.
  const balanco = [['Acertado', resumo.totalAcertadoFormatado], ['Em aberto', resumo.totalAbertoFormatado], ['Lucro previsto', resumo.totalLucroFormatado]];
  const redondo = balanco.every(([, valor]) => /,00$/.test(String(valor)));
  const linha = (ev) => <Compromisso key={ev.id} grupo={grupo} ev={ev} op={op} aberto={(Boolean(diaVisto) && total === 1) || op.guiaId === String(ev.id)} selecionando={selecionando} />;

  return (
    <div className="hx-agenda">
      <div className="hx-agenda-folha">
        <Folhinha equipes={op.scaleSummaryByEventId} eventos={eventos} mesVisto={mesVisto} diaVisto={diaVisto} onMes={(valor) => { setDiaVisto(''); setLimite(12); onMes(valor); }} onDia={setDiaVisto} />
        <dl className="hx-balanco" aria-label="Valores do recorte">
          {balanco.map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{redondo ? String(valor).slice(0, -3) : valor}</dd></div>)}
        </dl>
      </div>

      <div className="min-w-0">
        {visiveis.length > 1 ? (
          <div className="hx-chave" role="group" aria-label="O que mostrar">
            {visiveis.map(([id, nome, conta]) => <button key={id} type="button" aria-pressed={(operacaoFiltro || 'todos') === id} onClick={() => setOperacaoFiltro(id)}>{nome} <span>{conta}</span></button>)}
          </div>
        ) : <h2 className="hx-lista-titulo">Todos os eventos <span>{resumo.total}</span></h2>}
        {diaVisto ? <div className="hx-acoes mt-2"><button type="button" className="hx-liga" onClick={() => setDiaVisto('')}>Ver o mês inteiro</button></div> : null}

        {total === 0 ? (eventos.length === 0 ? (
          <SmartEmptyState icon="🎶" eyebrow="Agenda" title="Nenhum evento ainda" description="Crie seu primeiro evento para organizar data, local, formação, valores e a escala dos músicos em um só lugar." primaryHref="/eventos/novo" primaryLabel="Criar primeiro evento" secondaryHref="/pre-contratos" secondaryLabel="Enviar um pré-contrato" />
        ) : <p className="hx-vazio">Nada por aqui neste recorte. Troque o mês na folhinha ou o filtro acima.</p>) : (
          <>
            <ul className="hx-compromissos">{recorte.proximos.slice(0, limite).map(linha)}</ul>
            {recorte.proximos.length > limite ? <button type="button" className="hx-liga" onClick={() => setLimite(limite + 20)}>Mostrar mais {recorte.proximos.length - limite}</button> : null}
            {recorte.realizados.length ? (
              <details className="hx-indice" open={recorte.proximos.length === 0 || undefined}>
                <summary>Já realizados ({recorte.realizados.length})</summary>
                <ul className="hx-compromissos">{recorte.realizados.slice(0, limite + 20).map(linha)}</ul>
                {recorte.realizados.length > limite + 20 ? <button type="button" className="hx-liga" onClick={() => setLimite(limite + 40)}>Mostrar mais</button> : null}
              </details>
            ) : null}
          </>
        )}

        <details className="hx-indice">
          <summary>Buscar, filtrar e selecionar</summary>
          <div className="grid grid-cols-2 gap-3">
            <label className="hx-campo col-span-2">Buscar<input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Cliente, local ou formação" autoComplete="off" /></label>
            <label className="hx-campo">Período<select value={viewMode} onChange={(e) => { setDiaVisto(''); setViewMode(e.target.value); }}>{VIEW_MODES.map((modo) => <option key={modo}>{modo}</option>)}</select></label>
            <label className="hx-campo">Mês<select value={monthFilter} onChange={(e) => { setDiaVisto(''); onMes(e.target.value); }}><option value="all">Todos os meses</option>{monthFilter !== 'all' && !meses.some((item) => item.value === monthFilter) ? <option value={monthFilter}>{monthFilter}</option> : null}{meses.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
            <label className="hx-campo col-span-2">Ordem<select value={sortMode} onChange={(e) => setSortMode(e.target.value)}>{SORT_MODES.map((modo) => <option key={modo}>{modo}</option>)}</select></label>
          </div>
          <div className="hx-acoes mt-2">
            <button type="button" className="hx-liga" aria-pressed={selecionando} onClick={() => { if (selecionando) selecao.limpar(); setSelecionando(!selecionando); }}>{selecionando ? 'Concluir seleção' : 'Selecionar para excluir'}</button>
            {selecionando ? <button type="button" className="hx-liga" onClick={() => selecao.todos(!selecao.todosMarcados)}>{selecao.todosMarcados ? 'Desmarcar todos' : `Todos os ${filtrados.length} visíveis`}</button> : null}
          </div>
        </details>
      </div>
    </div>
  );
}
