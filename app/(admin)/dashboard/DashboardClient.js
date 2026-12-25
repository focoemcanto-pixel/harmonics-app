'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import AdminShell from '@/components/layout/AdminShell';
import DashboardPrimaryKpis from '@/components/dashboard/DashboardPrimaryKpis';
import DashboardSecondaryKpis from '@/components/dashboard/DashboardSecondaryKpis';
import { carregarSupabase } from '@/lib/supabase-sob-demanda';
import { donoDaSessao, geracaoDosDados, registrarCache } from '@/lib/cache-sessao';
import { buildDashboardSummary } from '@/lib/dashboard/dashboard-summary';
import {
  DASHBOARD_EVENTS_SELECT,
  DASHBOARD_ROW_LIMIT,
  detectTruncation,
  getDashboardDateWindow,
  getSaoPauloTodayISO,
} from '@/lib/dashboard/dashboard-data.mjs';
import { calculateFinancialSummary } from '@/lib/finance/calculateFinancialSummary';
import { logWarn, reportError } from '@/lib/observability/client-log';
import { useAuth } from '@/contexts/AuthContext';
import Hoje from '@/components/hoje/Hoje';

// A área de espera própria impede que abrir um indicador reinicie a tela inteira.
const Espera = () => <div className="hx-skeleton h-40 rounded-[12px]" />;
const DashboardRevenueChart = dynamic(() => import('@/components/dashboard/DashboardRevenueChart'), { loading: Espera });
const DashboardFinanceBreakdown = dynamic(() => import('@/components/dashboard/DashboardFinanceBreakdown'), { loading: Espera });
const DashboardOperationsRadar = dynamic(() => import('@/components/dashboard/DashboardOperationsRadar'), { loading: Espera });
const DashboardUpcomingEvents = dynamic(() => import('@/components/dashboard/DashboardUpcomingEvents'), { loading: Espera });

const DASHBOARD_PRECONTRACTS_SELECT =
  'id, created_at, event_id, event_date, status, client_name, notes, public_token';
const DASHBOARD_CONTRACTS_SELECT =
  'id, created_at, event_id, precontract_id, event_date, status, client_name, public_token, raw_payload';
const DASHBOARD_EVENT_MUSICIANS_SELECT = 'id, created_at, status';
const DASHBOARD_REPERTOIRE_CONFIG_SELECT = 'id, created_at, event_id, status, is_locked, submitted_at';
const DASHBOARD_ADJUSTMENT_REQUESTS_SELECT = 'id, created_at, precontract_id, status';
const DASHBOARD_PAYMENTS_SELECT = 'id, event_id, status, payment_date, created_at, amount';
const DASHBOARD_HEAVY_FETCH_LIMIT = 30;

const DASHBOARD_CACHE_TTL_MS = 60 * 1000;
let dashboardMemoryCache = null;
// Esvaziado quando a identidade da sessão muda (lib/cache-sessao).
registrarCache(() => { dashboardMemoryCache = null; });
// Atividade recente (últimas automações): mesma regra, só na memória da aba e presa à identidade.
let atividadeCache = null;
registrarCache(() => { atividadeCache = null; });
function atividadeEmCache() {
  const dono = donoDaSessao();
  return dono && atividadeCache && atividadeCache.dono === dono ? atividadeCache : null;
}

// Há leitura da Hoje nesta aba? O carregamento da rota mostra essa leitura em vez do esqueleto.
export function temLeituraDaHoje() {
  return Boolean(dashboardMemoryCache && dashboardMemoryCache.ownerId);
}

// A leitura mais nova entre a do servidor (inicial) e a da memória, da mesma pessoa.
function escolherBase(inicial) {
  const mem = dashboardMemoryCache;
  if (!mem) return inicial;
  if (!inicial) return mem;
  if (mem.ownerId !== inicial.ownerId) return inicial;
  return (mem.updatedAt || 0) > (inicial.geradoEm || 0) ? mem : inicial;
}

