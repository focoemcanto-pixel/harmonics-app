'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { cachedPromise, invalidateCache, readCachedValue } from '@/lib/client/light-cache';
import { reportError } from '@/lib/observability/client-log';
import { useAppToast } from '@/components/ui/ToastProvider';
import { legivel, nomeDoEnvio, formatarTelefone, dataCurta, dataCompleta } from '@/components/automacoes/rotulos-envio';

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
      cta: { href: '/automacoes/logs', label: 'Abrir envios' },
    });
  }

  return normalized;
}
const LIMITE_FALHAS_RECENTES = 5;
const minuscula = (texto) => texto.replace(/^./, (letra) => letra.toLowerCase());

function getHealthStatus(systemState, summary, alerts, hasRealErrors, failures = [], cronStatus = null) {
  const failedToday = summary.failed_today ?? 0;

  if (systemState === 'operational_failure') {
    // O veredito diz o fato e o nível acompanha o que aconteceu: falha antiga não é "Crítico".
    const agendadorParado = Boolean(cronStatus?.level) && cronStatus.level !== 'ok';
    const fatos = [];
    if (failedToday > 0) {
      fatos.push(`${failedToday} ${failedToday === 1 ? 'envio falhou' : 'envios falharam'} hoje`);
    } else if (failures.length > 0) {
      const ultima = dataCurta(failures[0]?.created_at);
      fatos.push(failures.length >= LIMITE_FALHAS_RECENTES
        ? `Há envios com falha, o último em ${ultima}`
        : `${failures.length} ${failures.length === 1 ? 'envio falhou' : 'envios falharam'}, o último em ${ultima}`);
    }
    if (agendadorParado) fatos.push(legivel(cronStatus.message));
    const critico = failedToday > 5 || cronStatus?.level === 'critical';
    return {
      status: critico ? 'critical' : 'warning',
      label: critico ? 'Crítico' : 'Atenção',
      message: fatos.length ? fatos.map((fato, indice) => (indice ? minuscula(fato) : fato)).join('; ') : 'Há envios com falha',
      citaAgendador: agendadorParado,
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
  const soAgendador = hasAttentionAlert && alerts.every((alert) => alert.level !== 'attention' || alert.type === 'cron_status');

  if (soAgendador) {
    return { status: 'warning', label: 'Atenção', message: legivel(cronStatus?.message || 'Agendador sem execução recente'), citaAgendador: true, cta: null };
  }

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

// O agendador roda sozinho (não há ação na tela): a nota diz o que acontece e quando.
function notaDoAgendador(cronStatus, citadoNoVeredito) {
  if (!cronStatus) return null;
  const ultima = cronStatus.last_run_at ? dataCompleta(cronStatus.last_run_at) : null;
  const ritmo = 'Ele roda sozinho, de hora em hora das 9h às 18h';
  if (cronStatus.status === 'never_run') return { parado: true, texto: `${citadoNoVeredito ? 'O agendador roda' : 'O agendador ainda não executou. Ele roda'} sozinho, de hora em hora das 9h às 18h. Os lembretes por data saem na primeira execução; não há nada a fazer aqui.` };
  if (cronStatus.status === 'ran_with_errors') return { parado: true, texto: `Última execução do agendador: ${ultima || 'sem data'}${cronStatus.details ? `, com erro: ${cronStatus.details}` : ''}. ${ritmo} e tenta de novo na próxima hora.` };
  if (cronStatus.status === 'stale') return { parado: true, texto: `Última execução do agendador: ${ultima || 'sem data'}. ${ritmo}; os lembretes por data esperam a próxima execução.` };
  if (cronStatus.status === 'ran_with_failures') return { parado: true, texto: `Última execução do agendador: ${ultima || 'sem data'}. As falhas dela estão na lista abaixo.` };
  return { parado: false, texto: ultima ? `Agendador: última execução em ${ultima}.` : `Agendador: ${legivel(cronStatus.message || 'sem dados')}.` };
}

function Pedal({ nome, plural, href, valor, detalhe, ligado, alerta }) {
  return (
    <li>
      <Link href={href} className="hx-pedal" data-cor="violeta">
        <strong>{valor ?? '–'}</strong>
        <b>{Number(valor) === 1 ? nome : plural}</b>
        <small><i aria-hidden="true" data-ligado={ligado || undefined} data-alerta={alerta || undefined} />{detalhe}</small>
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
      if (!res.ok) throw new Error(payload?.error || 'Não foi possível reenviar agora.');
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
  // Ordem pela gravidade; no mesmo nível, o que está parado (agendador, envio) vem antes de configuração.
  const alerts = useMemo(() => {
    const peso = (alert) => (alert.level === 'critical' ? 0 : 2) + (alert.kind === 'configuration' ? 1 : 0);
    return rawAlerts.filter((alert) => !dismissedAlerts?.[alert.dismissKey]).sort((a, b) => peso(a) - peso(b));
  }, [rawAlerts, dismissedAlerts]);
  // "Precisa de você" só lista o que tem ação na tela; o agendador aparece no veredito e na nota.
  const acoes = useMemo(() => alerts.filter((alert) => alert.type !== 'cron_status'), [alerts]);
  const hasHiddenAlerts = useMemo(
    () => rawAlerts.some((alert) => alert.type !== 'cron_status' && alert.dismissKey && dismissedAlerts?.[alert.dismissKey]),
    [rawAlerts, dismissedAlerts]
  );

  function hideVisualAlerts() {
    const dismissibleAlertKeys = rawAlerts
      .filter((alert) => alert.type !== 'cron_status')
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
  const pronto = Boolean(data) && !error;
  const etapas = data?.onboarding || {};
  const falhasHoje = Number(summary.failed_today) || 0;
  const systemState = data?.system_state;
  const hasRealErrors = rawAlerts.length > 0;
  const health = data ? getHealthStatus(systemState, summary, alerts, hasRealErrors, failures, data?.cron_status) : null;
  // O LED da tecla "Envios hoje" mede só o dia: falhas de hoje (vermelho) ou nenhuma (verde). As falhas antigas ficam na lista.
  const ledEnvios = falhasHoje > 0
    ? { alerta: true, rotulo: `${falhasHoje} ${falhasHoje === 1 ? 'falha' : 'falhas'} hoje` }
    : { ligado: summary.sent_today > 0, rotulo: 'sem falhas hoje' };
  const agendador = data ? notaDoAgendador(data.cron_status, Boolean(health?.citaAgendador)) : null;
  const canalPronto = Boolean(etapas.has_default_channel && etapas.default_channel_ready);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 lg:max-w-[68%]">
          <h1 className="hx-titulo hidden md:block">Automação</h1>
          {pronto && health ? <p className="hx-saude text-[19px] leading-snug text-slate-900 md:mt-1" data-tom={health.status}><b className="font-semibold">{health.label}.</b> <span className="text-slate-500">{health.message}.</span></p> : loading ? <p className="text-[17px] text-slate-500">Lendo a automação…</p> : null}
          {pronto && agendador?.parado ? <p className="mt-1 text-[16px] leading-snug text-slate-500">{agendador.texto}</p> : null}
        </div>
        <div className="hx-acoes">
          {pronto && health?.cta ? <Link href={health.cta.href} className="hx-laca">{health.cta.label}</Link> : null}
          <button type="button" className="hx-liga" onClick={() => { invalidateCache(DASHBOARD_CACHE_KEY); fetchDashboard({ force: true, silent: Boolean(data) }); }} disabled={loading || refreshing}>{loading || refreshing ? 'Atualizando…' : 'Atualizar'}</button>
          {lidoAs ? <span role="status" className="text-[15px] text-slate-500">Lido às {lidoAs}</span> : null}
        </div>
      </header>

      {error ? <div role="alert" className="hx-aviso erro">{error} <button type="button" className="hx-liga" onClick={() => fetchDashboard({ force: true, silent: Boolean(data) })}>Tentar novamente</button></div> : null}

      <ol className="hx-pedaleira" aria-label="Caminho de uma mensagem automática">
        <Pedal nome="Regra" plural="Regras" href="/automacoes/regras" valor={pronto ? summary.active_rules : null} detalhe={pronto && !etapas.has_active_rule ? 'Criar regra' : Number(summary.active_rules) === 1 ? 'ativa' : 'ativas'} ligado={etapas.has_active_rule} />
        <Pedal nome="Mensagem" plural="Mensagens" href="/automacoes/templates" valor={pronto ? summary.active_templates : null} detalhe={pronto && !etapas.has_active_template ? 'Criar mensagem' : Number(summary.active_templates) === 1 ? 'ativa' : 'ativas'} ligado={etapas.has_active_template} />
        <Pedal nome="Canal" plural="Canais" href="/automacoes/canais" valor={pronto ? summary.active_channels : null} detalhe={pronto && !canalPronto ? 'Configurar padrão' : 'padrão pronto'} ligado={canalPronto} />
        <Pedal nome="Envio hoje" plural="Envios hoje" href="/automacoes/logs" valor={pronto ? summary.sent_today : null} detalhe={pronto ? ledEnvios.rotulo : 'lendo…'} ligado={pronto && ledEnvios.ligado} alerta={pronto && ledEnvios.alerta} />
      </ol>

      {pronto ? (
        <section aria-label="Precisa de você">
          <h2 className="text-[21px] font-semibold text-slate-900">{acoes.length || failures.length ? 'Precisa de você' : 'Nada precisa de você agora'}</h2>
          {acoes.length || failures.length ? (
            <ul className="hx-alertas">
              {acoes.map((alert, i) => (
                <li key={`${alert.type}-${i}`} data-tom={alert.level}>
                  <i aria-hidden="true" /><span>{legivel(alert.message)}</span>
                  {alert.cta?.href ? <Link href={alert.cta.href} className="hx-liga">{alert.cta.label}</Link> : null}
                  {alert.dismissKey ? <button type="button" className="hx-liga" onClick={() => handleDismissAlert(alert.dismissKey)} aria-label="Ocultar alerta" data-fechar>×</button> : null}
                </li>
              ))}
              {failures.map((log) => {
                const tipo = nomeDoEnvio(log);
                return (
                  <li key={log.id} data-tom="critical" data-falha>
                    <i aria-hidden="true" /><b>{log.recipient_name || log.metadata?.recipient_name || log.metadata?.recipientName || formatarTelefone(log.recipient_number)}</b>
                    <button type="button" className="hx-liga" onClick={() => handleRetry(log.id)} disabled={loadingId === log.id}>{loadingId === log.id ? 'Reenviando…' : 'Reenviar'}</button>
                    <small>{[tipo, dataCurta(log.created_at)].filter(Boolean).join(' · ')}{log.error_message ? <span data-erro>{log.error_message}</span> : null}</small>
                  </li>
                );
              })}
            </ul>
          ) : null}
          {failures.length ? null : <p className="mt-1 text-[16px] text-slate-500">{systemState === 'configuration_pending_critical' ? 'O bloqueio atual é de configuração, não de envio.' : 'Os envios recentes passaram sem erro.'}</p>}
          {pronto && agendador && !agendador.parado ? <p className="mt-1 text-[16px] text-slate-500">{agendador.texto}</p> : null}
          <div className="hx-acoes">
            <Link href="/automacoes/logs" className="hx-liga">Ver todos os envios</Link>
            {acoes.length > 1 ? <button type="button" className="hx-liga" onClick={hideVisualAlerts}>Ocultar alertas</button> : null}
            {hasHiddenAlerts ? <button type="button" className="hx-liga" onClick={restoreHiddenAlerts}>Reexibir alertas</button> : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
