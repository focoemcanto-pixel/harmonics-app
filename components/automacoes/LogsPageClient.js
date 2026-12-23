'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import AutomationBackLink from '@/components/automacoes/AutomationBackLink';
import { invalidateCache } from '@/lib/client/light-cache';
import { useConfirm } from '@/hooks/useConfirm';

const PAGE_SIZE = 50;
const LOGS_REFRESH_INTERVAL_MS = 5_000;
const VALID_STATUS_FILTERS = new Set(['sent', 'failed', 'skipped']);

function normalizeStatusParam(rawStatus) {
  const value = String(rawStatus || '').toLowerCase().trim();
  if (!value || value === 'all' || value === 'todos') return '';
  if (value === 'success') return 'sent';
  if (value === 'error' || value === 'failure') return 'failed';
  if (value === 'ignored') return 'skipped';
  return VALID_STATUS_FILTERS.has(value) ? value : '';
}

function formatarData(isoString) {
  if (!isoString) return '-';
  const date = new Date(isoString);
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatarTelefone(numero) {
  if (!numero) return '-';
  const digits = numero.replace(/\D/g, '');
  if (digits.length === 13) {
    return `${digits.startsWith("55") ? "" : `+${digits.slice(0, 2)} `}(${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  return numero;
}

function getRecipientNumber(log) {
  return log?.recipient_number || log?.recipient || '';
}

function firstNonEmpty(...values) {
  for (const value of values) {
    if (value !== undefined && value !== null && String(value).trim() !== '') return value;
  }
  return null;
}

function getLogProvider(log) {
  return firstNonEmpty(
    log?.provider,
    log?.provider_response?.provider,
    log?.provider_response?.providerError?.provider,
    log?.metadata?.provider,
    log?.metadata?.providerError?.provider
  );
}

function getLogEndpoint(log) {
  return firstNonEmpty(
    log?.endpoint,
    log?.provider_response?.endpoint,
    log?.provider_response?.providerEndpoint,
    log?.provider_response?.providerError?.endpoint,
    log?.metadata?.endpoint,
    log?.metadata?.providerEndpoint,
    log?.metadata?.providerError?.endpoint
  );
}

function StatusBadge({ status }) {
  if (status === 'sent') {
    return (
      <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-700">
        Enviado
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="rounded-full bg-red-100 px-3 py-1 text-[11px] font-bold text-red-700">
        Falha
      </span>
    );
  }
  if (status === 'skipped') {
    return (
      <span className="rounded-full bg-amber-100 px-3 py-1 text-[11px] font-bold text-amber-700">
        Ignorado
      </span>
    );
  }
  return (
    <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold text-slate-700">
      Pendente
    </span>
  );
}

function CopyIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
      <path d="M7 3.5A1.5 1.5 0 018.5 2h3.879a1.5 1.5 0 011.06.44l3.122 3.12A1.5 1.5 0 0117 6.622V12.5a1.5 1.5 0 01-1.5 1.5h-1v-3.379a3 3 0 00-.879-2.121L10.5 5.379A3 3 0 008.379 4.5H7v-1z" />
      <path d="M4.5 6A1.5 1.5 0 003 7.5v9A1.5 1.5 0 004.5 18h7a1.5 1.5 0 001.5-1.5v-5.879a1.5 1.5 0 00-.44-1.06L9.44 6.439A1.5 1.5 0 008.378 6H4.5z" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
      <path fillRule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clipRule="evenodd" />
    </svg>
  );
}

// ---------- Toast simples ----------
function Toast({ message, type, onClose }) {
  useEffect(() => {
    const t = setTimeout(onClose, 3500);
    return () => clearTimeout(t);
  }, [onClose]);

  const colors =
    type === 'success'
      ? 'bg-emerald-600 text-white'
      : type === 'warning'
      ? 'bg-amber-500 text-white'
      : 'bg-red-600 text-white';

  return (
    <div className={`fixed bottom-6 right-6 z-[200] flex items-center gap-2 rounded-2xl px-5 py-3 shadow-xl text-[14px] font-semibold ${colors}`}>
      {type === 'success' ? '✅' : type === 'warning' ? '⚠️' : '❌'} {message}
    </div>
  );
}

// ---------- Modal de detalhes do log ----------
function LogDetailModal({ log, onClose, onRetrySuccess }) {
  const [copied, setCopied] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [toast, setToast] = useState(null);

  function handleCopy() {
    if (!log.rendered_message) return;
    navigator.clipboard.writeText(log.rendered_message).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  async function handleRetry() {
    setRetrying(true);
    try {
      const res = await fetch('/api/automation/retry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logId: log.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao fazer retry');
      setToast({ message: 'Retry executado com sucesso!', type: 'success' });
      onRetrySuccess();
    } catch (err) {
      setToast({ message: err.message, type: 'error' });
    } finally {
      setRetrying(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      <div className="relative z-10 w-full max-w-2xl overflow-y-auto rounded-t-[28px] bg-white p-6 shadow-2xl sm:rounded-[24px] sm:m-4 max-h-[92vh]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-[20px] font-black tracking-[-0.02em] text-[#0f172a]">
              Detalhes do log
            </h2>
            <p className="mt-0.5 text-[12px] text-[#94a3b8] font-mono">{log.id}</p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={log.status} />
            <button
              onClick={onClose}
              className="rounded-full p-1.5 text-[#94a3b8] hover:bg-[#f1f5f9] hover:text-[#475569]"
              aria-label="Fechar"
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-5 w-5">
                <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
              </svg>
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-4">
          {/* Meta info */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-[#f8fafc] p-3">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">Destinatário</div>
              <div className="mt-1 text-[13px] font-semibold text-[#0f172a]">{formatarTelefone(getRecipientNumber(log))}</div>
            </div>
            <div className="rounded-xl bg-[#f8fafc] p-3">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">Origem</div>
              <div className="mt-1 text-[13px] font-semibold text-[#0f172a]">{log.source || '-'}</div>
            </div>
            <div className="rounded-xl bg-[#f8fafc] p-3">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">Provider</div>
              <div className="mt-1 text-[13px] font-semibold text-[#0f172a]">{getLogProvider(log) || '-'}</div>
            </div>
            <div className="rounded-xl bg-[#f8fafc] p-3">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">Endpoint</div>
              <div className="mt-1 truncate text-[13px] font-semibold text-[#0f172a]" title={getLogEndpoint(log) || ''}>{getLogEndpoint(log) || '-'}</div>
            </div>
            <div className="rounded-xl bg-[#f8fafc] p-3">
              <div className="text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">Criado em</div>
              <div className="mt-1 text-[13px] font-semibold text-[#0f172a]">{formatarData(log.created_at)}</div>
            </div>
            {log.rule_id && (
              <div className="rounded-xl bg-[#f8fafc] p-3">
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">Rule ID</div>
                <div className="mt-1 truncate font-mono text-[12px] text-[#475569]">{log.rule_id}</div>
              </div>
            )}
            {log.template_id && (
              <div className="rounded-xl bg-[#f8fafc] p-3">
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">Template ID</div>
                <div className="mt-1 truncate font-mono text-[12px] text-[#475569]">{log.template_id}</div>
              </div>
            )}
            {log.channel_id && (
              <div className="rounded-xl bg-[#f8fafc] p-3">
                <div className="text-[11px] font-bold uppercase tracking-wide text-[#94a3b8]">Channel ID</div>
                <div className="mt-1 truncate font-mono text-[12px] text-[#475569]">{log.channel_id}</div>
              </div>
            )}
          </div>

          {/* Mensagem enviada */}
          {log.rendered_message && (
            <div>
              <div className="flex items-center justify-between">
                <label className="text-[13px] font-bold text-[#0f172a]">Mensagem enviada</label>
                <button
                  onClick={handleCopy}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-bold transition ${
                    copied
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-[#e2e8f0] text-[#475569] hover:bg-[#f8fafc]'
                  }`}
                >
                  {copied ? <CheckIcon /> : <CopyIcon />}
                  {copied ? 'Copiado!' : 'Copiar mensagem'}
                </button>
              </div>
              <div className="mt-1.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 text-[13px] leading-relaxed text-[#475569] whitespace-pre-wrap">
                {log.rendered_message}
              </div>
            </div>
          )}

          {/* Erro */}
          {log.error_message && (
            <div>
              <label className="text-[13px] font-bold text-[#0f172a]">Mensagem de erro</label>
              <div className="mt-1.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700 whitespace-pre-wrap">
                {log.error_message}
              </div>
            </div>
          )}

          {/* Metadata */}
          {log.metadata && (
            <div>
              <label className="text-[13px] font-bold text-[#0f172a]">Metadata (payload)</label>
              <pre className="mt-1.5 overflow-auto rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 text-[11px] leading-relaxed text-[#475569] max-h-36">
                {JSON.stringify(log.metadata, null, 2)}
              </pre>
            </div>
          )}

          {/* Provider response */}
          {log.provider_response && (
            <div>
              <label className="text-[13px] font-bold text-[#0f172a]">Resposta do provider</label>
              <pre className="mt-1.5 overflow-auto rounded-xl border border-[#e2e8f0] bg-[#f8fafc] px-4 py-3 text-[11px] leading-relaxed text-[#475569] max-h-36">
                {JSON.stringify(log.provider_response, null, 2)}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
          {log.status === 'failed' && (
            <button
              onClick={handleRetry}
              disabled={retrying}
              className="rounded-full bg-amber-500 px-5 py-2.5 text-[14px] font-bold text-white shadow-sm transition hover:bg-amber-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {retrying ? 'Tentando...' : '🔄 Tentar novamente'}
            </button>
          )}
          <button
            onClick={onClose}
            className="rounded-full border border-[#e2e8f0] px-5 py-2.5 text-[14px] font-bold text-[#475569] transition hover:bg-[#f8fafc]"
          >
            Fechar
          </button>
        </div>
      </div>

      {toast && (
        <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />
      )}
    </div>
  );
}

