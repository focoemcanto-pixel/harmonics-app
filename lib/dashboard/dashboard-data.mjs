// Fase 0 (Admin 2.0): helpers puros de dados do dashboard (sem UI).

// Mesmos nomes de custo lidos por calculateFinancialSummary e usados em /eventos e /pagamentos.
export const DASHBOARD_EVENTS_SELECT =
  'id, created_at, event_date, event_time, location_name, status, client_name, agreed_amount, paid_amount, open_amount, profit_amount, musician_cost, sound_cost, extra_transport_cost, other_cost, antesala_requested_by_client, antesala_request_status';

// Teto de segurança por consulta (PostgREST corta em 1000 por padrão); se atingido, é truncamento.
export const DASHBOARD_ROW_LIMIT = 1000;

export const DASHBOARD_TIME_ZONE = 'America/Sao_Paulo';

/** Data de hoje (YYYY-MM-DD) no fuso America/Sao_Paulo. */
export function getSaoPauloTodayISO(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: DASHBOARD_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/**
 * Intervalo de datas que o dashboard exibe: do 1º dia do mês 5 meses atrás
 * (gráfico de 6 meses) até o último dia do mês seguinte (cobre "próximos 7 dias" na virada).
 */
export function getDashboardDateWindow(todayISO) {
  const [y, m] = String(todayISO).split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1 - 5, 1));
  const end = new Date(Date.UTC(y, m + 1, 0)); // último dia do mês seguinte
  const iso = (d) => d.toISOString().slice(0, 10);
  return { startISO: iso(start), endISO: iso(end) };
}

/** Sinaliza truncamento: total conhecido maior que o lido, ou lido == teto. */
export function detectTruncation({ rows = 0, count = null, limit = DASHBOARD_ROW_LIMIT } = {}) {
  const total = typeof count === 'number' ? count : null;
  const truncated = total !== null ? total > rows : rows >= limit;
  return { truncated, read: rows, total };
}
