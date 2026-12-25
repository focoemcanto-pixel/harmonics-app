import { cache } from 'react';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import { buildDashboardSummary } from '@/lib/dashboard/dashboard-summary';
import {
  DASHBOARD_EVENTS_SELECT,
  DASHBOARD_ROW_LIMIT,
  getDashboardDateWindow,
  getSaoPauloTodayISO,
} from '@/lib/dashboard/dashboard-data.mjs';
import { calculateFinancialSummary } from '@/lib/finance/calculateFinancialSummary';

// Mesmas consultas e mesmo processamento da Hoje no cliente, feitos no servidor com a sessão do
// próprio usuário (cookie → RLS do Supabase). Nada é guardado em cache compartilhado: a rota é
// dinâmica e cada chamada usa o cookie da requisição. O token nunca vai para o HTML; só os dados.
const PRECONTRACTS = 'id, created_at, event_id, event_date, status, client_name, notes, public_token';
const CONTRACTS = 'id, created_at, event_id, precontract_id, event_date, status, client_name, public_token, raw_payload';
const EVENT_MUSICIANS = 'id, created_at, status';
const REPERTOIRE = 'id, created_at, event_id, status, is_locked, submitted_at';
const ADJUSTMENTS = 'id, created_at, precontract_id, status';
const PAYMENTS = 'id, event_id, status, payment_date, created_at, amount';
const HEAVY_LIMIT = 30;

const PENDENTE_VALIDACAO = new Set(['em_analise', 'em análise', 'analysis', 'analyzing', 'pending_admin_validation', 'admin_review',
  'pending_confirmation', 'aguardando_validacao', 'aguardando validação', 'pendente_validacao']);

function doMes(rows, campo, ref) {
  return rows.filter((r) => {
    const v = r?.[campo]; if (!v) return false;
    const d = new Date(`${v}T00:00:00`);
    return !Number.isNaN(d.getTime()) && d.getMonth() === ref.getMonth() && d.getFullYear() === ref.getFullYear();
  });
}

async function clienteDoUsuario() {
  const url = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const anon = String(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  if (!url || !anon) return null;
  const store = await cookies();
  return createServerClient(url, anon, {
    cookies: { getAll: () => store.getAll(), setAll: () => {} }, // só leitura: a renovação fica com o cliente
  });
}

// Usuário validado no servidor (getUser confere o token no Auth, não confia só no cookie).
// cache() do React: uma validação por requisição, mesmo chamada no layout e na página.
export const usuarioDoServidor = cache(async () => {
  try {
    const sb = await clienteDoUsuario();
    if (!sb) return { sb: null, user: null };
    const { data, error } = await sb.auth.getUser();
    if (error || !data?.user) return { sb, user: null };
    return { sb, user: data.user };
  } catch {
    return { sb: null, user: null };
  }
});

// Abertura fria (ícone do iPhone): a validação no Auth e as consultas correm juntas, em vez de uma depois da outra.
// É seguro porque as consultas já passam pela RLS (o banco confere a assinatura do JWT do cookie), e a leitura só é
// entregue se o Auth confirmar o usuário (sessão revogada ou expirada: nada é entregue). Economiza uma ida ao Auth.
export async function carregarDashboardDoUsuario({ cliente = clienteDoUsuario, usuario = usuarioDoServidor } = {}) {
  try {
    const sb = await cliente();
    if (!sb) return null;
    const leitura = carregarDashboardServidor(sb, null).catch(() => null);
    const { user } = await usuario();
    if (!user) return null;
    const dados = await leitura;
    return dados ? { ...dados, ownerId: user.id } : null;
  } catch {
    return null;
  }
}

export async function carregarDashboardServidor(sb, userId) {
  const { startISO, endISO } = getDashboardDateWindow(getSaoPauloTodayISO());
  const janela = (c) => `${c}.is.null,and(${c}.gte.${startISO},${c}.lte.${endISO})`;
  const dados = (r) => (r.status === 'fulfilled' && !r.value?.error && Array.isArray(r.value?.data) ? r.value.data : null);

  const [ev, ct, pc, pg, mu, rp, aj, an] = await Promise.allSettled([
    sb.from('events').select(DASHBOARD_EVENTS_SELECT, { count: 'exact' }).gte('event_date', startISO).lte('event_date', endISO).order('event_date', { ascending: false }).limit(DASHBOARD_ROW_LIMIT),
    sb.from('contracts').select(CONTRACTS, { count: 'exact' }).or(janela('event_date')).order('created_at', { ascending: false }).limit(DASHBOARD_ROW_LIMIT),
    sb.from('precontracts').select(PRECONTRACTS, { count: 'exact' }).or(janela('event_date')).order('created_at', { ascending: false }).limit(DASHBOARD_ROW_LIMIT),
    sb.from('payments').select(PAYMENTS, { count: 'exact' }).or(janela('payment_date')).order('created_at', { ascending: false }).limit(DASHBOARD_ROW_LIMIT),
    sb.from('event_musicians').select(EVENT_MUSICIANS).order('created_at', { ascending: false }).limit(HEAVY_LIMIT),
    sb.from('repertoire_config').select(REPERTOIRE).order('created_at', { ascending: false }).limit(HEAVY_LIMIT),
    sb.from('contract_adjustment_requests').select(ADJUSTMENTS).order('created_at', { ascending: false }).limit(HEAVY_LIMIT),
    sb.from('events').select('id, client_name, event_date').eq('antesala_request_status', 'pending').eq('antesala_requested_by_client', true).order('event_date', { ascending: true }),
  ]);

  // Qualquer bloco principal falhou: devolve null e a tela segue o caminho normal no cliente.
  const events = dados(ev), contracts = dados(ct), precontracts = dados(pc), payments = dados(pg);
  if (!events || !contracts || !precontracts || !payments) return null;
  const eventMusicians = dados(mu) || [], repertoireConfigs = dados(rp) || [], adjustments = dados(aj) || [];

  const porId = new Map(events.map((e) => [String(e.id), e]));
  const pend = payments.filter((p) => PENDENTE_VALIDACAO.has(String(p?.status || '').trim().toLowerCase()));
  const urgente = pend.slice().sort((a, b) => new Date(a.created_at || a.payment_date || 0) - new Date(b.created_at || b.payment_date || 0))[0];
  const ue = urgente ? porId.get(String(urgente.event_id)) : null;

  const ref = new Date();
  const monthlyFinanceEvents = doMes(events, 'event_date', ref);
  const monthlyFinancialSummary = calculateFinancialSummary(monthlyFinanceEvents, doMes(payments, 'payment_date', ref), { onError: () => {} });
  const summary = buildDashboardSummary(events, contracts, precontracts, eventMusicians, repertoireConfigs, adjustments, { monthlyFinanceEvents, monthlyFinancialSummary });

  return {
    ownerId: userId,
    geradoEm: Date.now(),
    events, contracts, precontracts, eventMusicians, repertoireConfigs, summary,
    antesalaRequests: dados(an),
    pendingPaymentValidation: { total: pend.length, urgentClientName: ue?.client_name || '', urgentEventDate: ue?.event_date || '', urgentEventId: ue?.id || '' },
  };
}
