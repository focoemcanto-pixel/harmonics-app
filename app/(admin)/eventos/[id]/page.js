'use client';
import EventServices from '@/components/contracts/EventServices';
import ContractRevisionPanel from '@/components/contracts/ContractRevisionPanel';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useState, useTransition } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import AdminShell from '@/components/admin/AdminShell';
import AdminSegmentTabs from '@/components/admin/AdminSegmentTabs';
import { dia, hora, longo, mes } from '@/components/instrumento/datas';
import ContractSignedPdfButton from '@/components/contracts/ContractSignedPdfButton';
import { useAppToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmDialogProvider';

function EscalaTabSkeleton() {
  return (
    <section className="space-y-4 rounded-[24px] border border-[#e4e7ec] bg-white p-4 text-[#64748b] md:p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="h-3 w-24 animate-pulse rounded-full bg-slate-200" />
          <div className="mt-2 h-5 w-44 animate-pulse rounded-full bg-slate-100" />
        </div>
        <div className="h-9 w-24 animate-pulse rounded-xl bg-slate-100" />
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="h-28 animate-pulse rounded-2xl bg-slate-100" />
        ))}
      </div>
      <p className="text-center text-sm font-semibold">Carregando escala...</p>
    </section>
  );
}

const EquipeDoShow = dynamic(() => import('@/components/escalas/EquipeDoShow'), {
  ssr: false,
  loading: () => <EscalaTabSkeleton />,
});

function formatDateBR(value) {
  if (!value) return '-';
  const [y, m, d] = String(value).split('-');
  if (!y || !m || !d) return value;
  return `${d}/${m}/${y}`;
}

function formatMoney(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value || 0));
}

function normalizeTabParam(tab) {
  const value = String(tab || '').trim().toLowerCase();
  if (value === 'detalhes' || value === 'financeiro' || value === 'escala') return value;
  return 'resumo';
}

function resolvePaymentStatusFromTotals({ agreedAmount, paidAmount }) {
  const agreed = Number(agreedAmount || 0);
  const paid = Number(paidAmount || 0);
  const open = Math.max(0, agreed - paid);

  if (open <= 0) return 'Pago';
  if (paid > 0) return 'Parcial';
  return 'Pendente';
}

function normalizeAntesalaStatus(status) {
  const value = String(status || '').trim().toLowerCase();
  if (value === 'pending_admin_validation') return 'pending';
  if (value === 'included') return 'approved';
  if (value === 'approved' || value === 'rejected' || value === 'pending') return value;
  return '';
}

function getAntesalaStatusLabel(status) {
  const normalized = normalizeAntesalaStatus(status);
  if (normalized === 'pending') return 'Solicitada • aguardando confirmação';
  if (normalized === 'approved') return 'Aprovada';
  if (normalized === 'rejected') return 'Rejeitada';
  return 'Aguardando validação';
}

function getRepertoireStatusLabel(status) {
  const value = String(status || '').trim().toLowerCase();
  if (!value || value === 'pending') return 'Aguardando envio';
  if (value === 'in_review') return 'Em revisão';
  if (value === 'approved') return 'Aprovado';
  if (value === 'rejected') return 'Precisa de ajustes';
  return 'Aguardando envio';
}

function formatTeamSummary(team) {
  const total = Number(team?.total || 0);
  const confirmed = Number(team?.confirmed || 0);
  const pending = Math.max(0, total - confirmed);
  const recusas = Number(team?.declined || 0);
  return { total, confirmed, pending, recusas };
}

const URGENCIA = { falta: 0, espera: 1, neutro: 2, ok: 3 };

function Registro({ estado, titulo, valor, detalhe, children, aberto, onAlternar }) {
  const miolo = <><i data-estado={estado} aria-hidden="true" /><span><b>{titulo}</b><small>{detalhe}</small></span><strong data-dado={/\d/.test(String(valor)) || undefined}>{valor}</strong><s aria-hidden="true">›</s></>;
  if (!children) return <li data-estado={estado}>{typeof onAlternar === 'function' ? <button type="button" onClick={onAlternar}>{miolo}</button> : <div>{miolo}</div>}</li>;
  return (
    <li data-estado={estado}>
      <button type="button" aria-expanded={Boolean(aberto)} onClick={onAlternar}>{miolo}</button>
      <div hidden={!aberto} className="hx-registro-corpo">{children}</div>
    </li>
  );
}

