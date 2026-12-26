// Pré-leitura do Harmonics Live para a entrada quente ser instantânea (sem a tela "Preparando seu palco").
// - Só em MEMÓRIA: a resposta do Live é privada e nunca vai para o disco (mesma regra de live-resume.mjs).
// - Por conta e por evento: a chave leva o id da sessão; trocar de conta ou sair esvazia tudo (clearLiveSeeds).
// - Leitura pura: GET /api/membro/live/:id com o token da sessão; o servidor continua decidindo quem pode ler.
// - Vale por pouco tempo: o MemberLive usa a semente só para o primeiro quadro e confere a versão em seguida.
export const LIVE_SEED_TTL = 5 * 60 * 1000;
const seeds = new Map(); // `${userId}:${eventId}` → { at, json }
const inflight = new Map();
const key = (userId, eventId) => String(userId) + ':' + String(eventId);

export function putLiveSeed(userId, eventId, json, now = Date.now()) {
  if (!userId || !eventId || !json || !json.ok || json.unchanged || !json.session) return false;
  if (seeds.size >= 6 && !seeds.has(key(userId, eventId))) seeds.delete(seeds.keys().next().value);
  seeds.set(key(userId, eventId), { at: now, json });
  return true;
}

export function takeLiveSeed(userId, eventId, now = Date.now()) {
  const k = key(userId, eventId); const s = seeds.get(k);
  if (!s) return null;
  if (now - s.at > LIVE_SEED_TTL) { seeds.delete(k); return null; }
  return s.json;
}

export function clearLiveSeeds() { seeds.clear(); inflight.clear(); }

// Devolve true quando há semente válida ao final. Nunca lança: falha de rede ou de permissão só deixa sem semente.
export async function prefetchLive({ eventId, getSession, fetchImpl = globalThis.fetch, now = Date.now, timeoutMs = 8000 }) {
  if (!eventId || !getSession || !fetchImpl) return false;
  let session; try { session = await getSession(); } catch { return false; }
  const userId = session?.user?.id; if (!userId || !session.access_token) return false;
  const k = key(userId, eventId);
  const atual = seeds.get(k); if (atual && now() - atual.at < 20000) return true;
  if (inflight.has(k)) return inflight.get(k);
  const p = (async () => {
    const ctl = typeof AbortController === 'function' ? new AbortController() : null; const t = ctl ? setTimeout(() => ctl.abort(), timeoutMs) : null;
    try {
      const conhecida = atual && now() - atual.at <= LIVE_SEED_TTL ? atual.json.session?.version : undefined;
      const url = '/api/membro/live/' + encodeURIComponent(eventId) + (conhecida === undefined || conhecida === null ? '' : '?knownVersion=' + encodeURIComponent(conhecida));
      const r = await fetchImpl(url, { cache: 'no-store', signal: ctl?.signal, headers: { Authorization: 'Bearer ' + session.access_token } });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) { seeds.delete(k); return false; } // sem permissão ou evento indisponível: nada fica guardado
      if (j.unchanged && atual) { seeds.set(k, { at: now(), json: { ...atual.json, canControl: j.canControl, role: j.role, serverNow: j.serverNow } }); return true; }
      return putLiveSeed(userId, eventId, j, now());
    } catch { return false; } finally { if (t) clearTimeout(t); inflight.delete(k); }
  })();
  inflight.set(k, p);
  return p;
}

// Próximo evento do próprio membro (confirmado, não cancelado, hoje ou depois): é o Live que ele tende a abrir.
export function nextLiveCandidate(items, todayIso) {
  const fut = (items || []).filter((i) => i && i.eventId && i.inviteStatus === 'confirmed' && !i.isGlobalAgenda && !/cancel/i.test(String(i.eventStatus || '')) && String(i.eventDate || '') >= todayIso);
  fut.sort((a, b) => (String(a.eventDate) + String(a.eventTime || '')).localeCompare(String(b.eventDate) + String(b.eventTime || '')));
  return fut[0]?.eventId || null;
}
