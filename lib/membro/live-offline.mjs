// Live sem internet: o que o membro já podia ler fica guardado no aparelho, por conta e por evento.
// - Cifrado (AES-GCM) com uma chave da conta que não pode ser exportada; sair apaga chave, pacotes e fila.
// - Só o servidor decide o acesso: recusa (403/404 do app) apaga o pacote. Sem rede, o pacote vale 48 h (decisão do dono,
//   26/12) e só se renova com resposta autenticada do servidor para aquele evento; erro de rede ou 5xx não renova nem apaga.
// - Sem IndexedDB ou WebCrypto o recurso desliga; nada é gravado em texto aberto.
import { QUEUE_MAX_AGE_MS, enqueue, isOpId } from '../live/offline-queue.mjs';

const DB = 'harmonics-live-offline';
const STORES = ['meta', 'keys', 'packs', 'queues'];
export const PACK_MAX_AGE_MS = 48 * 60 * 60 * 1000;
export const PACK_LIMIT = 8;
export const PACK_FRESH_MS = 10 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;
const id = (userId, eventId) => userId + ':' + eventId;

export function idbStorage(factory = globalThis.indexedDB) {
  let opening = null;
  const open = () => (opening ||= new Promise((ok, no) => {
    const r = factory.open(DB, 1);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = null; }; r.result.onclose = () => { opening = null; }; ok(r.result); };
    r.onerror = () => { opening = null; no(r.error); };
    r.onblocked = () => { opening = null; no(new Error('blocked')); };
  }));
  const run = async (stores, mode, work) => {
    const db = await open();
    return new Promise((ok, no) => { const t = db.transaction(stores, mode); const r = work(t); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); });
  };
  return {
    get: (s, k) => run([s], 'readonly', (t) => t.objectStore(s).get(k)),
    put: (s, k, v) => run([s], 'readwrite', (t) => t.objectStore(s).put(v, k)),
    del: (s, k) => run([s], 'readwrite', (t) => t.objectStore(s).delete(k)),
    all: (s) => run([s], 'readonly', (t) => t.objectStore(s).getAll()),
    clear: () => run(STORES, 'readwrite', (t) => { for (const s of STORES) t.objectStore(s).clear(); }),
  };
}

