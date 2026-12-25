'use client';

import Link from 'next/link';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { chaveDaSessao, criarCacheDeTela, geracaoDosDados } from '@/lib/cache-sessao';
import AdminShell from '@/components/admin/AdminShell';
import AdminSegmentTabs from '@/components/admin/AdminSegmentTabs';
import EquipeDoShow from '@/components/escalas/EquipeDoShow';
import Mesa from '@/components/instrumento/Mesa';
import Vagas from '@/components/instrumento/Vagas';
import useDialogo from '@/components/instrumento/useDialogo';
import { dia, hora, longo, mes, semana } from '@/components/instrumento/datas';
import { montarPainel, ocupadosNaData } from '@/lib/escalas/painel.mjs';
import { normalizeText } from '@/lib/templates-escala/templates-escala-match';
import DeleteConfirmModal from '@/components/ui/DeleteConfirmModal';
import BulkActionBar from '@/components/ui/BulkActionBar';
import { useAppToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmDialogProvider';
import { useMultiSelect } from '@/hooks/useMultiSelect';
import { useBulkDelete } from '@/hooks/useBulkDelete';

const VAZIO = {
  pendentes: 'Tudo em dia. Nenhum show precisa de ação na equipe.',
  confirmadas: 'Nenhuma equipe fechada ainda. Quando todos confirmarem, o show aparece aqui.',
  lista: 'Nenhum show futuro encontrado.',
};

class LimiteDeErro extends React.Component {
  constructor(props) {
    super(props);
    this.state = { falhou: false };
  }

  static getDerivedStateFromError() {
    return { falhou: true };
  }

  componentDidUpdate(antes) {
    if (antes.resetKey !== this.props.resetKey && this.state.falhou) this.setState({ falhou: false });
  }

  render() {
    if (this.state.falhou) return <div className="hx-aviso erro" role="alert">Não foi possível abrir esta escala agora. Feche e tente novamente.</div>;
    return this.props.children;
  }
}

function ShowEmFoco({ card, posicao, total, onAndar, onExcluir, onAbrir }) {
  const temEscala = card.totalMusicos > 0 || card.convites > 0;
  const [mais, setMais] = useState(false);
  return (
    <article className="hx-foco" aria-label={`Show em foco: ${card.clientName || 'evento'}`} data-event-id={card.eventId}>
      <div className="hx-foco-topo">
        <div className="hx-show-data" aria-hidden="true"><b>{dia(card.eventDate)}</b><span>{semana(card.eventDate)}, {mes(card.eventDate)}</span></div>
        <h2>{card.clientName || 'Evento'}</h2>
        <button type="button" className="hx-tecla hx-bt" onClick={() => onAbrir(card)} aria-label={`${card.situacao.acao}: ${card.clientName || 'show'}`}>{card.situacao.acao}</button>
        <div className="hx-foco-linha">
          <p><span className="sr-only">{longo(card.eventDate, card.daysToEvent)}, </span>{[hora(card.eventTime), card.locationName].filter(Boolean).join(', ') || 'Sem horário e local'}</p>
          <p className="hx-sit font-semibold" data-tom={card.situacao.tone}>{card.situacao.label}</p>
        </div>
      </div>
      <div className="hx-acoes hx-foco-barra">
        <Link className="hx-liga" href={`/eventos/${card.eventId}?tab=escala`}>Ver evento</Link>
        <div className="hx-foco-passo">
          <button type="button" className="hx-redondo" onClick={() => onAndar(-1)} disabled={posicao <= 0} aria-label="Show anterior"><ChevronLeft size={20} aria-hidden="true" /></button>
          <button type="button" className="hx-redondo" onClick={() => onAndar(1)} disabled={posicao >= total - 1} aria-label="Próximo show"><ChevronRight size={20} aria-hidden="true" /></button>
        </div>
      </div>
      {card.vagas.length ? <Vagas vagas={card.vagas} onEscolher={(funcao) => onAbrir(card, funcao)} /> : <p>{card.formation || 'Sem formação definida'}</p>}
      {temEscala ? (
        <div className="hx-acoes hx-foco-fim">
          <button type="button" className="hx-liga" aria-expanded={mais} onClick={() => setMais(!mais)}>Mais ações</button>
          {mais ? <button type="button" className="hx-liga perigo" onClick={() => onExcluir(card.eventId)} aria-label={`Excluir escala: ${card.clientName || 'show'}`}>Excluir escala</button> : null}
        </div>
      ) : null}
    </article>
  );
}


const cacheEscalas = criarCacheDeTela({ validadeMs: 30_000 });
// Painel calculado uma vez por leitura: ao voltar para a aba com a mesma leitura do cache, não recalcula (perfil 24/12).
const paineis = new WeakMap();
function painelDe(dados) {
  if (!dados || typeof dados !== 'object') return montarPainel(dados);
  if (!paineis.has(dados)) paineis.set(dados, montarPainel(dados));
  return paineis.get(dados);
}

export default function EscalasPage() {
  const toast = useAppToast();
  const { confirm } = useConfirm();
  const [aba, setAba] = useState('pendentes');
  const [busca, setBusca] = useState('');
  const [focoId, setFocoId] = useState(null);
  const [funcaoInicial, setFuncaoInicial] = useState('');
  const [selecionando, setSelecionando] = useState(false);
  // Volta à aba: a última leitura desta sessão aparece na hora; a revalidação é silenciosa.
  const [leituraAnterior] = useState(() => cacheEscalas.ler(chaveDaSessao('escalas')));
  const [carregando, setCarregando] = useState(!leituraAnterior);
  const [erro, setErro] = useState('');
  const [dados, setDados] = useState(() => leituraAnterior || { eventos: [], escalas: [], invites: [] });
  const [excluir, setExcluir] = useState({ open: false, eventId: null });
  const [abertoId, setAbertoId] = useState(null);
  const { selectedIds, selectedSet, clear, toggle, toggleAll } = useMultiSelect();
  const { loading: excluindo, run: runBulkDelete } = useBulkDelete();
  const lendo = useRef(false);
  const alterado = useRef(false);

  const carregar = useCallback(async ({ silencioso = false } = {}) => {
    if (lendo.current) return;
    try {
      lendo.current = true;
      const chave = chaveDaSessao('escalas');
      const temLeitura = Boolean(cacheEscalas.ler(chave));
      if (!silencioso && !temLeitura) setCarregando(true);
      setErro('');
      const inicio = geracaoDosDados();
      const proximo = await cacheEscalas.buscar(chave, async () => {
        const res = await fetch('/api/scales');
        const json = await res.json();
        if (!res.ok || !json?.ok) throw new Error(json?.message || 'Erro ao carregar escalas');
        return { eventos: json.eventos || [], escalas: json.escalas || [], invites: json.invites || [] };
      });
      cacheEscalas.gravar(chave, proximo, inicio);
      setDados(proximo);
    } catch (e) {
      console.error('Erro ao carregar painel de escalas:', e);
      setErro(`Não foi possível carregar o painel de escalas.${e?.message ? ` ${e.message}` : ''}`);
    } finally {
      lendo.current = false;
      setCarregando(false);
    }
  }, []);

  // Leitura recente (menos de 30 s) não vai à rede de novo ao voltar para a aba.
  useEffect(() => {
    if (cacheEscalas.fresco(chaveDaSessao('escalas'))) return;
    carregar({ silencioso: Boolean(leituraAnterior) });
  }, [carregar, leituraAnterior]);

  const painel = useMemo(() => painelDe(dados), [dados]);
  const termo = normalizeText(busca);
  const filtrados = useMemo(() => (termo
    ? painel.filter((card) => [card.clientName, card.locationName, card.formation, card.instruments, ...card.instrumentosEsperados, ...card.items.map((item) => item.musician?.name)].filter(Boolean).some((valor) => normalizeText(valor).includes(termo)))
    : painel), [painel, termo]);
  const pendentes = useMemo(() => filtrados.filter((card) => card.aberta), [filtrados]);
  const fechadas = useMemo(() => filtrados.filter((card) => !card.aberta), [filtrados]);
  const leitura = erro && !painel.length;
  const numero = (valor) => (leitura ? '–' : valor);
  const urgentes = painel.filter((card) => card.isUpcomingRisk).length;
  const semResposta = painel.reduce((soma, card) => soma + card.pendentes, 0);
  const recusas = painel.reduce((soma, card) => soma + card.recusados, 0);
  const abas = [
    { key: 'pendentes', label: `Resolver ${numero(pendentes.length)}` },
    { key: 'confirmadas', label: `Fechadas ${numero(fechadas.length)}` },
    { key: 'lista', label: `Todas ${numero(filtrados.length)}` },
  ];
  const visiveis = aba === 'confirmadas' ? fechadas : aba === 'lista' ? filtrados : pendentes;
  const posicao = Math.max(0, visiveis.findIndex((card) => String(card.eventId) === String(focoId)));
  const foco = visiveis[posicao] || null;

  // Convites e notificações chegam com ?event=: o show já entra em foco.
  useEffect(() => {
    const pedido = new URLSearchParams(window.location.search).get('event');
    if (pedido) { setAba('lista'); setFocoId(pedido); }
  }, []);

  const aberto = painel.find((card) => String(card.eventId) === String(abertoId)) || null;
  const ocupados = useMemo(() => ocupadosNaData(painel, abertoId), [painel, abertoId]);

  const podeSair = useCallback(async () => {
    if (!alterado.current) return true;
    return confirm({ title: 'Sair sem salvar?', description: 'As mudanças nesta equipe ainda não foram salvas.', confirmText: 'Sair sem salvar', cancelText: 'Continuar editando', tone: 'destructive' });
  }, [confirm]);

  const fechar = useCallback(async () => {
    if (!(await podeSair())) return;
    alterado.current = false;
    setAbertoId(null);
    carregar({ silencioso: true });
  }, [carregar, podeSair]);

  async function proxima() {
    if (!(await podeSair())) return;
    alterado.current = false;
    const lista = painel.filter((card) => card.aberta);
    const atual = lista.findIndex((card) => String(card.eventId) === String(abertoId));
    const seguinte = lista.slice(atual + 1).concat(lista.slice(0, Math.max(atual, 0))).find((card) => String(card.eventId) !== String(abertoId));
    if (!seguinte) {
      setAbertoId(null);
      carregar({ silencioso: true });
      toast.success('Todas as escalas pendentes foram revisadas.');
      return;
    }
    setFuncaoInicial('');
    setFocoId(seguinte.eventId);
    setAbertoId(seguinte.eventId);
    carregar({ silencioso: true });
  }

  const dialogo = useDialogo(Boolean(abertoId), fechar);
  const abrir = useCallback((card, funcao = '') => { alterado.current = false; setFuncaoInicial(funcao); setFocoId(card.eventId); setAbertoId(card.eventId); }, []);
  const anotar = useCallback((mudou) => { alterado.current = mudou; }, []);

  async function confirmarExclusao() {
    const ids = excluir.eventId ? [excluir.eventId] : selectedIds;
    try {
      const res = await runBulkDelete({
        endpoint: excluir.eventId ? '/api/scales/delete' : '/api/scales/delete-many',
        idsKey: 'eventIds',
        ids,
      });
      if (!res?.success || Number(res?.affected || 0) === 0) {
        toast.error(res?.message || res?.error || 'Nenhuma escala foi excluída.');
        return;
      }
      const apagadas = new Set((res.ids || []).map(String));
      setDados((antes) => ({
        eventos: antes.eventos,
        escalas: antes.escalas.filter((item) => !apagadas.has(String(item.event_id))),
        invites: antes.invites.filter((item) => !apagadas.has(String(item.event_id))),
      }));
      clear();
      setSelecionando(false);
      toast.success(res.message || `${res.affected} escala(s) excluída(s).`);
    } catch (e) {
      toast.error(e?.message || 'Erro ao excluir escalas.');
    } finally {
      setExcluir({ open: false, eventId: null });
    }
  }

  if (carregando) {
    return (
      <AdminShell pageTitle="Escalas" activeItem="escalas">
        <div className="space-y-4" role="status" aria-label="Carregando escalas"><div className="hx-skeleton h-52 rounded-[12px]" /><div className="hx-skeleton h-14 rounded-[12px]" /><div className="hx-skeleton h-80 rounded-[6px]" /></div>
      </AdminShell>
    );
  }

  const selecionaveis = filtrados.filter((card) => card.totalMusicos > 0 || card.convites > 0).map((card) => card.eventId);

  return (
    <AdminShell pageTitle="Escalas" activeItem="escalas">
      <div className="space-y-3 md:space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <div>
            <h1 className="hx-titulo hidden md:block">Escalas</h1>
            <p className="text-[17px] leading-snug text-slate-500 md:mt-1">
              {leitura ? 'Sem leitura agora.' : urgentes ? `${urgentes === 1 ? '1 show pede' : `${urgentes} shows pedem`} ação em 15 dias.` : 'Próximos 15 dias em dia.'}
              {!leitura && semResposta ? ` ${semResposta} sem resposta.` : ''}{!leitura && recusas ? ` ${recusas === 1 ? '1 recusa.' : `${recusas} recusas.`}` : ''}
            </p>
          </div>
          <nav aria-label="Atalhos de escalas" className="hidden gap-3 md:flex">
            <Link className="hx-liga" href="/convites">Convites por evento</Link>
            <Link className="hx-liga" href="/escalas/templates">Modelos</Link>
          </nav>
        </header>

        {erro ? <div className="hx-aviso erro flex flex-wrap items-center justify-between gap-3" role="alert"><span>{erro}</span><button type="button" className="hx-tecla hx-bt" onClick={() => carregar()}>Tentar de novo</button></div> : null}

        <div className="hx-sala">
          <div className="space-y-4">
            <AdminSegmentTabs discreto items={abas} active={aba} onChange={(chave) => { setAba(chave); setFocoId(null); }} resetScrollOnChange={false} />
            {visiveis.length ? <section aria-label="Mesa dos shows"><Mesa cards={visiveis} foco={foco?.eventId} onFoco={setFocoId} /></section> : null}
          </div>

          <div className="space-y-4">
            {foco
              ? <ShowEmFoco key={foco.eventId} card={foco} posicao={posicao} total={visiveis.length} onAndar={(n) => setFocoId(visiveis[posicao + n]?.eventId)} onExcluir={(eventId) => setExcluir({ open: true, eventId })} onAbrir={abrir} />
              : <div className="hx-foco"><p className="hx-vazio">{leitura ? 'A mesa volta assim que a leitura funcionar.' : termo ? 'Nada encontrado com essa busca.' : VAZIO[aba]}</p></div>}

            <details className="hx-indice" open={selecionando || undefined}>
              <summary>Buscar ou ver em lista</summary>
              <div className="flex items-end gap-3">
                <label className="hx-campo min-w-0 flex-1">Cliente, local, músico ou função
                  <input type="search" value={busca} onChange={(e) => { setBusca(e.target.value); setFocoId(null); }} autoComplete="off" />
                </label>
                {selecionaveis.length ? <button type="button" className="hx-liga" aria-pressed={selecionando} onClick={() => { if (selecionando) clear(); setSelecionando(!selecionando); }}>{selecionando ? 'Concluir' : 'Selecionar'}</button> : null}
              </div>
              {selecionando ? <button type="button" className="hx-liga" onClick={() => toggleAll(selecionaveis)}>{selecionaveis.every((id) => selectedSet.has(String(id))) ? 'Desmarcar todas' : `Selecionar as ${selecionaveis.length} escalas da busca`}</button> : null}
              <ul className="hx-pauta">
                {visiveis.map((card) => {
                  const conteudo = <><time>{dia(card.eventDate)} {mes(card.eventDate)}</time><b>{card.clientName || 'Evento'}</b><span className="hx-sit" data-tom={card.situacao.tone}>{card.confirmados}/{Math.max(card.vagas.length, card.totalMusicos)}</span></>;
                  const marcavel = card.totalMusicos > 0 || card.convites > 0;
                  return (
                    <li key={card.eventId}>
                      {selecionando
                        ? <label className={marcavel ? '' : 'opacity-60'}><input type="checkbox" disabled={!marcavel} checked={selectedSet.has(String(card.eventId))} onChange={() => toggle(card.eventId)} />{conteudo}</label>
                        : <button type="button" aria-pressed={card === foco} onClick={() => { setFocoId(card.eventId); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>{conteudo}</button>}
                    </li>
                  );
                })}
              </ul>
            </details>
            <div className="hx-acoes md:hidden"><Link className="hx-liga" href="/convites">Convites por evento</Link><Link className="hx-liga" href="/escalas/templates">Modelos</Link></div>
          </div>
        </div>
      </div>

      <BulkActionBar selectedCount={selectedIds.length} label="escalas" deleting={excluindo} onClear={clear} onDelete={() => setExcluir({ open: true, eventId: null })} />
      <DeleteConfirmModal
        open={excluir.open}
        loading={excluindo}
        title={excluir.eventId ? 'Excluir esta escala operacional?' : `Excluir ${selectedIds.length} escalas selecionadas?`}
        description="Serão removidos os vínculos operacionais da escala e convites relacionados."
        onCancel={() => setExcluir({ open: false, eventId: null })}
        onConfirm={confirmarExclusao}
      />

      {abertoId ? (
        <div className="hx-montagem" role="dialog" aria-modal="true" aria-labelledby="hx-montagem-titulo" ref={dialogo} tabIndex={-1}>
          <header>
            <div className="min-w-0 flex-1">
              <h2 id="hx-montagem-titulo" className="truncate">{aberto?.clientName || 'Equipe do show'}</h2>
              <p className="truncate">{aberto ? [longo(aberto.eventDate, aberto.daysToEvent), hora(aberto.eventTime), aberto.locationName].filter(Boolean).join(', ') : ''}</p>
            </div>
            {painel.filter((card) => card.aberta).length > 1 ? <button type="button" className="hx-laca hx-bt" onClick={proxima}><span className="sm:hidden">Próxima</span><span className="hidden sm:inline">Próxima pendente</span></button> : null}
            <button type="button" className="hx-redondo flex h-11 w-11 flex-none items-center justify-center" aria-label="Fechar" onClick={fechar}><X size={20} aria-hidden="true" /></button>
          </header>
          <div className="hx-montagem-corpo">
            <div className="mx-auto max-w-[1180px]">
              <LimiteDeErro resetKey={abertoId}><EquipeDoShow key={abertoId} eventId={abertoId} ocupados={ocupados} onMudanca={anotar} funcaoInicial={funcaoInicial} cabecalho={false} /></LimiteDeErro>
            </div>
          </div>
        </div>
      ) : null}
    </AdminShell>
  );
}
