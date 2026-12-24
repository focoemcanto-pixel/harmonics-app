'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import AdminShell from '@/components/admin/AdminShell';
import QuadroConvites from '@/components/convites/QuadroConvites';
import { EVENT_FILTERS, buildEventInviteGroups, getDaysUntilEvent, isWithinDays } from '@/lib/invites/event-invite-summary';
import DeleteConfirmModal from '@/components/ui/DeleteConfirmModal';
import BulkActionBar from '@/components/ui/BulkActionBar';
import { useMultiSelect } from '@/hooks/useMultiSelect';
import { useBulkDelete } from '@/hooks/useBulkDelete';
import { useAppToast } from '@/components/ui/ToastProvider';


function getResendInviteId(invite) {
  const rawInviteId = invite?.invite_id ?? invite?.id;

  if (rawInviteId === undefined || rawInviteId === null) {
    throw new Error('Convite ainda não sincronizado para envio.');
  }

  const inviteId = String(rawInviteId).trim();

  if (!inviteId) {
    throw new Error('Convite ainda não sincronizado para envio.');
  }

  if (/\s/.test(inviteId)) {
    throw new Error('ID do convite inválido.');
  }

  return inviteId;
}

function getApiErrorMessage(response, data) {
  const apiMessage = data?.error || data?.message || data?.cause;

  if (response?.status === 404 || /(?:convite|invite) não encontrado/i.test(String(apiMessage || ''))) {
    return 'Convite não encontrado';
  }

  return apiMessage || 'Não foi possível reenviar o convite.';
}

async function sendInviteRequest(inviteId) {
  const response = await fetch('/api/whatsapp/send-invite', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inviteId: String(inviteId).trim() }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(getApiErrorMessage(response, data));
  }

  return data;
}

