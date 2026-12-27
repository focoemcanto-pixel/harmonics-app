// Conflito de data na montagem pelo portal: mesmo formato de ocupadosNaData (lib/escalas/painel.mjs), montado com
// a agenda e as escalas que o portal do membro já carregou (o gestor delegado não acessa /api/scales).
import { ocupadosNaData } from './painel.mjs';

export function painelDoPortal(eventos = [], escalas = []) {
  const porEvento = new Map();
  for (const row of Array.isArray(escalas) ? escalas : []) {
    if (row?.is_active === false) continue;
    const id = String(row?.event_id || ''); if (!id) continue;
    if (!porEvento.has(id)) porEvento.set(id, []);
    porEvento.get(id).push({ musician_id: row.musician_id, status: String(row.status || 'pending').toLowerCase() });
  }
  const vistos = new Set();
  return (Array.isArray(eventos) ? eventos : []).filter((e) => {
    const id = String(e?.eventId || e?.id || ''); if (!id || vistos.has(id)) return false; vistos.add(id); return true;
  }).map((e) => {
    const id = String(e.eventId || e.id);
    return { eventId: id, eventDate: e.eventDate || e.event_date || '', eventTime: e.eventTime || e.event_time || '', clientName: e.clientName || e.client_name || 'Evento', items: porEvento.get(id) || [] };
  });
}

export function ocupadosDoPortal(eventos, escalas, eventId) {
  return ocupadosNaData(painelDoPortal(eventos, escalas), eventId);
}