function filterRowsByMonth(rows = [], dateField, referenceDate = new Date()) {
  const month = referenceDate.getMonth();
  const year = referenceDate.getFullYear();

  return rows.filter((row) => {
    const value = row?.[dateField];
    if (!value) return false;

    const parsed = new Date(`${value}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return false;

    return parsed.getMonth() === month && parsed.getFullYear() === year;
  });
}

export function DashboardLoading() {
  // Mesmo palco do artefato Instrumento enquanto o dia carrega (fundo, visor, dial e tecla no lugar).
  return (
    <div className="hxi nv" data-instrumento="" role="status" aria-label="Carregando o dia">
      <div id="fundo" aria-hidden="true"><i /></div>
      <div className="mesa"><div className="esq">
        <div className="cabe"><p className="hxi-h1">Harmonics<span>&nbsp;</span></p></div>
        <section className="hero"><div id="cena"><div className="dial parado" aria-hidden="true"><div className="brilho" /><div className="base" /><div className="botao"><div className="topo" /><i className="ind" /></div></div></div><div className="tx"><p className="q">Carregando o dia…</p></div></section>
        <div className="novo hxi-espera" aria-hidden="true" />
      </div></div>
    </div>
  );
}

function timeAgo(date) {
  if (!date) return '--';

  const diff = (Date.now() - new Date(date)) / 1000;

  if (diff < 60) return 'agora';
  if (diff < 3600) return `há ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `há ${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `há ${Math.floor(diff / 86400)}d`;

  return new Date(date).toLocaleDateString('pt-BR', {
    day: 'numeric',
    month: 'short',
  });
}

function isPendingPaymentValidationStatus(status) {
  const raw = String(status || '').trim().toLowerCase();
  return [
    'em_analise',
    'em análise',
    'analysis',
    'analyzing',
    'pending_admin_validation',
    'admin_review',
    'pending_confirmation',
    'aguardando_validacao',
    'aguardando validação',
    'pendente_validacao',
  ].includes(raw);
}

function ActivityItem({ activity }) {
  return (
    <div className="flex items-start gap-3 hover:bg-slate-50 p-2 rounded-lg transition-colors">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${activity.bgColor}`}>
        <activity.icon className={`w-5 h-5 ${activity.iconColor}`} aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-slate-900">
          {activity.title}
        </p>
        <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">
          {activity.description || 'Sem detalhes'}
        </p>
      </div>
      <span className="text-xs text-slate-500 flex-shrink-0">
        {timeAgo(activity.timestamp)}
      </span>
    </div>
  );
}

function CheckCircleIcon({ className, ...props }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
      <path d="M22 11.08V12a10 10 0 11-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}

function XCircleIcon({ className, ...props }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
      <circle cx="12" cy="12" r="10" />
      <line x1="15" y1="9" x2="9" y2="15" />
      <line x1="9" y1="9" x2="15" y2="15" />
    </svg>
  );
}

function ClockIcon({ className, ...props }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} {...props}>
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

const quickActions = [
  {
    label: 'Novo Evento',
    href: '/eventos',
    color: 'violet',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6" aria-hidden="true">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
        <line x1="12" y1="15" x2="12" y2="19" />
        <line x1="10" y1="17" x2="14" y2="17" />
      </svg>
    ),
  },
  {
    label: 'Painel de Membros',
    href: '/membro',
    color: 'blue',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6" aria-hidden="true">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    label: 'Novo Pré-contrato',
    href: '/pre-contratos',
    color: 'blue',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6" aria-hidden="true">
        <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
        <polyline points="14 2 14 8 20 8" />
        <line x1="16" y1="13" x2="8" y2="13" />
        <line x1="16" y1="17" x2="8" y2="17" />
        <polyline points="10 9 9 9 8 9" />
      </svg>
    ),
  },
  {
    label: 'Escalas',
    href: '/escalas',
    color: 'emerald',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6" aria-hidden="true">
        <path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2" />
        <rect x="9" y="3" width="6" height="4" rx="1" ry="1" />
        <line x1="9" y1="12" x2="15" y2="12" />
        <line x1="9" y1="16" x2="13" y2="16" />
      </svg>
    ),
  },
  {
    label: 'Enviar Convites',
    href: '/convites',
    color: 'amber',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6" aria-hidden="true">
        <line x1="22" y1="2" x2="11" y2="13" />
        <polygon points="22 2 15 22 11 13 2 9 22 2" />
      </svg>
    ),
  },
  {
    label: 'Ver Automações',
    href: '/automacoes',
    color: 'purple',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6" aria-hidden="true">
        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
      </svg>
    ),
  },
  {
    label: 'Pagamentos',
    href: '/pagamentos',
    color: 'green',
    icon: (
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-6 h-6" aria-hidden="true">
        <line x1="12" y1="1" x2="12" y2="23" />
        <path d="M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" />
      </svg>
    ),
  },
];

