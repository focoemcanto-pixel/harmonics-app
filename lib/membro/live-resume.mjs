const prefix = 'harmonics:live:v2:';

export function clearLiveResume(key = prefix) {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const name = sessionStorage.key(i);
      if (name?.startsWith(key)) sessionStorage.removeItem(name);
    }
  } catch {
    // Storage can be unavailable in private or restricted contexts.
  }
}

export function liveResumeKey(userId, eventId) {
  return prefix + userId + ':' + eventId;
}

export function readLiveResume(key) {
  try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch { return null; }
}

export function writeLiveResume(key, value) {
  try {
    const next = JSON.stringify(value);
    if (sessionStorage.getItem(key) !== next) sessionStorage.setItem(key, next);
  } catch {
    // Local resumption is optional.
  }
}

const checkpointKey = 'harmonics:live-checkpoint:v1';
const resumeAge = 2 * 60 * 60 * 1000;
const resumeLimit = 32_000;

export function isMemberStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
}

export function clearLiveCheckpoint() {
  try { localStorage.removeItem(checkpointKey); } catch {}
}

function uiKey(key, scope) {
  return key === scope + ':ui' || key.startsWith(scope + ':scroll:') || key.startsWith(scope + ':focus:');
}

export function saveLiveCheckpoint(userId, eventId) {
  const scope = liveResumeKey(userId, eventId);
  try {
    const entries = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const key = sessionStorage.key(i);
      if (key && uiKey(key, scope)) entries.push([key, sessionStorage.getItem(key)]);
    }
    const raw = JSON.stringify({ userId, eventId, savedAt: Date.now(), entries });
    if (raw.length <= resumeLimit) localStorage.setItem(checkpointKey, raw);
  } catch {}
}

export function restoreLiveCheckpoint(userId, requestedEventId = null) {
  try {
    const raw = localStorage.getItem(checkpointKey);
    if (!raw || raw.length > resumeLimit) return null;
    const { userId: savedUser, eventId, savedAt, entries } = JSON.parse(raw);
    const age = Date.now() - savedAt;
    if (savedUser !== userId || !Number.isFinite(age) || age < 0 || age > resumeAge) {
      clearLiveCheckpoint();
      return null;
    }
    const validEvent = typeof eventId === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(eventId);
    if (!validEvent || (requestedEventId && eventId !== requestedEventId)) return null;
    const scope = liveResumeKey(userId, eventId);
    for (const [key, value] of entries) {
      if (typeof key === 'string' && typeof value === 'string' && uiKey(key, scope) && sessionStorage.getItem(key) === null) {
        sessionStorage.setItem(key, value);
      }
    }
    return eventId;
  } catch {
    return null;
  }
}