// ---------- Classificação de severidade de falhas ----------
function getFailureSeverity(log) {
  const msg = (log.error_message || '').toLowerCase();

  if (msg.includes('channel') || msg.includes('whatsapp')) {
    return 'high';
  }

  if (msg.includes('template')) {
    return 'medium';
  }

  if (msg.includes('duplicate')) {
    return 'low';
  }

  return 'medium';
}

function SeverityDot({ severity }) {
  if (severity === 'high') {
    return (
      <span
        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-red-500"
        title="Alta severidade"
      />
    );
  }
  if (severity === 'medium') {
    return (
      <span
        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400"
        title="Média severidade"
      />
    );
  }
  return (
    <span
      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-slate-400"
      title="Baixa severidade"
    />
  );
}

// ---------- Card de log na lista ----------
const ORIGEM = { automation_center: 'Regra automática', invite_member: 'Convite de músico', contract_signed_admin: 'Contrato assinado', repertoire_review_released_client: 'Repertório liberado', legacy_send_invite: 'Convite', legacy_contract_signed: 'Contrato assinado' };
const SITUACAO = { sent: 'Enviado', failed: 'Falhou', skipped: 'Pulado' };

function LogCard({ log, onVerDetalhes, onRetrySuccess, isSelected, onToggle }) {
  const [retrying, setRetrying] = useState(false);
  const [toast, setToast] = useState(null);

  async function handleRetry(e) {
    e.stopPropagation();
    setRetrying(true);
    try {
      const res = await fetch('/api/automation/retry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logId: log.id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao fazer retry');
      setToast({ message: 'Retry executado com sucesso!', type: 'success' });
      onRetrySuccess();
    } catch (err) {
      setToast({ message: err.message, type: 'error' });
    } finally {
      setRetrying(false);
    }
  }

  const severity = log.status === 'failed' ? getFailureSeverity(log) : null;

  return (
    <li className="hx-telex" data-status={log.status}>
      <input type="checkbox" checked={isSelected} onChange={() => onToggle(log.id)} aria-label={`Selecionar envio para ${formatarTelefone(getRecipientNumber(log))}`} />
      <details name="envios">
        <summary><span className="min-w-0"><b>{log.recipient_name || log.metadata?.recipient_name || formatarTelefone(getRecipientNumber(log))}</b><small>{log.status === 'failed' && log.error_message ? log.error_message : [ORIGEM[log.source] || '', formatarData(log.sent_at || log.created_at)].filter(Boolean).join(', ')}</small></span>{log.status === 'failed' ? null : <em>{SITUACAO[log.status] || log.status}</em>}</summary>
        <div className="hx-telex-corpo">
          {log.error_message ? <p data-erro>{severity ? <SeverityDot severity={severity} /> : null} {log.error_message}</p> : null}
          {log.rendered_message ? <p>{log.rendered_message}</p> : null}
          <small>{[log.source, log.recipient_type, getLogProvider(log), getLogEndpoint(log)].filter(Boolean).join(', ')}</small>
          <div className="hx-acoes">
            <button type="button" className="hx-liga" onClick={() => onVerDetalhes(log)}>Ver detalhes</button>
          </div>
        </div>
      </details>
      {log.status === 'failed' ? <button type="button" className="hx-liga" onClick={handleRetry} disabled={retrying} aria-label={`Tentar novamente o envio para ${formatarTelefone(getRecipientNumber(log))}`}>{retrying ? 'Tentando' : 'Reenviar'}</button> : null}
      {toast ? <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} /> : null}
    </li>
  );
}