export function createLiveOffline({ storage, subtle = globalThis.crypto?.subtle, random = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n)), now = () => Date.now() }) {
  let epoch = 0; let chain = Promise.resolve(); const sending = new Map();
  const safe = async (work, fallback = null) => { if (!storage || !subtle) return fallback; try { return await work(); } catch { return fallback; } };
  const serial = (work) => { const p = chain.then(work, work); chain = p.catch(() => {}); return p; };
  // Prazo vencido não é revogação: sai só a cópia de exibição (letras, observações, roteiro). Alteração pendente fica cifrada
  // e bloqueada até o servidor confirmar o acesso (syncOffline / Live); só revogação confirmada, sair ou trocar de conta a
  // apagam. Confere de novo dentro da fila de escrita: uma cópia que o servidor acabou de confirmar enquanto isso fica.
  // Fila crua (para gravar) e o que ainda pode valer: ação com mais de 30 dias não aparece nem é enviada.
  const rawQueue = async (userId, eventId) => (await unseal(userId, eventId, 'queue', await storage.get('queues', id(userId, eventId)))) || [];
  const fresh = (op) => now() - Date.parse(op.at) <= QUEUE_MAX_AGE_MS;
  // Tira da fila o que passou de 30 dias e anota o aviso (quantas e por quê). Chamar só fora da fila de escrita.
  const expireOldNow = async (userId) => { let total = 0;
    for (const r of await storage.all('queues')) { if (r.userId !== userId) continue;
      const all = await rawQueue(userId, r.eventId); const keep = all.filter(fresh); const n = all.length - keep.length; if (!n) continue; total += n;
      if (keep.length) await storage.put('queues', id(userId, r.eventId), { userId, eventId: r.eventId, ...await seal(userId, r.eventId, 'queue', keep) }); else await storage.del('queues', id(userId, r.eventId));
      const k = 'rej:' + id(userId, r.eventId); const prev = await storage.get('meta', k); await storage.put('meta', k, { count: (prev?.count || 0) + n, reason: 'ficou mais de 30 dias sem conexão' });
    } return total; };
  const purgeExpired = (keys) => serial(async () => { for (const k of keys) { const cur = await storage.get('packs', k); if (cur && now() - cur.savedAt > PACK_MAX_AGE_MS) await storage.del('packs', k); } });
  const enc = new TextEncoder(); const dec = new TextDecoder();
  const key = async (userId, create) => {
    const saved = await storage.get('keys', userId); if (saved || !create) return saved || null;
    const k = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); await storage.put('keys', userId, k); return k;
  };
  // A identidade da conta e do evento faz parte da cifra: um registro trocado de lugar não abre.
  const seal = async (userId, eventId, kind, value) => { const iv = random(12); return { iv, data: await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(kind + '|' + id(userId, eventId)) }, await key(userId, true), enc.encode(JSON.stringify(value))) }; };
  const unseal = async (userId, eventId, kind, r) => { const k = await key(userId, false); if (!k || !r) return null; return JSON.parse(dec.decode(await subtle.decrypt({ name: 'AES-GCM', iv: r.iv, additionalData: enc.encode(kind + '|' + id(userId, eventId)) }, k, r.data))); };
  const owns = async (userId, started) => started === epoch && await storage.get('meta', 'owner') === userId;

  const api = {
    owner: () => safe(() => storage.get('meta', 'owner')),
    // Conta confirmada pelo login. Outra conta no mesmo aparelho começa do zero.
    setOwner: (userId) => serial(() => safe(async () => {
      if (await storage.get('meta', 'owner') === userId) return true;
      epoch++; await storage.clear(); await storage.put('meta', 'owner', userId); return true;
    }, false)),
    wipe: () => { epoch++; return serial(() => safe(async () => { await storage.clear(); return true; }, false)); },
    save: (userId, eventId, json, offset = 0) => { const started = epoch; return serial(() => safe(async () => {
      if (!json?.ok || !json.session || json.unchanged || json.compact || !await owns(userId, started)) return false;
      const sealed = await seal(userId, eventId, 'pack', { json, offset });
      if (!await owns(userId, started)) return false;
      await storage.put('packs', id(userId, eventId), { userId, eventId, date: json.event?.date || null, savedAt: now(), ...sealed }); return true;
    }, false)); },
    read: (userId, eventId) => safe(async () => {
      const r = await storage.get('packs', id(userId, eventId)); const age = r ? now() - r.savedAt : -1;
      // Vencida (mais de 48 h sem o servidor confirmar): não aparece e a cópia sai do aparelho já (a pendente fica bloqueada).
      if (r && age > PACK_MAX_AGE_MS) { await purgeExpired([id(userId, eventId)]); return null; }
      if (!r || age < -5 * 60 * 1000) return null;
      const v = await unseal(userId, eventId, 'pack', r); return v?.json?.session ? { ...v, savedAt: r.savedAt } : null;
    }),
    // Recusa enviada sem o Live aberto: fica anotada (só quantidade e motivo, nada da sessão) até o Live mostrar.
    noteRejected: (userId, eventId, reason) => { const started = epoch; return serial(() => safe(async () => {
      if (!await owns(userId, started)) return false; const k = 'rej:' + id(userId, eventId); const r = await storage.get('meta', k);
      await storage.put('meta', k, { count: (r?.count || 0) + 1, reason: reason || r?.reason || '' }); return true;
    }, false)); },
    peekRejected: (userId, eventId) => safe(async () => (await storage.get('meta', 'rej:' + id(userId, eventId))) || null),
    clearRejected: (userId, eventId) => serial(() => safe(async () => { await storage.del('meta', 'rej:' + id(userId, eventId)); return true; }, false)),
    takeRejected: (userId, eventId) => serial(() => safe(async () => {
      const k = 'rej:' + id(userId, eventId); const r = await storage.get('meta', k); if (!r) return null; await storage.del('meta', k); return r;
    })),
    // O servidor respondeu "sem mudança" para esta conta e este evento: a cópia guardada continua valendo a partir de agora.
    touch: (userId, eventId) => { const started = epoch; return serial(() => safe(async () => {
      const r = await storage.get('packs', id(userId, eventId)); const age = r ? now() - r.savedAt : -1;
      if (!r || r.userId !== userId || age < -5 * 60 * 1000 || age > PACK_MAX_AGE_MS || !await owns(userId, started)) return false;
      await storage.put('packs', id(userId, eventId), { ...r, savedAt: now() }); return true;
    }, false)); },
    remove: (userId, eventId) => serial(() => safe(async () => { await storage.del('packs', id(userId, eventId)); await storage.del('queues', id(userId, eventId)); return true; }, false)),
    list: (userId) => safe(async () => {
      const mine = (await storage.all('packs')).filter((r) => r.userId === userId); const old = mine.filter((r) => now() - r.savedAt > PACK_MAX_AGE_MS);
      if (old.length) await purgeExpired(old.map((r) => id(r.userId, r.eventId)));
      return mine.filter((r) => now() - r.savedAt <= PACK_MAX_AGE_MS).map(({ eventId, date, savedAt }) => ({ eventId, date, savedAt }));
    }, []),
    queue: (userId, eventId) => safe(async () => (await rawQueue(userId, eventId)).filter(fresh), []),
    expireOld: (userId) => { const started = epoch; return serial(() => safe(async () => (await owns(userId, started)) ? expireOldNow(userId) : 0, 0)); },
    pending: (userId) => safe(async () => (await storage.all('queues')).filter((r) => r.userId === userId).map((r) => r.eventId), []),
    push: (userId, eventId, op) => { const started = epoch; return serial(() => safe(async () => {
      if (!isOpId(op.opId) || !await owns(userId, started)) return null;
      const next = enqueue(await rawQueue(userId, eventId), op);
      await storage.put('queues', id(userId, eventId), { userId, eventId, ...await seal(userId, eventId, 'queue', next) }); return next;
    })); },
    drop: (userId, eventId, opId) => { const started = epoch; return serial(() => safe(async () => {
      if (!await owns(userId, started)) return [];
      const next = (await rawQueue(userId, eventId)).filter((q) => q.opId !== opId);
      if (next.length) await storage.put('queues', id(userId, eventId), { userId, eventId, ...await seal(userId, eventId, 'queue', next) }); else await storage.del('queues', id(userId, eventId));
      return next;
    }, [])); },
    // Tira cópias vencidas, de eventos já passados e o excesso; de outra conta sai tudo. Mudança pendente da própria conta fica
    // (bloqueada se a cópia venceu) até o servidor confirmar ou recusar o acesso.
    tidy: (userId, today) => serial(() => safe(async () => {
      await expireOldNow(userId);
      const keep = new Set((await storage.all('queues')).map((q) => id(q.userId, q.eventId))); const limit = Date.parse(today + 'T00:00:00Z') - 2 * DAY;
      const packs = (await storage.all('packs')).sort((a, b) => b.savedAt - a.savedAt); let n = 0;
      for (const p of packs) {
        const k = id(p.userId, p.eventId);
        if (p.userId !== userId) { await storage.del('packs', k); await storage.del('queues', k); continue; }
        if (now() - p.savedAt > PACK_MAX_AGE_MS) { await storage.del('packs', k); continue; }
        if (!keep.has(k) && ((p.date && Date.parse(p.date + 'T00:00:00Z') < limit) || ++n > PACK_LIMIT)) await storage.del('packs', k);
      }
      return true;
    }, false)),
    // Envia a fila na ordem. Para no primeiro problema de rede; tentar de novo é seguro (o servidor reconhece o opId).
    flush: (userId, eventId, send, onSent = () => {}, onDropped = () => {}) => {
      const k = id(userId, eventId); if (sending.has(k)) return sending.get(k);
      const p = (async () => {
        const tries = new Map();
        for (let q = await api.queue(userId, eventId); q.length; q = await api.queue(userId, eventId)) {
          const op = q[0];
          // Aceita, repetida (já valia: idempotência pelo opId) ou ignorada pelo servidor (conflito): sai da fila e a tela recebe o
          // estado do servidor; só o conflito vira aviso. Nunca é reenviada.
          try { const r = await send({ ...op, queued: true }); await api.drop(userId, eventId, op.opId); await onSent(op, r); if (r?.ignored) await onDropped(op, { ignored: r.ignored }); }
          catch (e) {
            if (e?.denied) { await api.remove(userId, eventId); throw e; }
            const n = (tries.get(op.opId) || 0) + 1; tries.set(op.opId, n);
            if (e?.status === 409 && n < 3) continue; // outro aparelho gravou no mesmo instante
            // Ação que o servidor não entende, recusa (quem deixou de ser líder) ou que não passa em 3 tentativas: sai da fila
            // sem apagar o palco e sem travar as seguintes. Perder o acesso só se sabe pela leitura (syncOffline).
            if ([400, 403, 404, 409].includes(e?.status)) { await api.drop(userId, eventId, op.opId); await onDropped(op, e); continue; }
            throw e;
          }
        }
        return true;
      })().finally(() => sending.delete(k));
      sending.set(k, p); return p;
    },
  };
  return api;
}

