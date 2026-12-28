import { authorizedEvents, homeScaleCoverage } from './home-model.mjs';

const STORAGE_KEY = 'harmonics:member-home:v1';
// Retomada quente (PWA no iPhone): até 60 min a Home abre do resumo da própria conta e sincroniza em silêncio.
export const MAX_AGE_MS = 60 * 60 * 1000;
const MAX_LENGTH = 128_000;

export function getHomeStorage() {
  try { return window.localStorage; } catch { return null; }
}

export function makeHomeSnapshot({ agendaItems, repertorios, scaleRows, member, resumo }) {
  const scalesByEvent = new Map();
  for (const row of scaleRows) {
    const key = String(row.event_id);
    if (!scalesByEvent.has(key)) scalesByEvent.set(key, []);
    scalesByEvent.get(key).push(row);
  }
  const agenda = authorizedEvents(agendaItems).map(item => {
    const { eventId, clientName, eventDate, eventTime, locationName, formation,
      eventStatus, isDone, isGlobalAgenda, isPersonalInvite, inviteStatus,
      suggestedRoleName, repertoireConfig } = item;
    return { eventId, clientName, eventDate, eventTime, locationName, formation,
      eventStatus, isDone, isGlobalAgenda, isPersonalInvite, inviteStatus,
      suggestedRoleName, homeCoverage: homeScaleCoverage(item, scalesByEvent.get(String(eventId)) || [], member),
      repertoireConfig: repertoireConfig && {
        status: repertoireConfig.status,
        is_locked: repertoireConfig.is_locked === true,
        submitted_at: Boolean(repertoireConfig.submitted_at),
      } };
  });
  const agendaIds = new Set(agenda.map(item => item.eventId));
  return {
    agendaItems: agenda,
    repertorios: repertorios.filter(item => agendaIds.has(item.eventId)).map(({eventId}) => ({eventId})),
    resumo: { pendentes: resumo.pendentes, confirmados: resumo.confirmados, repertorios: resumo.repertorios },
  };
}

export function clearHomeSnapshot(storage) {
  try { storage?.removeItem(STORAGE_KEY); } catch { /* storage may be unavailable */ }
}

export function readHomeSnapshot(storage, { userId, memberId, workspaceId, globalAgenda }, now = Date.now()) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return null;
    if (raw.length > MAX_LENGTH) { clearHomeSnapshot(storage); return null; }
    const entry = JSON.parse(raw);
    if (!entry.workspaceId || (workspaceId && entry.workspaceId !== workspaceId) || entry.userId !== userId || entry.memberId !== memberId ||
        entry.globalAgenda !== globalAgenda || !Number.isFinite(entry.savedAt) ||
        entry.savedAt > now || now - entry.savedAt > MAX_AGE_MS ||
        !Array.isArray(entry.home?.agendaItems) || !Array.isArray(entry.home?.repertorios) || !entry.home?.resumo) {
      clearHomeSnapshot(storage);
      return null;
    }
    return entry;
  } catch {
    clearHomeSnapshot(storage);
    return null;
  }
}

export function writeHomeSnapshot(storage, entry, now = Date.now()) {
  clearHomeSnapshot(storage);
  if (!entry.workspaceId) return;
  try {
    const raw = JSON.stringify({ ...entry, savedAt: now });
    if (raw.length <= MAX_LENGTH) storage?.setItem(STORAGE_KEY, raw);
  } catch { /* the online dashboard still works without storage */ }
}

export function isHomeSnapshotAuthorized(entry, eventIds) {
  if (!entry || !Array.isArray(eventIds)) return false;
  const allowed = new Set(eventIds);
  return entry.home.agendaItems.every(item => allowed.has(item?.eventId));
}