export default function ConvitesPage() {
  const [convites, setConvites] = useState([]);
  const [events, setEvents] = useState([]);
  const [contacts, setContacts] = useState([]);

  const [carregando, setCarregando] = useState(true);
  const [feedback, setFeedback] = useState(null);
  const [busca, setBusca] = useState('');
  const [filtroEvento, setFiltroEvento] = useState('todos');
  const [selecionando, setSelecionando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const [deleteDialog, setDeleteDialog] = useState({ open: false, inviteId: null });
  const [sendingInviteIds, setSendingInviteIds] = useState([]);
  const [sendingEventIds, setSendingEventIds] = useState([]);

  const { selectedIds, selectedSet, clear, toggle, toggleAll } = useMultiSelect();
  const { loading: deleting, run: runBulkDelete } = useBulkDelete();
  const toast = useAppToast();

  async function carregarTudo() {
  const res = await fetch('/api/convites');
  const json = await res.json();

  if (!res.ok || !json?.ok) {
    throw new Error(json?.message || 'Erro ao carregar convites');
  }

  setConvites(json.convites || []);
  setEvents(json.events || []);
  setContacts(json.contacts || []);
}

  useEffect(() => {
    async function init() {
      try {
        setCarregando(true);
        await carregarTudo();
      } catch (error) {
        console.error('Erro ao carregar convites:', error);
        setFalhou(true);
        setFeedback({ type: 'error', title: 'Erro ao carregar módulo', message: 'Não foi possível carregar os convites agora.' });
      } finally {
        setCarregando(false);
      }
    }

    init();
  }, []);

  const { enrichedInvites: convitesEnriquecidos, groupedEvents: eventosAgrupados } = useMemo(
    () => buildEventInviteGroups({ invites: convites, events, contacts }),
    [convites, events, contacts]
  );

  const eventosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    return eventosAgrupados.filter((item) => {
      const matchBusca =
        !termo ||
        [item.event.client_name, item.event.location_name, item.event.event_type, item.event.formation, ...item.invites.map((invite) => invite.contact?.name), ...item.invites.map((invite) => invite.role)]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(termo));

      const matchFiltro =
        filtroEvento === 'todos' ||
        (filtroEvento === 'acao' && item.statusGeral.label !== 'Escala fechada') ||
        (filtroEvento === 'proximos7' && isWithinDays(item.event?.event_date, 7)) ||
        (filtroEvento === 'pendentes' && item.pendentes > 0) ||
        (filtroEvento === 'recusas' && item.recusados > 0) ||
        (filtroEvento === 'fechados' && item.statusGeral.label === 'Escala fechada');

      return matchBusca && matchFiltro;
    });
  }, [eventosAgrupados, busca, filtroEvento]);

  // O que ainda vai acontecer fica à vista; o que já passou fica guardado no fim.
  const pedeAcao = (item) => (item.pendentes || item.recusados ? 0 : 1);
  const proximos = eventosFiltrados
    .filter((item) => getDaysUntilEvent(item.event?.event_date) >= 0)
    .sort((a, b) => pedeAcao(a) - pedeAcao(b) || String(a.event?.event_date).localeCompare(String(b.event?.event_date)));
  const passados = eventosFiltrados.filter((item) => getDaysUntilEvent(item.event?.event_date) < 0);
  const futuros = eventosAgrupados.filter((item) => getDaysUntilEvent(item.event?.event_date) >= 0);
  const soma = (chave) => futuros.reduce((acc, item) => acc + item[chave], 0);
  const emRisco = futuros.filter((item) => item.emRisco).length;

  async function reenviarConvite(invite) {
    let inviteId = '';

    try {
      inviteId = getResendInviteId(invite);

      setSendingInviteIds((prev) => [...prev, inviteId]);
      await sendInviteRequest(inviteId);

      setFeedback({ type: 'success', title: 'Convite reenviado', message: 'Convite reenviado com sucesso para o músico.' });
    } catch (error) {
      const message = error?.message || 'Não foi possível reenviar o convite.';
      toast.error(message);
      setFeedback({ type: 'error', title: 'Falha no reenvio', message });
    } finally {
      if (inviteId) {
        setSendingInviteIds((prev) => prev.filter((item) => item !== inviteId));
      }
    }
  }

  async function reenviarPendentesDoEvento(group) {
    try {
      setSendingEventIds((prev) => [...prev, String(group.eventId)]);
      const pendentes = group.invites.filter((invite) => invite.statusKey === 'pendente' && invite.invite_id);
      const inviteIds = pendentes.map((invite) => getResendInviteId(invite));

      if (inviteIds.length === 0) {
        throw new Error('Nenhum convite pendente sincronizado para reenvio.');
      }

      await Promise.all(inviteIds.map((inviteId) => sendInviteRequest(inviteId)));

      setFeedback({
        type: 'success',
        title: 'Pendentes reenviados',
        message: `${inviteIds.length} convite(s) pendente(s) reenviado(s) para o evento.`,
      });
    } catch (error) {
      const message = error?.message || 'Não foi possível reenviar os pendentes.';
      toast.error(message);
      setFeedback({ type: 'error', title: 'Falha no reenvio em lote', message });
    } finally {
      setSendingEventIds((prev) => prev.filter((item) => item !== String(group.eventId)));
    }
  }

  async function deleteSelectedInvites(ids) {
    const res = await runBulkDelete({ endpoint: '/api/invites/delete-many', idsKey: 'inviteIds', ids });

    if (!res?.success) {
      setFeedback({ type: 'error', title: 'Erro ao excluir convites', message: res?.message || 'Erro na operação' });
      return;
    }

    const deletedIds = (res.ids || []).map((id) => String(id));
    setConvites((prev) => prev.filter((item) => !deletedIds.includes(String(item.id))));
    clear();
    setFeedback({ type: 'success', title: 'Convites excluídos', message: res.message || `${res.affected || 0} itens processados` });
  }

  if (carregando) {
    return (
      <AdminShell pageTitle="Convites" activeItem="convites">
        <div className="space-y-4" role="status" aria-label="Carregando convites"><div className="hx-skeleton h-12 rounded-[10px]" /><div className="hx-skeleton h-96 rounded-[12px]" /></div>
      </AdminShell>
    );
  }

  const quadro = {
    selecionando,
    selecionados: selectedSet,
    enviandoConvites: sendingInviteIds,
    enviandoEventos: sendingEventIds,
    onSelecionar: toggle,
    onReenviar: reenviarConvite,
    onReenviarPendentes: reenviarPendentesDoEvento,
    onRemover: (inviteId) => setDeleteDialog({ open: true, inviteId }),
  };

  return (
    <AdminShell pageTitle="Convites" activeItem="convites">
      <div className="mx-auto max-w-[920px] space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <div>
            <h1 className="hx-titulo hidden md:block">Convites</h1>
            <p className="text-[17px] leading-snug text-slate-500">
              {falhou ? 'Sem leitura agora.' : soma('pendentes') ? `${soma('pendentes')} sem resposta nos próximos shows.` : 'Todos os convites dos próximos shows foram respondidos.'}
              {!falhou && soma('recusados') ? ` ${soma('recusados') === 1 ? '1 recusa pede' : `${soma('recusados')} recusas pedem`} substituição.` : ''}
              {!falhou && emRisco ? ` ${emRisco === 1 ? '1 show em risco.' : `${emRisco} shows em risco.`}` : ''}
            </p>
          </div>
          <Link className="hx-liga" href="/escalas">Voltar para Escalas</Link>
        </header>

        {feedback ? (
          <div className={`hx-aviso flex items-center justify-between gap-3 ${feedback.type === 'error' ? 'erro' : ''}`} role={feedback.type === 'error' ? 'alert' : 'status'}>
            <span>{feedback.message}</span><button type="button" className="min-h-11 flex-none px-2 font-semibold underline" onClick={() => setFeedback(null)}>Fechar</button>
          </div>
        ) : null}

        <details className="hx-busca" open={Boolean(busca) || undefined}><summary>Buscar e filtrar</summary><div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 md:grid-cols-[2fr_1fr]">
          <label className="hx-campo">Buscar<input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Show ou músico" autoComplete="off" /></label>
          <label className="hx-campo">Mostrar
            <select value={filtroEvento} onChange={(e) => setFiltroEvento(e.target.value)}>{EVENT_FILTERS.map((filtro) => <option key={filtro.key} value={filtro.key}>{filtro.label}</option>)}</select>
          </label>
        </div></details>

        {proximos.length ? [['Resolver', proximos.filter((item) => !pedeAcao(item))], ['Completos', proximos.filter(pedeAcao)]].map(([titulo, grupos]) => (grupos.length ? (
          <section key={titulo} aria-label={titulo}>
            <h2 className="hx-quadro-titulo">{titulo} <span>{grupos.length}</span></h2>
            <QuadroConvites grupos={grupos} {...quadro} />
          </section>
        ) : null)) : <QuadroConvites grupos={[]} vazio={falhou ? 'O quadro volta assim que a leitura funcionar.' : 'Nenhum show futuro com esse filtro.'} {...quadro} />}

        {passados.length ? (
          <details className="hx-indice" open={(busca.trim() && !proximos.length) || undefined}>
            <summary>Shows que já passaram ({passados.length})</summary>
            <QuadroConvites grupos={passados} {...quadro} />
          </details>
        ) : null}

        {convitesEnriquecidos.length > 0 ? (
          <div className="hx-acoes">
            <button type="button" className="hx-liga" aria-pressed={selecionando} onClick={() => { if (selecionando) clear(); setSelecionando(!selecionando); }}>{selecionando ? 'Concluir seleção' : 'Selecionar para excluir'}</button>
            {selecionando ? <button type="button" className="hx-liga" onClick={() => toggleAll(convitesEnriquecidos.map((item) => item.id))}>Todos os convites carregados</button> : null}
          </div>
        ) : null}
      </div>

      <BulkActionBar
        selectedCount={selectedIds.length}
        label="convites"
        deleting={deleting}
        onClear={clear}
        onDelete={() => setDeleteDialog({ open: true, inviteId: null })}
      />

      <DeleteConfirmModal
        open={deleteDialog.open}
        loading={deleting}
        title={deleteDialog.inviteId ? 'Excluir este convite selecionado?' : `Excluir ${selectedIds.length} convites selecionados?`}
        description="Somente os convites escolhidos serão removidos."
        onCancel={() => setDeleteDialog({ open: false, inviteId: null })}
        onConfirm={() =>
          deleteSelectedInvites(deleteDialog.inviteId ? [deleteDialog.inviteId] : selectedIds).finally(() =>
            setDeleteDialog({ open: false, inviteId: null })
          )
        }
      />
    </AdminShell>
  );
}