function Dado({ label, value, full = false }) {
  if (!value) return null;
  return <div className={full ? 'col-span-full' : ''}><dt>{label}</dt><dd>{value}</dd></div>;
}

function EventoDetalheSkeleton({ message = 'Carregando evento...' }) {
  return (
    <section className="space-y-4 rounded-[24px] border border-[#e4e7ec] bg-white p-5 text-[#64748b]">
      <div className="h-4 w-44 animate-pulse rounded-full bg-slate-200" />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="h-24 animate-pulse rounded-2xl bg-slate-100" />
        ))}
      </div>
      <p className="text-center text-sm font-semibold">{message}</p>
    </section>
  );
}

function TabPanel({ active, children, className = '' }) {
  return (
    <section aria-hidden={!active} className={`${active ? 'block animate-[fadeIn_160ms_ease-out]' : 'hidden'} ${className}`}>
      {children}
    </section>
  );
}

export default function EventoDetalhePage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const eventId = typeof params?.id === 'string' ? params.id : '';

  const [evento, setEvento] = useState(null);
  const [erro, setErro] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [excluindo, setExcluindo] = useState(false);
  const [processandoAntesala, setProcessandoAntesala] = useState('');
  const [repertoireStatus, setRepertoireStatus] = useState('');
  const [teamMetrics, setTeamMetrics] = useState({ total: 0, confirmed: 0 });
  const [externalContract, setExternalContract] = useState(null);
  const [uploadingExternalContract, setUploadingExternalContract] = useState(false);
  const [activeTab, setActiveTab] = useState(() => normalizeTabParam(searchParams?.get('tab')));
  const [registro, setRegistro] = useState('');
  const alternar = (chave) => setRegistro((atual) => (atual === chave ? '' : chave));
  const [isPendingTab, startTabTransition] = useTransition();

  const toast = useAppToast();
  const { confirm } = useConfirm() || {};

  const tabParam = searchParams?.get('tab') || '';

  useEffect(() => {
    const nextTab = normalizeTabParam(tabParam);
    setActiveTab((current) => (current === nextTab ? current : nextTab));
  }, [tabParam]);

  useEffect(() => {
    if (!eventId) {
      setEvento(null);
      setErro('Evento inválido.');
      setCarregando(false);
      return;
    }

    let cancelled = false;

    async function carregarEvento() {
      setCarregando(true);
      setErro('');

      try {
        const [eventResp, teamResp, contractResp, repertoireResp] = await Promise.all([
          supabase.from('events').select('*').eq('id', eventId).single(),
          supabase.from('event_musicians').select('id, status').eq('event_id', eventId),
          supabase
            .from('contracts')
            .select('id, precontract_id, status, signed_at, pdf_url, public_token, raw_payload')
            .eq('event_id', eventId)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase.from('repertoire_config').select('status').eq('event_id', eventId).maybeSingle(),
        ]);

        if (cancelled) return;
        if (eventResp.error) throw eventResp.error;
        if (teamResp.error) throw teamResp.error;
        if (contractResp.error) throw contractResp.error;
        if (repertoireResp.error) throw repertoireResp.error;

        const musicians = Array.isArray(teamResp.data) ? teamResp.data : [];
        setEvento(eventResp.data || null);
        setExternalContract(contractResp.data || null);
        setRepertoireStatus(String(repertoireResp?.data?.status || ''));
        setTeamMetrics({
          total: musicians.length,
          confirmed: musicians.filter((item) => String(item?.status || '').toLowerCase() === 'confirmed').length,
          declined: musicians.filter((item) => ['declined', 'recusado', 'rejected'].includes(String(item?.status || '').toLowerCase())).length,
        });
      } catch (error) {
        console.error('Erro ao carregar detalhe do evento:', error);
        if (!cancelled) {
          setEvento(null);
          setErro(error?.message || 'Não foi possível carregar o evento.');
          toast.error('Não foi possível carregar o evento. Tente novamente.');
        }
      } finally {
        if (!cancelled) setCarregando(false);
      }
    }

    carregarEvento();

    return () => {
      cancelled = true;
    };
  }, [eventId, toast]);

  const backHref = useMemo(() => {
    const params = new URLSearchParams();
    const status = searchParams.get('status');
    const data = searchParams.get('data');
    const busca = searchParams.get('busca');
    const ordem = searchParams.get('ordem');

    if (status) params.set('status', status);
    if (data) params.set('data', data);
    if (busca) params.set('busca', busca);
    if (ordem) params.set('ordem', ordem);

    const query = params.toString();
    return query ? `/eventos?${query}` : '/eventos';
  }, [searchParams]);

  const teamSummary = useMemo(() => formatTeamSummary(teamMetrics), [teamMetrics]);

  const resumoFinanceiro = useMemo(() => {
    if (!evento) return null;
    return {
      agreed: Number(evento.agreed_amount || 0),
      paid: Number(evento.paid_amount || 0),
      open: Number(evento.open_amount || 0),
      profit: Number(evento.profit_amount || 0),
    };
  }, [evento]);

  const attentionItems = useMemo(() => {
    if (!evento) return [];
    const items = [];
    if (teamSummary.total === 0) items.push('Definir escala');
    if (String(repertoireStatus || '').toLowerCase() !== 'approved') items.push('Cliente ainda não enviou repertório');
    if (Number(evento?.open_amount || 0) > 0) items.push('Pagamento pendente');
    return items;
  }, [evento, repertoireStatus, teamSummary.total]);

  const suggestionTitle = useMemo(() => {
    if (!evento) return '-';
    const formation = String(evento.formation || '').trim();
    const instruments = String(evento.instruments || '').trim();
    if (formation && instruments) return `${formation} — ${instruments}`;
    if (formation) return formation;
    if (instruments) return instruments;
    return 'Defina a formação ideal';
  }, [evento]);

  const otherOptions = useMemo(() => {
    const formation = String(evento?.formation || '').trim().toLowerCase();
    if (formation.includes('duo')) return ['Trio — formação mais completa', 'Quarteto — experiência mais rica'];
    if (formation.includes('trio')) return ['Duo — opção mais enxuta', 'Quarteto — experiência mais rica'];
    if (formation.includes('quarteto')) return ['Trio — formação mais objetiva', 'Duo — opção mais enxuta'];
    return ['Trio — formação mais completa', 'Quarteto — experiência mais rica'];
  }, [evento?.formation]);

  function handleTabChange(nextTab) {
    startTabTransition(() => setActiveTab(nextTab));
  }

  async function excluirEvento() {
    if (!evento?.id) return;

    const confirmedByDialog = await confirm?.({
      title: 'Excluir evento',
      description: 'Essa ação remove o evento permanentemente.',
      confirmText: 'Excluir evento',
      cancelText: 'Cancelar',
      tone: 'destructive',
    });
    const confirmed = typeof confirmedByDialog === 'boolean'
      ? confirmedByDialog
      : window.confirm('Tem certeza que deseja excluir este evento? Essa ação é definitiva.');
    if (!confirmed) return;

    try {
      setExcluindo(true);
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      const response = await fetch(`/api/events/${evento.id}`, {
        method: 'DELETE',
        headers: {
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.ok) throw new Error(payload?.error || 'Erro ao excluir evento.');
      toast.success('Evento excluído com sucesso.');
      router.push('/eventos');
    } catch (error) {
      console.error('Erro ao excluir evento:', error);
      toast.error('Erro ao excluir evento.');
    } finally {
      setExcluindo(false);
    }
  }

  async function responderSolicitacaoAntesala(nextStatus) {
    if (!evento?.id || (nextStatus !== 'approved' && nextStatus !== 'rejected')) return;

    try {
      setProcessandoAntesala(nextStatus);
      if(nextStatus==='approved'){
        toast.error('Inclua a antessala nos serviços do pré-contrato ou na revisão contratual. A assinatura libera o repertório.');
        return;
      }
      const payload={
        antesala_request_status:'rejected',
        antesala_requested_by_client:false,
      };
      const { data, error } = await supabase
        .from('events')
        .update(payload)
        .eq('id', evento.id)
        .select('*')
        .single();

      if (error) throw error;
      setEvento(data || null);
    } catch (error) {
      console.error('Erro ao responder solicitação de antesala:', error);
      toast.error('Não foi possível atualizar a solicitação de antesala.');
    } finally {
      setProcessandoAntesala('');
    }
  }

  async function handleUploadExternalContract(file, shouldReplace = false) {
    if (!evento?.id || !file) return;
    try {
      setUploadingExternalContract(true);
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;
      const form = new FormData();
      form.append('file', file);
      if (shouldReplace) form.append('replace', 'true');

      const response = await fetch(`/api/events/${evento.id}/external-contract`, {
        method: 'POST',
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
        body: form,
      });
      const payload = await response.json();
      if (!response.ok || !payload?.ok) throw new Error(payload?.error || 'Falha ao anexar contrato externo.');
      setExternalContract(payload.contract || null);
      toast.success('Contrato externo anexado com sucesso.');
    } catch (error) {
      toast.error(error?.message || 'Não foi possível anexar o contrato externo.');
    } finally {
      setUploadingExternalContract(false);
    }
  }

  const tabs = [
    { key: 'resumo', label: 'Resumo' },
    { key: 'detalhes', label: 'Detalhes' },
    { key: 'financeiro', label: 'Financeiro' },
    { key: 'escala', label: 'Escala' },
  ];

  return (
    <AdminShell pageTitle="Detalhe do evento" activeItem="eventos">
      <div className="mx-auto max-w-[1080px] space-y-5">
        <header className="hx-cartaz">
          <div className="hx-cartaz-data" aria-hidden="true"><b>{dia(evento?.event_date)}</b><span>{mes(evento?.event_date)}</span></div>
          <div className="min-w-0">
            <h1>{evento?.client_name || (carregando ? 'Carregando…' : 'Evento não encontrado')}</h1>
            <p>{evento ? [longo(evento.event_date), hora(evento.event_time)].filter(Boolean).join(', ') : ''}</p>
            <p>{evento?.location_name || ''}</p>
          </div>
          <div className="hx-cartaz-acoes">
            <Link href={backHref} className="hx-liga" aria-label="Voltar">‹ Voltar</Link>
            {evento?.id ? <Link href={`/eventos?edit=${evento.id}`} className="hx-tecla hx-bt">Editar</Link> : null}
            {evento?.id ? <button type="button" onClick={excluirEvento} disabled={excluindo} className="hx-liga perigo ml-auto disabled:opacity-60">{excluindo ? 'Excluindo…' : 'Excluir'}</button> : null}
          </div>
        </header>

        <AdminSegmentTabs items={tabs} active={activeTab} onChange={handleTabChange} />

        {isPendingTab ? <p className="-mt-2 text-xs font-bold text-violet-600">Abrindo aba...</p> : null}

        {carregando ? (
          <EventoDetalheSkeleton />
        ) : erro ? (
          <section className="rounded-[24px] border border-red-200 bg-red-50 p-6 text-center text-red-700">
            <p className="font-bold">Não foi possível carregar o evento.</p>
            <p className="mt-2 text-sm">{erro}</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-xl bg-red-600 px-4 py-2 text-sm font-bold text-white">
              Tentar novamente
            </button>
          </section>
        ) : !evento ? (
          <section className="rounded-[24px] border border-[#e4e7ec] bg-white p-6 text-center text-[#64748b]">Evento não encontrado.</section>
        ) : (
          <>
            <TabPanel active={activeTab === 'resumo'} className="space-y-4">
              {evento?.antesala_requested_by_client ? (
                <section className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4">
                  <p className="text-sm font-semibold text-amber-700">
                    Solicitação do cliente: {getAntesalaStatusLabel(evento?.antesala_request_status)}
                  </p>
                  {normalizeAntesalaStatus(evento?.antesala_request_status) === 'pending' ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button type="button" onClick={() => { if(externalContract?.precontract_id && externalContract?.status==='signed'){setRegistro('contrato');window.setTimeout(()=>document.getElementById('contract-revision-area')?.scrollIntoView({behavior:'smooth'}),60);toast.info?.('Adicione a antessala em Revisar contrato.');}else router.push('/pre-contratos'); }} disabled={processandoAntesala !== ''} className="rounded-xl bg-emerald-600 px-3 py-2 text-xs font-black text-white disabled:opacity-60">
                        Formalizar antessala
                      </button>
                      <button type="button" onClick={() => responderSolicitacaoAntesala('rejected')} disabled={processandoAntesala !== ''} className="rounded-xl border border-red-300 bg-white px-3 py-2 text-xs font-black text-red-700 disabled:opacity-60">
                        {processandoAntesala === 'rejected' ? 'Recusando...' : 'Recusar e seguir sem antessala'}
                      </button>
                    </div>
                  ) : null}
                </section>
              ) : null}
              <div className="hx-ficha">
                <p className="hx-ficha-frase">{attentionItems.length || teamSummary.pending ? 'Falta para o show ficar pronto' : 'Tudo certo para este show.'}</p>
                <ul className="hx-registros">
                  {[
                    [teamSummary.total === 0 || teamSummary.recusas ? 'falta' : teamSummary.pending ? 'espera' : 'ok', (
                  <Registro key="equipe" estado={teamSummary.total === 0 || teamSummary.recusas ? 'falta' : teamSummary.pending ? 'espera' : 'ok'} titulo="Equipe" detalhe={teamSummary.total === 0 ? 'Definir escala' : teamSummary.recusas ? `${teamSummary.recusas} ${teamSummary.recusas === 1 ? 'recusou' : 'recusaram'}, falta substituir` : teamSummary.pending ? `${teamSummary.pending} sem confirmar` : 'Todos confirmaram'} valor={teamSummary.total ? `${teamSummary.confirmed}/${teamSummary.total}` : 'Montar'} onAlternar={() => handleTabChange('escala')} />
                    )],
                    [resumoFinanceiro?.open > 0 ? 'espera' : 'ok', (
                  <Registro key="pagamento" estado={resumoFinanceiro?.open > 0 ? 'espera' : 'ok'} titulo="Pagamento" detalhe={resumoFinanceiro?.open > 0 ? 'Falta receber' : 'Quitado'} valor={formatMoney(resumoFinanceiro?.open > 0 ? resumoFinanceiro.open : resumoFinanceiro?.paid)} onAlternar={() => handleTabChange('financeiro')} />
                    )],
                    [String(repertoireStatus).toLowerCase() === 'approved' ? 'ok' : 'espera', (
                  <Registro key="repertorio" estado={String(repertoireStatus).toLowerCase() === 'approved' ? 'ok' : 'espera'} titulo="Repertório" detalhe={getRepertoireStatusLabel(repertoireStatus)} valor="Ver" aberto={registro === 'repertorio'} onAlternar={() => alternar('repertorio')}>
                    <Link href="/repertorios" className="hx-liga">Abrir repertórios</Link>
                  </Registro>
                    )],
                    [externalContract?.id ? 'ok' : 'neutro', (
                  <Registro key="contrato" estado={externalContract?.id ? 'ok' : 'neutro'} titulo="Contrato" detalhe={externalContract?.id ? 'Anexado' : 'Sem contrato externo'} valor={externalContract?.id ? 'Abrir' : 'Anexar'} aberto={registro === 'contrato'} onAlternar={() => alternar('contrato')}>
                    <div className="space-y-3">
                {externalContract?.pdf_url ? (
                  <ContractSignedPdfButton
                    contractId={externalContract.id}
                    hasPdf={!!externalContract.pdf_url}
                    className="text-xs font-semibold text-blue-700 underline"
                    onError={(error) => toast.error(error?.message || 'Não foi possível abrir o PDF anexado.')}
                  >
                    Abrir PDF anexado
                  </ContractSignedPdfButton>
                ) : null}
                {externalContract?.public_token ? (
                  <div className="flex flex-wrap gap-2">
                    <a href={`/cliente/${externalContract.public_token}`} target="_blank" rel="noreferrer" className="rounded-xl border border-[#e4e7ec] bg-white px-3 py-2 text-xs font-bold text-slate-900">Abrir painel do cliente</a>
                    <button type="button" className="rounded-xl border border-[#e4e7ec] bg-white px-3 py-2 text-xs font-bold text-slate-900" onClick={async () => { await navigator.clipboard.writeText(`${window.location.origin}/cliente/${externalContract.public_token}`); toast.success('Link do painel copiado.'); }}>
                      Copiar link do painel do cliente
                    </button>
                  </div>
                ) : null}
                <label className="inline-flex cursor-pointer rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white">
                  {uploadingExternalContract ? 'Enviando...' : externalContract?.id ? 'Substituir PDF externo' : 'Anexar contrato externo'}
                  <input type="file" accept="application/pdf" className="hidden" disabled={uploadingExternalContract} onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const shouldReplace = !!externalContract?.id;
                    if (shouldReplace && !window.confirm('Já existe contrato assinado. Confirmar substituição do PDF?')) return;
                    await handleUploadExternalContract(file, shouldReplace);
                    e.target.value = '';
                  }} />
                </label>
                      {externalContract?.precontract_id && externalContract?.id && externalContract?.status === 'signed' ? <div id="contract-revision-area"><ContractRevisionPanel contractId={externalContract.id} /></div> : null}
                    </div>
                  </Registro>
                    )],
                  ].sort(([a], [b]) => URGENCIA[a] - URGENCIA[b]).map(([, item]) => item)}
                </ul>
              </div>
            </TabPanel>

            <TabPanel active={activeTab === 'detalhes'} className="space-y-5">
              <dl className="hx-dados">
                <Dado label="Tipo" value={evento.event_type} />
                <Dado label="Contato" value={evento.whatsapp_name} />
                <Dado label="WhatsApp" value={evento.whatsapp_phone} />
                <Dado label="Formação" value={evento.formation} />
                <Dado label="Horário" value={String(evento.event_time || '').slice(0, 5)} />
                <Dado label="Data" value={formatDateBR(evento.event_date)} />
                <Dado label="Cliente" value={evento.client_name} />
                <Dado label="Local" value={evento.location_name} full />
                <Dado label="Receptivo" value={evento.reception_hours ? `${evento.reception_hours}h` : 'Não'} />
                <Dado label="Antessala" value={evento.has_antesala ? (evento.antesala_duration_minutes ? `${evento.antesala_duration_minutes} min` : 'Incluída') : evento.antesala_requested_by_client ? 'Solicitada' : 'Não'} />
                <Dado label="Som" value={evento.has_sound ? 'Sim' : 'Não'} />
                <Dado label="Instrumentos" value={evento.instruments} full />
                <Dado label="Observações" value={evento.observations} full />
              </dl>
              <div className="hx-ficha">
                <ul className="hx-registros hx-registros-nota">
                  <Registro estado="neutro" titulo="Formação" detalhe={suggestionTitle} valor="Opções" aberto={registro === 'formacao'} onAlternar={() => alternar('formacao')}>
                    <p>Outras opções: {otherOptions.join('; ')}.</p>
                    <button type="button" onClick={() => handleTabChange('escala')} className="hx-liga">Ajustar escala</button>
                  </Registro>
                </ul>
              </div>
              <EventServices eventId={evento.id} />
            </TabPanel>

            <TabPanel active={activeTab === 'financeiro'} className="space-y-4">
              <div className="hx-visor" role="group" aria-label="Dinheiro deste show">
                <span>{resumoFinanceiro?.open > 0 ? 'Falta receber' : 'Quitado'}</span>
                <strong>{formatMoney(resumoFinanceiro?.open > 0 ? resumoFinanceiro.open : resumoFinanceiro?.paid)}</strong>
                <div className="hx-barra" aria-hidden="true"><i style={{ width: `${resumoFinanceiro?.agreed > 0 ? Math.min(100, (resumoFinanceiro.paid / resumoFinanceiro.agreed) * 100) : 0}%` }} /></div>
                <dl><div><dt>Acertado</dt><dd>{formatMoney(resumoFinanceiro?.agreed)}</dd></div><div><dt>Recebido</dt><dd>{formatMoney(resumoFinanceiro?.paid)}</dd></div><div><dt>Lucro estimado</dt><dd>{formatMoney(resumoFinanceiro?.profit)}</dd></div></dl>
              </div>
              <Link href="/pagamentos" className="hx-liga">Abrir pagamentos</Link>
            </TabPanel>

            <TabPanel active={activeTab === 'escala'} className="space-y-4">
              <div id="escala-section" />
              <EquipeDoShow eventId={evento.id} cabecalho={false} />
            </TabPanel>
          </>
        )}
      </div>
    </AdminShell>
  );
}
