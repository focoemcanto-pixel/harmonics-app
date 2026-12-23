'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { cachedPromise, invalidateCache, readCachedValue } from '@/lib/client/light-cache';
import { reportError } from '@/lib/observability/client-log';
import { useAppToast } from '@/components/ui/ToastProvider';

const DASHBOARD_CACHE_KEY = 'automation:dashboard';
const DASHBOARD_TTL_MS = 45_000;


const DISMISSED_ALERTS_KEY = 'automation_dismissed_alerts';

function readDismissedAlerts() {
  if (typeof window === 'undefined') return {};
  try {
    return JSON.parse(window.localStorage.getItem(DISMISSED_ALERTS_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveDismissedAlerts(nextValue) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(DISMISSED_ALERTS_KEY, JSON.stringify(nextValue));
}

function toSingleProblemRuleId(rules, predicate) {
  const matches = rules.filter(predicate);
  return matches.length === 1 ? matches[0].id : null;
}

function buildFrontendAlerts(data) {
  const backendAlerts = data?.alerts ?? [];
  const rules = data?.rules ?? [];
  const cronStatus = data?.cron_status ?? {};
  const hasDefaultChannelReady = Boolean(data?.onboarding?.has_default_channel && data?.onboarding?.default_channel_ready);

  const alertMap = new Map(backendAlerts.map((item) => [item.type, item]));
  const missingTemplateCount = rules.filter((rule) => rule?.is_active && rule?.template_id == null).length;
  const missingChannelCount = rules.filter((rule) => rule?.is_active && rule?.channel_id == null).length;
  const missingTemplateRuleId = toSingleProblemRuleId(rules, (rule) => rule?.is_active && rule?.template_id == null);
  const missingChannelRuleId = toSingleProblemRuleId(rules, (rule) => rule?.is_active && rule?.channel_id == null);

  const normalized = [];

  backendAlerts
    .filter((alert) => !['rules_without_template', 'rules_without_channel', 'cron_status'].includes(alert.type))
    .forEach((alert) => normalized.push(alert));

  if (missingTemplateCount > 0 && alertMap.has('rules_without_template')) {
    normalized.push({
      ...alertMap.get('rules_without_template'),
      dismissKey: 'missing_template',
      message: `${missingTemplateCount} regra(s) não possui(em) mensagem configurada (template)`,
      cta: { href: `/automacoes/regras${missingTemplateRuleId ? `?highlightRule=${missingTemplateRuleId}` : ''}`, label: 'Revisar regra' },
    });
  }

  if (missingChannelCount > 0 && !hasDefaultChannelReady && alertMap.has('rules_without_channel')) {
    normalized.push({
      ...alertMap.get('rules_without_channel'),
      dismissKey: 'missing_channel',
      message: `${missingChannelCount} regra(s) estão usando canal padrão (não configuradas individualmente)`,
      cta: { href: `/automacoes/regras${missingChannelRuleId ? `?highlightRule=${missingChannelRuleId}` : ''}`, label: 'Revisar regra' },
    });
  }

  if (cronStatus.status === 'never_run' && alertMap.has('cron_status')) {
    normalized.push({
      ...alertMap.get('cron_status'),
      dismissKey: 'cron',
      cta: { href: '/automacoes/logs', label: 'Abrir logs' },
    });
  }

  return normalized;
}
function getHealthStatus(systemState, summary, alerts, hasRealErrors) {
  const failedToday = summary.failed_today ?? 0;

  if (systemState === 'operational_failure') {
    return {
      status: 'critical',
      label: 'Crítico',
      message: failedToday > 0
        ? `${failedToday} falha(s) operacional(is) registrada(s) hoje`
        : 'Existem falhas operacionais recentes',
      cta: { href: '/automacoes/logs?status=failed', label: 'Ver falhas' },
    };
  }

  if (systemState === 'configuration_pending_critical') {
    return {
      status: 'warning',
      label: 'Configuração pendente',
      message: 'A automação está bloqueada por configuração obrigatória ausente',
      cta: { href: '/automacoes/canais', label: 'Concluir setup' },
    };
  }

  if (systemState === 'partially_configured') {
    if (!hasRealErrors) {
      return {
        status: 'healthy',
        label: 'Configuração OK',
        message: 'Não há pendências reais de configuração',
        cta: { href: '/automacoes/regras', label: 'Ver regras' },
      };
    }

    return {
      status: 'warning',
      label: 'Parcialmente configurado',
      message: 'A estrutura existe, mas ainda há itens de configuração pendentes',
      cta: { href: '/automacoes/regras', label: 'Revisar configuração' },
    };
  }

  if (systemState === 'healthy_no_activity') {
    return {
      status: 'healthy',
      label: 'Saudável sem atividade',
      message: 'Nenhum envio hoje, mas sem falhas e com configuração válida',
      cta: { href: '/automacoes/regras', label: 'Ativar regra' },
    };
  }

  const hasAttentionAlert = alerts.some((alert) => alert.level === 'attention');

  return {
    status: hasAttentionAlert ? 'warning' : 'healthy',
    label: hasAttentionAlert ? 'Atenção' : 'Saudável',
    message: hasAttentionAlert
      ? 'Existem alertas de atenção que merecem revisão'
      : 'Automação operando normalmente',
    cta: hasAttentionAlert
      ? { href: '/automacoes/regras', label: 'Ver detalhes' }
      : { href: '/automacoes/templates', label: 'Criar template' },
  };
}

function formatarData(isoString) {
  if (!isoString) return '-';
  return new Date(isoString).toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
}

function formatarTelefone(numero) {
  if (!numero) return '-';
  const d = numero.replace(/\D/g, '');
  if (d.length === 13) return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`;
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  return numero;
}

const NOME_ORIGEM = { automation_center: 'Central de automação', invite_member: 'Convite de músico', contract_signed_admin: 'Contrato assinado', repertoire_review_released_client: 'Repertório liberado', legacy_send_invite: 'Convite', legacy_contract_signed: 'Contrato assinado' };
const legivel = (texto) => String(texto || '').replace(/\bcron\b/gi, 'agendador').replace(/\b[a-z]+(?:_[a-z]+)+\b/g, (chave) => NOME_ORIGEM[chave] || chave).replace(/^./, (letra) => letra.toUpperCase());

function Pedal({ nome, href, valor, detalhe, ligado, alerta, cor }) {
  return (
    <li>
      <Link href={href} className="hx-pedal" data-cor={cor}>
        <i aria-hidden="true" data-ligado={ligado || undefined} data-alerta={alerta || undefined} />
        <strong>{valor ?? '–'}</strong>
        <b>{nome}</b>
        <small>{detalhe}</small>
      </Link>
    </li>
  );
}

export default function AutomacoesPageClient() {
  const toast = useAppToast();
  const [data, setData] = useState(() => readCachedValue(DASHBOARD_CACHE_KEY) ?? null);
  const [loading, setLoading] = useState(() => !readCachedValue(DASHBOARD_CACHE_KEY));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [lidoAs, setLidoAs] = useState('');
  const [loadingId, setLoadingId] = useState(null);
  const [dismissedAlerts, setDismissedAlerts] = useState({});

  const fetchDashboard = useCallback(async ({ force = false, silent = false } = {}) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const json = await cachedPromise(
        DASHBOARD_CACHE_KEY,
        async () => {
          const [dashboardRes, rulesRes] = await Promise.all([
            fetch('/api/automation/dashboard'),
            fetch('/api/automation/rules'),
          ]);
          const [dashboardPayload, rulesPayload] = await Promise.all([dashboardRes.json(), rulesRes.json()]);
          if (!dashboardRes.ok) throw new Error(dashboardPayload.error || 'Erro ao carregar dashboard');
          return {
            ...dashboardPayload,
            rules: Array.isArray(rulesPayload?.rules) ? rulesPayload.rules : [],
          };
        },
        { ttlMs: DASHBOARD_TTL_MS, force }
      );
      setData(json);
      setLidoAs(new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
    } catch (err) {
      reportError('automacoes.dashboard', err);
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setDismissedAlerts(readDismissedAlerts());
    fetchDashboard({ silent: Boolean(readCachedValue(DASHBOARD_CACHE_KEY)) });
  }, [fetchDashboard]);

  async function handleRetry(logId) {
    if (loadingId) return;
    try {
      setLoadingId(logId);
      const res = await fetch('/api/automation/retry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ logId }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload?.error || 'Erro ao tentar novamente');
      invalidateCache(DASHBOARD_CACHE_KEY);
      await fetchDashboard({ force: true, silent: true });
    } catch (err) {
      reportError('automacoes.retry', err, { logId });
      setError(err?.message || 'Não foi possível reenviar agora.');
    } finally {
      setLoadingId(null);
    }
  }

  function handleDismissAlert(dismissKey) {
    const nextValue = { ...dismissedAlerts, [dismissKey]: true };
    setDismissedAlerts(nextValue);
    saveDismissedAlerts(nextValue);
  }

  const summary = data?.summary ?? {};
  const rawAlerts = useMemo(() => (data ? buildFrontendAlerts(data) : []), [data]);
  const alerts = useMemo(() => rawAlerts.filter((alert) => !dismissedAlerts?.[alert.dismissKey]), [rawAlerts, dismissedAlerts]);
  const hasHiddenAlerts = useMemo(
    () => rawAlerts.some((alert) => alert.dismissKey && dismissedAlerts?.[alert.dismissKey]),
    [rawAlerts, dismissedAlerts]
  );

  function hideVisualAlerts() {
    const dismissibleAlertKeys = rawAlerts
      .map((alert) => alert.dismissKey)
      .filter(Boolean);

    if (dismissibleAlertKeys.length === 0) return;

    const nextValue = { ...dismissedAlerts };
    dismissibleAlertKeys.forEach((dismissKey) => {
      nextValue[dismissKey] = true;
    });

    setDismissedAlerts(nextValue);
    saveDismissedAlerts(nextValue);
    toast.success('Alertas visuais ocultados.');
  }

  function restoreHiddenAlerts() {
    setDismissedAlerts({});
    if (typeof window !== 'undefined') window.localStorage.removeItem(DISMISSED_ALERTS_KEY);
  }

  const failures = data?.recent_failures ?? [];
  const falhou = Number(summary.failed_today) > 0 || data?.system_state === 'operational_failure';
  const systemState = data?.system_state;
  const hasRealErrors = rawAlerts.length > 0;
  const health = data ? getHealthStatus(systemState, summary, alerts, hasRealErrors) : null;

  const pronto = Boolean(data) && !error;
  const etapas = data?.onboarding || {};
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="hx-titulo hidden md:block">Automação</h1>
          {pronto && health ? <p className="hx-saude text-[19px] leading-snug text-slate-900 md:mt-1" data-tom={health.status}><b className="font-semibold">{health.label}.</b> <span className="text-slate-500">{health.message}.</span></p> : loading ? <p className="text-[17px] text-slate-500">Lendo a automação…</p> : null}
        </div>
        <div className="hx-acoes">
          {pronto && health ? <Link href={health.cta.href} className="hx-laca">{health.cta.label}</Link> : null}
          <button type="button" className="hx-liga" onClick={() => { invalidateCache(DASHBOARD_CACHE_KEY); fetchDashboard({ force: true, silent: Boolean(data) }); }} disabled={loading || refreshing}>{loading || refreshing ? 'Atualizando…' : 'Atualizar'}</button>
          {lidoAs ? <span role="status" className="text-[15px] text-slate-500">Lido às {lidoAs}</span> : null}
        </div>
      </header>

      {error ? <div role="alert" className="hx-aviso erro">{error} <button type="button" className="hx-liga" onClick={() => fetchDashboard({ force: true, silent: Boolean(data) })}>Tentar novamente</button></div> : null}

      <ol className="hx-pedaleira" aria-label="Caminho de uma mensagem automática">
        <Pedal nome="Regras" href="/automacoes/regras" valor={pronto ? summary.active_rules : null} detalhe={pronto && !etapas.has_active_rule ? 'Criar regra' : 'ativas'} ligado={etapas.has_active_rule} cor="violeta" />
        <Pedal nome="Mensagens" href="/automacoes/templates" valor={pronto ? summary.active_templates : null} detalhe={pronto && !etapas.has_active_template ? 'Criar mensagem' : 'ativas'} ligado={etapas.has_active_template} cor="ambar" />
        <Pedal nome="Canais" href="/automacoes/canais" valor={pronto ? summary.active_channels : null} detalhe={pronto && !(etapas.has_default_channel && etapas.default_channel_ready) ? 'Configurar padrão' : 'ativos'} ligado={etapas.has_default_channel && etapas.default_channel_ready} cor="verde" />
        <Pedal nome="Envios" href="/automacoes/logs" valor={pronto ? summary.sent_today : null} detalhe={pronto ? Number(summary.failed_today) > 0 || !failures.length ? `hoje, ${summary.failed_today ?? '–'} falhas` : 'hoje' : 'hoje'} ligado={summary.sent_today > 0 && !falhou} alerta={falhou} cor="azul" />
      </ol>

      {pronto ? (
        <div className="grid gap-6 lg:grid-cols-2 lg:gap-12">
          <section aria-label="Alertas">
            <h2 className="text-[21px] font-semibold text-slate-900">{alerts.length ? 'Precisa de você' : 'Sem alertas agora'}</h2>
            <ul className="hx-alertas">
              {alerts.map((alert, i) => (
                <li key={`${alert.type}-${i}`} data-tom={alert.level}>
                  <i aria-hidden="true" /><span>{legivel(alert.message)}</span>
                  {alert.cta?.href ? <Link href={alert.cta.href} className="hx-liga">{alert.cta.label}</Link> : null}
                  {alert.dismissKey ? <button type="button" className="hx-liga" onClick={() => handleDismissAlert(alert.dismissKey)} aria-label="Ocultar alerta" data-fechar>×</button> : null}
                </li>
              ))}
              {alerts.some((alert) => alert.type === 'cron_status') ? null : <li data-tom={data?.cron_status?.level}><i aria-hidden="true" /><span>Agendador: {legivel(data?.cron_status?.message || 'sem dados')}. Última execução: {formatarData(data?.cron_status?.last_run_at)}{data?.cron_status?.details ? `. ${data.cron_status.details}` : ''}</span></li>}
            </ul>
            <div className="hx-acoes">
              {alerts.length > 1 ? <button type="button" className="hx-liga" onClick={hideVisualAlerts}>Ocultar alertas</button> : null}
              {hasHiddenAlerts ? <button type="button" className="hx-liga" onClick={restoreHiddenAlerts}>Reexibir alertas</button> : null}
            </div>
          </section>

          <section aria-label="Falhas recentes">
            <h2 className="text-[21px] font-semibold text-slate-900">{failures.length ? 'Últimas falhas' : 'Nenhuma falha recente'}</h2>
            {failures.length ? (
              <ul className="hx-alertas hx-alertas-linha">
                {failures.map((log) => (
                  <li key={log.id} data-tom="critical">
                    <i aria-hidden="true" /><span>{log.recipient_name || formatarTelefone(log.recipient_number)}<small>{[log.error_message, legivel(log.rule_name || log.source), log.created_at && new Date(log.created_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })].filter(Boolean).join(', ')}</small></span>
                    <button type="button" className="hx-liga" onClick={() => handleRetry(log.id)} disabled={loadingId === log.id}>{loadingId === log.id ? 'Processando...' : 'Tentar de novo'}</button>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-1 text-[16px] text-slate-500">{systemState === 'configuration_pending_critical' ? 'O bloqueio atual é de configuração, não de envio.' : 'Os envios recentes passaram sem erro.'}</p>}
            <Link href="/automacoes/logs" className="hx-liga">Ver todos os envios</Link>
          </section>
        </div>
      ) : null}
    </div>
  );
}