// Eventos do próprio membro nos próximos 14 dias, do mais perto para o mais longe.
export function offlineCandidates(items, today, limit = 6) {
  const end = new Date(Date.parse(today + 'T00:00:00Z') + 14 * DAY).toISOString().slice(0, 10); const seen = new Set();
  return (items || []).filter((i) => i?.eventId && i.inviteStatus === 'confirmed' && !i.isGlobalAgenda && !/cancel/i.test(String(i.eventStatus || '')) && String(i.eventDate || '') >= today && String(i.eventDate) <= end)
    .sort((a, b) => (String(a.eventDate) + String(a.eventTime || '')).localeCompare(String(b.eventDate) + String(b.eventTime || '')))
    .filter((i) => !seen.has(i.eventId) && seen.add(i.eventId)).slice(0, limit).map((i) => i.eventId);
}

// Abertura sem rede: o evento de hoje, senão o próximo, senão o mais recente.
export function bestPack(packs, today) {
  const l = [...(packs || [])].filter((p) => p.date); const next = l.filter((p) => p.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  return (next || l.sort((a, b) => b.date.localeCompare(a.date))[0])?.eventId || null;
}

// Motivo curto e seguro para a tela quando uma ação feita sem rede não valeu (não repete o texto do servidor).
export function refusalReason(e) {
  if (e?.ignored) return ({ expired: 'ficou mais de 30 dias sem conexão', finished: 'o Live já tinha sido encerrado', started: 'o Live já tinha começado em outro aparelho', not_live: 'o Live não estava em andamento', newer: 'outro líder mudou depois', missing: 'a música não existe mais', full: 'o roteiro chegou ao limite de músicas' })[e.ignored] || 'a ação não é mais válida';
  return ({ 400: 'a ação não é mais válida', 403: 'você não controla mais esta sessão', 404: 'a música não existe mais', 409: 'o roteiro mudou em outro aparelho' })[e?.status] || '';
}

// Recusa de verdade vem do nosso servidor, em JSON. Página de Wi-Fi de hotel ou erro da rede não apaga nada.
export const isDenied = (status, body) => body?.ok === false && (status === 403 || status === 404);

export const liveOffline = createLiveOffline({ storage: typeof indexedDB === 'undefined' ? null : idbStorage() });

export async function callLive({ eventId, body, getSession, userId, fetchImpl = fetch, timeoutMs = 8000 }) {
  const session = await getSession(); if (!session?.access_token || session.user?.id !== userId) throw new Error('Sem sessão agora.');
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetchImpl('/api/membro/live/' + encodeURIComponent(eventId), { cache: 'no-store', signal: ctl.signal, method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + session.access_token, ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const j = await r.json().catch(() => ({}));
    // Só a leitura recusada quer dizer "perdeu o acesso"; ação recusada é só aquela ação.
    if (!r.ok || !j.ok) throw Object.assign(new Error(j.error || 'Falha na conexão.'), { status: r.status, denied: !body && isDenied(r.status, j) });
    return j;
  } finally { clearTimeout(t); }
}

// Em silêncio, com o portal aberto: envia o que ficou pendente e renova os pacotes dos próximos eventos, um por vez.
export async function syncOffline({ userId, eventIds, today, getSession, store = liveOffline, fetchImpl, skip = null, active = () => true, now = () => Date.now() }) {
  if (!await store.setOwner(userId)) return false;
  await store.expireOld(userId);
  const call = (eventId, body) => callLive({ eventId, body, getSession, userId, fetchImpl });
  const valid = new Set((await store.list(userId)).map((p) => p.eventId));
  for (const eventId of await store.pending(userId)) {
    if (!active()) return false; if (eventId === skip) continue;
    // Fila bloqueada (cópia vencida ou ausente): primeiro o servidor confirma esta conta e este evento. Recusa apaga tudo;
    // falha passageira não envia nem apaga.
    if (!valid.has(eventId)) {
      try { const j = await call(eventId); if (!await store.save(userId, eventId, j, (Date.parse(j.serverNow) || now()) - now())) continue; }
      catch (e) { if (e?.denied) await store.remove(userId, eventId); continue; }
    }
    try { await store.flush(userId, eventId, (op) => call(eventId, op), () => {}, (op, e) => store.noteRejected(userId, eventId, refusalReason(e))); } catch { /* tenta no próximo ciclo */ }
  }
  const saved = new Map((await store.list(userId)).map((p) => [p.eventId, p.savedAt]));
  // Também o que está guardado e saiu da agenda (tirado da escala, cancelado): a leitura recusada apaga.
  for (const eventId of [...eventIds, ...[...saved.keys()].filter((e) => !eventIds.includes(e))]) {
    if (!active()) return false;
    if (now() - (saved.get(eventId) || 0) < PACK_FRESH_MS) continue;
    try { const j = await call(eventId); await store.save(userId, eventId, j, (Date.parse(j.serverNow) || now()) - now()); }
    catch (e) { if (e?.denied) await store.remove(userId, eventId); else if (!e?.status) return false; }
  }
  await store.tidy(userId, today); return true;
}