// ---------- Componente principal ----------
export default function LogsPageClient() {
  const searchParams = useSearchParams();
  const { confirm } = useConfirm() || {};

  const [logs, setLogs] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [erro, setErro] = useState(null);
  const [logSelecionado, setLogSelecionado] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [bulkToast, setBulkToast] = useState(null);
  const [testingAutomation, setTestingAutomation] = useState(false);

  // Filtros — inicializar a partir de query params da URL (ex: ?status=failed)
  const [filtroStatus, setFiltroStatus] = useState(() => normalizeStatusParam(searchParams.get('status')));
  const [filtroRecipient, setFiltroRecipient] = useState(() => searchParams.get('recipient') || '');
  const [filtroSource, setFiltroSource] = useState(() => searchParams.get('source') || '');
  const [debouncedRecipient, setDebouncedRecipient] = useState(() => searchParams.get('recipient') || '');

  // Sincronizar filtros quando os query params mudarem (ex: navegação via browser)
  useEffect(() => {
    setFiltroStatus(normalizeStatusParam(searchParams.get('status')));
    setFiltroRecipient(searchParams.get('recipient') || '');
    setFiltroSource(searchParams.get('source') || '');
    setDebouncedRecipient(searchParams.get('recipient') || '');
  }, [searchParams]);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedRecipient(filtroRecipient), 350);
    return () => clearTimeout(timer);
  }, [filtroRecipient]);

  const carregarLogs = useCallback(async ({ silent = false } = {}) => {
    try {
      const params = new URLSearchParams();
      if (filtroStatus) params.set('status', filtroStatus);
      if (debouncedRecipient) params.set('recipient', debouncedRecipient);
      if (filtroSource) params.set('source', filtroSource);
      const query = params.toString();

      if (!silent) {
        setCarregando(true);
        setVisibleCount(PAGE_SIZE);
      }
      setErro(null);

      const response = await fetch(`/api/automation/logs?${query}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache',
        },
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error || 'Erro ao carregar logs');
      }

      const nextLogs = payload.logs || payload.data?.logs || [];
      setLogs(nextLogs);
      console.log('[AUTOMATION_LOGS_UI]', {
        workspaceId: payload.workspace_debug?.workspaceId || null,
        logsCount: nextLogs.length,
        migrationMode: Boolean(payload.workspace_debug?.migrationMode),
      });
    } catch (error) {
      console.error('Erro ao carregar logs:', error);
      if (!silent) setErro(error.message);
    } finally {
      if (!silent) setCarregando(false);
    }
  }, [filtroStatus, debouncedRecipient, filtroSource]);

  useEffect(() => {
    carregarLogs();
    const intervalId = window.setInterval(() => {
      carregarLogs({ silent: true });
    }, LOGS_REFRESH_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [carregarLogs]);

  function limparFiltros() {
    setFiltroStatus('');
    setFiltroRecipient('');
    setFiltroSource('');
  }

  function handleToggle(logId) {
    setSelectedIds((prev) =>
      prev.includes(logId) ? prev.filter((id) => id !== logId) : [...prev, logId]
    );
  }

  function handleSelectAll() {
    if (logs.length === 0) return;
    if (selectedIds.length === logs.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(logs.map((log) => log.id));
    }
  }

  async function handleBulkRetry() {
    if (isProcessing) return;

    try {
      setIsProcessing(true);

      let successCount = 0;
      let errorCount = 0;

      for (const id of selectedIds) {
        const res = await fetch('/api/automation/retry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ logId: id }),
        });

        if (!res.ok) {
          console.error(`Erro no retry do log ${id}: HTTP ${res.status}`);
          errorCount++;
        } else {
          successCount++;
        }
      }

      if (errorCount > 0) {
        setBulkToast({
          message: `${successCount} reenvio(s) executado(s), ${errorCount} falhou(falharam)`,
          type: 'warning',
        });
      } else {
        setBulkToast({
          message: `${successCount} reenvio(s) executado(s) com sucesso`,
          type: 'success',
        });
      }

      setSelectedIds([]);
      invalidateCache('automation:logs');
      carregarLogs();
    } catch (error) {
      console.error('Erro ao processar reenvios em lote:', error);
      setBulkToast({ message: 'Erro ao processar reenvios em lote', type: 'error' });
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleDeleteSelected() {
    if (selectedIds.length === 0 || isProcessing) return;
    const shouldDelete = await confirm({
      title: 'Excluir logs selecionados?',
      description: `Excluir ${selectedIds.length} log(s) selecionado(s)? Essa ação é definitiva.`,
      confirmText: 'Excluir logs',
      variant: 'danger',
    });
    if (!shouldDelete) return;

    try {
      setIsProcessing(true);
      const response = await fetch('/api/automation/logs', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedIds }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) throw new Error(payload?.message || 'Erro ao excluir logs.');

      setBulkToast({ type: 'success', message: `${payload.affected || 0} log(s) excluído(s) com sucesso.` });
      setSelectedIds([]);
      invalidateCache('automation:logs');
      carregarLogs();
    } catch (error) {
      setBulkToast({ type: 'error', message: error?.message || 'Falha ao excluir logs selecionados.' });
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleCleanupLogs(status = '') {
    if (isProcessing) return;
    const statusLabel = status === 'failed' ? 'falhas' : status === 'sent' ? 'enviados' : 'logs';
    const shouldCleanup = await confirm({
      title: 'Limpar logs antigos?',
      description: `Limpar ${statusLabel} com mais de 30 dias?`,
      confirmText: 'Limpar logs',
      variant: 'danger',
    });
    if (!shouldCleanup) return;

    try {
      setIsProcessing(true);
      const response = await fetch('/api/automation/logs', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'cleanup', olderThanDays: 30, status }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload?.success) throw new Error(payload?.message || 'Erro ao limpar logs antigos.');

      setBulkToast({ type: 'success', message: `${payload.affected || 0} log(s) antigo(s) removido(s).` });
      setSelectedIds([]);
      invalidateCache('automation:logs');
      carregarLogs();
    } catch (error) {
      setBulkToast({ type: 'error', message: error?.message || 'Falha ao limpar logs antigos.' });
    } finally {
      setIsProcessing(false);
    }
  }

  async function handleTestContractAutomation() {
    try {
      setTestingAutomation(true);

      const preRes = await fetch('/api/precontracts?limit=1');
      const preData = await preRes.json();

      const latest =
        preData?.data?.[0] ||
        preData?.precontracts?.[0];

      if (!latest?.id) {
        throw new Error('Nenhum pré-contrato encontrado');
      }

      const response = await fetch('/api/automation/test-dispatch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: 'contract_signed_admin',
          entityId: latest.id,
        }),
      });

      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload?.error || 'Erro ao testar automação');
      }

      setBulkToast({
        type: payload?.sent > 0 ? 'success' : 'warning',
        message:
          payload?.sent > 0
            ? 'Automação enviada com sucesso!'
            : 'Automação executada sem envios',
      });

      carregarLogs();
    } catch (error) {
      setBulkToast({
        type: 'error',
        message: error.message || 'Erro ao testar automação',
      });
    } finally {
      setTestingAutomation(false);
    }
  }

  const temFiltros = filtroStatus || filtroRecipient || filtroSource;

  const stats = logs.reduce(
    (acc, l) => {
      acc.total += 1;
      if (l.status === 'sent') acc.enviados += 1;
      if (l.status === 'failed') acc.falhas += 1;
      return acc;
    },
    { total: 0, enviados: 0, falhas: 0 }
  );
  const { total, enviados, falhas } = stats;
  const summaryLabelSuffix = temFiltros ? ' (filtro atual)' : '';

  return (
    <div className="space-y-6">
      {/* Back Link */}
      <div>
        <AutomationBackLink />
      </div>

      <header>
        <h1 className="hx-titulo hidden md:block">Envios</h1>
        <p className="mt-1 text-[17px] leading-snug text-slate-500">{carregando ? 'Lendo os envios…' : erro ? 'Não foi possível ler os envios.' : `${enviados} enviados e ${falhas} com falha, de ${total}${summaryLabelSuffix}.`}</p>
      </header>

      <details className="hx-busca" open={temFiltros || undefined}><summary>Buscar e filtrar</summary><div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <label className="hx-campo">Situação<select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)}><option value="">Todas</option><option value="sent">Enviado</option><option value="failed">Falhou</option><option value="skipped">Pulado</option></select></label>
        <label className="hx-campo">Telefone<input type="search" inputMode="tel" value={filtroRecipient} onChange={(e) => setFiltroRecipient(e.target.value)} placeholder="Ex: 5511…" /></label>
        <label className="hx-campo col-span-2 md:col-span-1">Origem<select value={filtroSource} onChange={(e) => setFiltroSource(e.target.value)}><option value="">Todas</option><option value="automation_center">Central de automação</option><option value="invite_member">Convite de músico</option><option value="contract_signed_admin">Contrato assinado</option><option value="repertoire_review_released_client">Repertório liberado</option><option value="legacy_send_invite">Convite (antigo)</option><option value="legacy_contract_signed">Contrato assinado (antigo)</option></select></label>
      </div></details>
      {temFiltros ? <button type="button" className="hx-liga" onClick={limparFiltros}>Limpar filtros</button> : null}

      {!carregando && erro ? <div role="alert" className="hx-aviso erro">{erro} <button type="button" className="hx-liga" onClick={() => carregarLogs()}>Tentar novamente</button></div> : null}
      {!carregando && !erro && logs.length === 0 ? <p className="hx-vazio">{temFiltros ? 'Nenhum envio com esses filtros.' : 'Nenhum envio ainda. O histórico aparece aqui quando a automação começar.'}</p> : null}

      {!carregando && !erro && logs.length > 0 ? (
        <section aria-label="Histórico de envios" className="hx-impressora">
          <label className="hx-telex-todos"><input type="checkbox" checked={selectedIds.length === logs.length && logs.length > 0} onChange={handleSelectAll} />Selecionar todos ({logs.length})</label>
          {selectedIds.length > 0 ? (
            <div className="hx-telex-lote"><b>{selectedIds.length} selecionado{selectedIds.length > 1 ? 's' : ''}</b>
              <button type="button" className="hx-liga" onClick={handleBulkRetry} disabled={isProcessing}>{isProcessing ? 'Processando...' : 'Tentar novamente'}</button>
              <button type="button" className="hx-liga perigo" onClick={handleDeleteSelected} disabled={isProcessing}>Excluir</button>
              <button type="button" className="hx-liga" onClick={() => setSelectedIds([])}>Limpar seleção</button>
            </div>
          ) : null}
          {(() => {
            const vistos = logs.slice(0, visibleCount);
            const linha = (log) => <LogCard key={log.id} log={log} onVerDetalhes={setLogSelecionado} onRetrySuccess={() => { invalidateCache('automation:logs'); carregarLogs(); }} isSelected={selectedIds.includes(log.id)} onToggle={handleToggle} />;
            const falhas = vistos.filter((log) => log.status === 'failed');
            const demais = vistos.filter((log) => log.status !== 'failed');
            return <>
              {falhas.length ? <><h2 className="hx-telex-titulo">Falharam <span>{falhas.length}</span></h2><ol>{falhas.map(linha)}</ol></> : null}
              {demais.length ? <details className="hx-telex-grupo" open={!falhas.length || selectedIds.length > 0 || undefined}><summary>Entregues e pulados <span>{demais.length}</span></summary><ol>{demais.map(linha)}</ol></details> : null}
            </>;
          })()}
        </section>
      ) : null}
      {!carregando && !erro && logs.length > visibleCount ? <button type="button" className="hx-tecla hx-bt w-full" onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}>Mostrar mais {Math.min(PAGE_SIZE, logs.length - visibleCount)} de {logs.length - visibleCount}</button> : null}

      <details className="hx-indice">
        <summary>Teste e limpeza</summary>
        <div className="hx-acoes pb-3">
          <button type="button" className="hx-liga" onClick={handleTestContractAutomation} disabled={testingAutomation}>{testingAutomation ? 'Testando...' : 'Testar contrato assinado'}</button>
          {!carregando && !erro && logs.length > 0 ? <>
            <button type="button" className="hx-liga perigo" onClick={() => handleCleanupLogs('failed')}>Excluir falhas &gt; 30 dias</button>
            <button type="button" className="hx-liga perigo" onClick={() => handleCleanupLogs('sent')}>Excluir enviados &gt; 30 dias</button>
            <button type="button" className="hx-liga perigo" onClick={() => handleCleanupLogs('')}>Excluir todos filtrados &gt; 30 dias</button>
          </> : null}
        </div>
      </details>

      {/* Modal de detalhes */}
      {logSelecionado && (
        <LogDetailModal
          log={logSelecionado}
          onClose={() => setLogSelecionado(null)}
          onRetrySuccess={() => {
            setLogSelecionado(null);
            invalidateCache('automation:logs');
            carregarLogs();
          }}
        />
      )}

      {/* Toast de operação em lote */}
      {bulkToast && (
        <Toast
          message={bulkToast.message}
          type={bulkToast.type}
          onClose={() => setBulkToast(null)}
        />
      )}
    </div>
  );
}