export default function DashboardPage({ inicial = null }) {
  // Dados já carregados no servidor (sessão do próprio usuário, RLS): a 1ª pintura já tem conteúdo.
  // O cache de memória recebe a mesma carga para a sincronização silenciosa logo depois.
  // Volta à Hoje: a leitura do servidor pode ser mais velha que a da memória (cache do roteador); vale a mais nova.
  const [base] = useState(() => escolherBase(inicial));
  if (inicial && base === inicial && typeof window !== 'undefined'
    && (!dashboardMemoryCache || dashboardMemoryCache.ownerId !== inicial.ownerId || (dashboardMemoryCache.updatedAt || 0) < (inicial.geradoEm || 0))) {
    dashboardMemoryCache = { ...inicial, updatedAt: inicial.geradoEm || Date.now() };
  }
  const { profile, user } = useAuth();
  const firstName = String(profile?.name || user?.user_metadata?.name || '').trim().split(/\s+/)[0] || '';
  const [events, setEvents] = useState(() => base?.events ?? []);
  const [antesalaRequests, setAntesalaRequests] = useState(() => base?.antesalaRequests ?? []);
  const [contracts, setContracts] = useState(() => base?.contracts ?? []);
  const [precontracts, setPrecontracts] = useState(() => base?.precontracts ?? []);
  const [, setRepertoireConfigs] = useState([]);
  const [summary, setSummary] = useState(() => base?.summary ?? null);
  const [pendingPaymentValidation, setPendingPaymentValidation] = useState(() => base?.pendingPaymentValidation ?? {
    total: 0,
    urgentClientName: '',
    urgentEventDate: '',
    urgentEventId: '',
  });
  const [carregando, setCarregando] = useState(!base);
  // Depois que a Hoje já mostrou dados, recarregar é silencioso: trocar pelo esqueleto desmontava a
  // Hoje inteira (refazia consultas, relógio e animações) logo após a hidratação e a cada "Ler de novo".
  const jaMostrou = useRef(Boolean(base));
  const [erro, setErro] = useState('');
  const [activities, setActivities] = useState(() => atividadeEmCache()?.itens ?? []);
  const [activitiesLoading, setActivitiesLoading] = useState(() => !atividadeEmCache());
  const [partialDataWarning, setPartialDataWarning] = useState('');
  const [secondaryReady, setSecondaryReady] = useState(Boolean(base));
  const [heavyReady, setHeavyReady] = useState(Boolean(base));
  const [reloadKey, setReloadKey] = useState(0);

  const todayISO = useMemo(() => getSaoPauloTodayISO(), []);

  const eventosHoje = useMemo(
    () => events.filter((e) => e.event_date === todayISO).length,
    [events, todayISO]
  );

  const healthScore = useMemo(() => {
    if (!summary) return null;
    return Math.min(100, Math.round(
      ((summary.eventosMes > 0 ? 1 : 0) * 40) +
      (summary.contratosPendentes === 0 ? 30 : Math.max(0, 30 - summary.contratosPendentes * 5)) +
      (summary.escalasPendentes === 0 ? 30 : Math.max(0, 30 - summary.escalasPendentes * 3))
    ));
  }, [summary]);

  const eventosPagos = useMemo(
    () => events.filter((e) => e.status === 'done' || e.status === 'Pago').length,
    [events]
  );

  const completionRate = useMemo(() => {
    const total = summary?.eventosMes ?? 0;
    if (total === 0) return null;
    return Math.min(100, Math.round((eventosPagos / total) * 100));
  }, [eventosPagos, summary]);

 useEffect(() => {
  async function carregarDashboard() {
    // Gravações (de qualquer tela) depois deste ponto deixam esta leitura velha.
    const geracaoInicio = geracaoDosDados();
    try {
      const supabase = await carregarSupabase();
      setErro('');
      setPartialDataWarning('');
      if (!jaMostrou.current) {
        setCarregando(true);
        setSecondaryReady(false);
        setHeavyReady(false);
      }

      // Cache curto para navegação interna, válido só para a mesma sessão/usuário
      // (logout + login de outra conta na mesma aba não reaproveita dados).
      const { data: cacheSession } = await supabase.auth.getSession();
      const cacheOwnerId = cacheSession?.session?.user?.id || null;
      if (
        dashboardMemoryCache &&
        cacheOwnerId &&
        dashboardMemoryCache.ownerId === cacheOwnerId &&
        Date.now() - dashboardMemoryCache.updatedAt < DASHBOARD_CACHE_TTL_MS
      ) {
        setEvents(dashboardMemoryCache.events);
        setContracts(dashboardMemoryCache.contracts);
        setPrecontracts(dashboardMemoryCache.precontracts);
        setRepertoireConfigs(dashboardMemoryCache.repertoireConfigs);
        setSummary(dashboardMemoryCache.summary);
        if (dashboardMemoryCache.antesalaRequests) setAntesalaRequests(dashboardMemoryCache.antesalaRequests);
        if (dashboardMemoryCache.pendingPaymentValidation) setPendingPaymentValidation(dashboardMemoryCache.pendingPaymentValidation);
        setSecondaryReady(true);
        setHeavyReady(true);
        setCarregando(false);
        // Volta à Hoje dentro da validade, com a leitura do próprio navegador e sem gravação desde então:
        // nada a sincronizar (antes refazia as 8 consultas a cada troca de aba).
        if (dashboardMemoryCache.origem === 'cliente' && dashboardMemoryCache.geracao === geracaoInicio) return;
      }

      // Consultas independentes começam juntas; o processamento continua em etapas para
      // priorizar o conteúdo principal (antes eram 3 ondas sequenciais de rede).
      const antesalaRequestsPromise = supabase.from('events')
        .select('id, client_name, event_date')
        .eq('antesala_request_status', 'pending').eq('antesala_requested_by_client', true)
        .order('event_date', { ascending: true });
      const heavyResultsPromise = Promise.allSettled([
        supabase
          .from('event_musicians')
          .select(DASHBOARD_EVENT_MUSICIANS_SELECT)
          .order('created_at', { ascending: false })
          .limit(DASHBOARD_HEAVY_FETCH_LIMIT),
        supabase
          .from('repertoire_config')
          .select(DASHBOARD_REPERTOIRE_CONFIG_SELECT)
          .order('created_at', { ascending: false })
          .limit(DASHBOARD_HEAVY_FETCH_LIMIT),
        supabase
          .from('contract_adjustment_requests')
          .select(DASHBOARD_ADJUSTMENT_REQUESTS_SELECT)
          .order('created_at', { ascending: false })
          .limit(DASHBOARD_HEAVY_FETCH_LIMIT),
      ]);

      // Janela por data exibida (não por created_at): gráfico de 6 meses + mês seguinte.
      const { startISO, endISO } = getDashboardDateWindow(getSaoPauloTodayISO());
      const inWindowOrUndated = (column) =>
        `${column}.is.null,and(${column}.gte.${startISO},${column}.lte.${endISO})`;

      const primaryResults = await Promise.allSettled([
        supabase
          .from('events')
          .select(DASHBOARD_EVENTS_SELECT, { count: 'exact' })
          .gte('event_date', startISO)
          .lte('event_date', endISO)
          .order('event_date', { ascending: false })
          .limit(DASHBOARD_ROW_LIMIT),
        supabase
          .from('contracts')
          .select(DASHBOARD_CONTRACTS_SELECT, { count: 'exact' })
          .or(inWindowOrUndated('event_date'))
          .order('created_at', { ascending: false })
          .limit(DASHBOARD_ROW_LIMIT),
        supabase
          .from('precontracts')
          .select(DASHBOARD_PRECONTRACTS_SELECT, { count: 'exact' })
          .or(inWindowOrUndated('event_date'))
          .order('created_at', { ascending: false })
          .limit(DASHBOARD_ROW_LIMIT),
        supabase
          .from('payments')
          .select(DASHBOARD_PAYMENTS_SELECT, { count: 'exact' })
          .or(inWindowOrUndated('payment_date'))
          .order('created_at', { ascending: false })
          .limit(DASHBOARD_ROW_LIMIT),
      ]);

      const eventsRes =
        primaryResults[0].status === 'fulfilled' ? primaryResults[0].value : { data: [], error: null };
      const contractsRes =
        primaryResults[1].status === 'fulfilled' ? primaryResults[1].value : { data: [], error: null };
      const precontractsRes =
        primaryResults[2].status === 'fulfilled' ? primaryResults[2].value : { data: [], error: null };
      const paymentsRes =
        primaryResults[3].status === 'fulfilled' ? primaryResults[3].value : { data: [], error: null };

      const failedPrimaryBlocks = [];
      if (eventsRes.error) {
        failedPrimaryBlocks.push('eventos');
        logWarn('dashboard', 'events falhou', eventsRes.error);
      }
      if (contractsRes.error) {
        failedPrimaryBlocks.push('contratos');
        logWarn('dashboard', 'contracts falhou', contractsRes.error);
      }
      if (precontractsRes.error) {
        failedPrimaryBlocks.push('pré-contratos');
        logWarn('dashboard', 'precontracts falhou', precontractsRes.error);
      }
      if (paymentsRes.error) {
        failedPrimaryBlocks.push('pagamentos');
        logWarn('dashboard', 'payments falhou', paymentsRes.error);
      }

      // Sincronização silenciosa que falha não apaga a última leitura boa (do servidor ou da
      // sincronização anterior, do mesmo usuário): mantém os dados e mostra o aviso com "Ler de novo".
      const ultimaBoa = dashboardMemoryCache && cacheOwnerId && dashboardMemoryCache.ownerId === cacheOwnerId ? dashboardMemoryCache : null;
      if (failedPrimaryBlocks.length > 0 && ultimaBoa) {
        setPartialDataWarning(`Não foi possível atualizar agora (${failedPrimaryBlocks.join(', ')}). Mostrando a última leitura.`);
        setSecondaryReady(true);
        setHeavyReady(true);
        return;
      }

      // Truncamento só registrado em log aqui; o aviso na tela é mudança de UI (patch separado).
      [['events', eventsRes], ['contracts', contractsRes], ['precontracts', precontractsRes], ['payments', paymentsRes]].forEach(
        ([name, res]) => {
          const t = detectTruncation({ rows: Array.isArray(res.data) ? res.data.length : 0, count: res.count });
          if (t.truncated) logWarn('dashboard', `${name} truncado: ${t.read} de ${t.total ?? `>=${DASHBOARD_ROW_LIMIT}`}`);
        }
      );

      const eventsData = Array.isArray(eventsRes.data) ? eventsRes.data : [];
      const contractsData = Array.isArray(contractsRes.data) ? contractsRes.data : [];
      const precontractsData = Array.isArray(precontractsRes.data) ? precontractsRes.data : [];
      const paymentsData = Array.isArray(paymentsRes.data) ? paymentsRes.data : [];

      setEvents(eventsData);
      const antesalaRequestsResult = await antesalaRequestsPromise;
      const antesalaRequestsData = antesalaRequestsResult.error ? null : antesalaRequestsResult.data || [];
      if (antesalaRequestsData) setAntesalaRequests(antesalaRequestsData);
      else logWarn('dashboard', 'Solicitações de antessala indisponíveis', antesalaRequestsResult.error);

      setContracts(contractsData);
      setPrecontracts(precontractsData);
      setSecondaryReady(true);

      const eventsById = new Map(eventsData.map((eventItem) => [String(eventItem.id), eventItem]));
      const pendingValidationRows = paymentsData.filter((entry) =>
        isPendingPaymentValidationStatus(entry?.status)
      );
      const urgentPending = pendingValidationRows
        .slice()
        .sort(
          (a, b) =>
            new Date(a.created_at || a.payment_date || 0).getTime() -
            new Date(b.created_at || b.payment_date || 0).getTime()
        )[0];
      const urgentEvent = urgentPending ? eventsById.get(String(urgentPending.event_id)) : null;

      const nextPendingPaymentValidation = {
        total: pendingValidationRows.length,
        urgentClientName: urgentEvent?.client_name || '',
        urgentEventDate: urgentEvent?.event_date || '',
        urgentEventId: urgentEvent?.id || '',
      };
      setPendingPaymentValidation(nextPendingPaymentValidation);

      const heavyResults = await heavyResultsPromise;
      const eventMusiciansRes =
        heavyResults[0].status === 'fulfilled' ? heavyResults[0].value : { data: [], error: null };
      const repertoireConfigsRes =
        heavyResults[1].status === 'fulfilled' ? heavyResults[1].value : { data: [], error: null };
      const adjustmentRequestsRes =
        heavyResults[2].status === 'fulfilled' ? heavyResults[2].value : { data: [], error: null };

      const failedHeavyBlocks = [];
      if (eventMusiciansRes.error) {
        failedHeavyBlocks.push('escalas');
        logWarn('dashboard', 'event_musicians falhou', eventMusiciansRes.error);
      }
      if (repertoireConfigsRes.error) {
        failedHeavyBlocks.push('repertórios');
        logWarn('dashboard', 'repertoire_config falhou', repertoireConfigsRes.error);
      }
      if (adjustmentRequestsRes.error) {
        failedHeavyBlocks.push('ajustes');
        logWarn('dashboard', 'contract_adjustment_requests falhou', adjustmentRequestsRes.error);
      }
      if (failedPrimaryBlocks.length > 0 || failedHeavyBlocks.length > 0) {
        setPartialDataWarning(
          `Alguns blocos foram carregados parcialmente (${[...failedPrimaryBlocks, ...failedHeavyBlocks].join(', ')}).`
        );
      }

      const eventMusiciansData = Array.isArray(eventMusiciansRes.data) ? eventMusiciansRes.data : [];
      const repertoireConfigsData = Array.isArray(repertoireConfigsRes.data) ? repertoireConfigsRes.data : [];
      const adjustmentRequestsData = Array.isArray(adjustmentRequestsRes.data)
        ? adjustmentRequestsRes.data
        : [];

      setRepertoireConfigs(repertoireConfigsData);
      setHeavyReady(true);

      const monthStart = new Date();
      const monthlyFinanceEvents = filterRowsByMonth(eventsData, 'event_date', monthStart);
      const monthlyFinancePayments = filterRowsByMonth(paymentsData, 'payment_date', monthStart);
      const monthlyFinancialSummary = calculateFinancialSummary(
        monthlyFinanceEvents,
        monthlyFinancePayments,
        {
          onError: (message, data) => console.error(message, data),
        }
      );

      const nextSummary = buildDashboardSummary(
        eventsData,
        contractsData,
        precontractsData,
        eventMusiciansData,
        repertoireConfigsData,
        adjustmentRequestsData,
        {
          monthlyFinanceEvents,
          monthlyFinancialSummary,
        }
      );
      setSummary(nextSummary);
      dashboardMemoryCache = {
        ownerId: cacheOwnerId,
        updatedAt: Date.now(),
        origem: 'cliente',
        geracao: geracaoInicio,
        events: eventsData,
        contracts: contractsData,
        precontracts: precontractsData,
        eventMusicians: eventMusiciansData,
        repertoireConfigs: repertoireConfigsData,
        summary: nextSummary,
        antesalaRequests: antesalaRequestsData,
        pendingPaymentValidation: nextPendingPaymentValidation,
      };
    } catch (error) {
      reportError('dashboard.load', error);
      setErro(error?.message || 'Não foi possível carregar o dashboard.');
      // Com dados já na tela, o erro vira aviso e a última leitura fica (nunca troca por vazio).
      if (jaMostrou.current) return;
      setEvents([]);
      setContracts([]);
      setPrecontracts([]);
      setRepertoireConfigs([]);
      setSummary(buildDashboardSummary([], [], [], [], [], []));
      setPendingPaymentValidation({
        total: 0,
        urgentClientName: '',
        urgentEventDate: '',
        urgentEventId: '',
      });
    } finally {
      setCarregando(false);
      jaMostrou.current = true;
    }
  }

  // Leitura que acabou de vir do servidor (sessão validada + RLS): a confirmação pelo navegador espera a página
  // assentar, em vez de disputar a rede com o 1º toque (8 consultas + atividade logo na abertura).
  const sincronizar = () => { carregarDashboard(); fetchRecentActivity(); };
  const semeadaPeloServidor = reloadKey === 0 && dashboardMemoryCache && !dashboardMemoryCache.origem;
  if (!semeadaPeloServidor || typeof window === 'undefined') {
    sincronizar();
    return undefined;
  }
  let ocioso = null;
  const espera = window.setTimeout(() => {
    if ('requestIdleCallback' in window) ocioso = window.requestIdleCallback(sincronizar, { timeout: 3000 });
    else sincronizar();
  }, 2000);
  return () => {
    window.clearTimeout(espera);
    if (ocioso !== null) window.cancelIdleCallback?.(ocioso);
  };
}, [reloadKey]);
  async function fetchRecentActivity() {
  try {
    const emCache = atividadeEmCache();
    const inicio = geracaoDosDados();
    if (emCache && Date.now() - emCache.em < DASHBOARD_CACHE_TTL_MS && emCache.geracao === inicio) {
      setActivities(emCache.itens);
      setActivitiesLoading(false);
      return;
    }
    if (!emCache) setActivitiesLoading(true);
    const guardar = (itens) => { atividadeCache = { dono: donoDaSessao(), itens, em: Date.now(), geracao: inicio }; };
    const res = await fetch('/api/automation/logs?limit=6&sort=desc');

    if (!res.ok) {
      logWarn('dashboard', 'Não foi possível carregar logs agora, exibindo vazio');
      setActivities([]);
      return;
    }

    const payload = await res.json();

    const logs = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.logs)
      ? payload.logs
      : [];

    if (logs.length === 0) {
      setActivities([]);
      guardar([]);
      return;
    }

    const mapped = logs.map((log, idx) => ({
      id: log.id || `log-${log.created_at || idx}-${idx}`,
      icon:
        log.status === 'sent'
          ? CheckCircleIcon
          : log.status === 'failed'
          ? XCircleIcon
          : ClockIcon,
      iconColor:
        log.status === 'sent'
          ? 'text-emerald-600'
          : log.status === 'failed'
          ? 'text-red-600'
          : 'text-amber-600',
      bgColor:
        log.status === 'sent'
          ? 'bg-emerald-100'
          : log.status === 'failed'
          ? 'bg-red-100'
          : 'bg-amber-100',
      title:
        log.status === 'sent'
          ? 'Automação enviada'
          : log.status === 'failed'
          ? 'Falha na automação'
          : 'Automação pendente',
      description:
        log.status === 'sent'
          ? `Mensagem enviada para ${log.recipient_number || 'destinatário'}`
          : log.error_message || 'Erro desconhecido',
      timestamp: log.created_at,
    }));

    const sorted = mapped
      .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))
      .slice(0, 6);

    setActivities(sorted);
    guardar(sorted);
  } catch (error) {
    reportError('dashboard.activities', error);
    setActivities([]);
  } finally {
    setActivitiesLoading(false);
  }
}

  return (
    <AdminShell pageTitle="Hoje" activeItem="dashboard">
      {carregando ? (
        <DashboardLoading />
      ) : (
        <Hoje
          firstName={firstName}
          events={events}
          summary={summary}
          erro={erro}
          parcial={partialDataWarning}
          pronto={heavyReady}
          antesalas={antesalaRequests}
          validacao={pendingPaymentValidation}
          activities={activities}
          activitiesLoading={activitiesLoading}
          recarga={reloadKey}
          onRecarregar={() => { dashboardMemoryCache = null; atividadeCache = null; setReloadKey((current) => current + 1); }}
          atalhos={quickActions}
          indicadores={erro ? <p className="hx-vazio">Sem leitura dos indicadores agora.</p> : (
            <div className="space-y-5">
              <p className="text-[17px] text-slate-500">
                Saúde da operação {healthScore === null ? '–' : `${healthScore}%`}. {eventosHoje === 1 ? '1 show hoje' : `${eventosHoje} shows hoje`}. {completionRate === null ? 'Sem eventos concluídos no mês.' : `${completionRate}% dos eventos do mês concluídos.`}
              </p>
              <DashboardPrimaryKpis summary={summary} />
              {secondaryReady ? <DashboardSecondaryKpis summary={summary} /> : <div className="h-[148px] hx-skeleton rounded-[12px]" />}
              {heavyReady ? (
                <>
                  <details className="hx-indice"><summary>Receita e lucro por mês</summary><DashboardRevenueChart events={events} /></details>
                  <details className="hx-indice"><summary>Composição do mês</summary><DashboardFinanceBreakdown summary={summary} /></details>
                  <details className="hx-indice"><summary>Radar da operação</summary><DashboardOperationsRadar summary={summary} /></details>
                  <details className="hx-indice"><summary>Contratos dos próximos shows</summary><DashboardUpcomingEvents events={events} contracts={contracts} precontracts={precontracts} /></details>
                </>
              ) : <div className="h-[220px] hx-skeleton rounded-[12px]" />}
              <details className="hx-indice">
                <summary>Atividade recente</summary>
                {activitiesLoading ? <div className="h-24 hx-skeleton rounded-[12px]" /> : activities.length ? <div className="space-y-3">{activities.map((activity) => <ActivityItem key={activity.id} activity={activity} />)}</div> : <p className="hx-vazio">Nenhum envio recente.</p>}
                <Link href="/automacoes/logs" className="hx-liga">Ver tudo</Link>
              </details>
            </div>
          )}
        />
      )}
    </AdminShell>
  );
}
