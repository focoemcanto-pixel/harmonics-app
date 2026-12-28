// Músicas estudadas: marca pessoal do membro, por evento. O aparelho responde na hora e guarda a mudança numa fila;
// a fila sobe quando há rede e o servidor devolve o estado de todos os aparelhos. Vale a mudança mais recente.
import { UUID } from '../contacts/avatar-policy.mjs';
export const STUDY_BATCH = 200;
const norm = (v) => String(v ?? '').trim().slice(0, 240).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ');

// A música, e não o id do item: o repertório é recriado (ids novos) sempre que o cliente salva de novo.
export function studyKey({ titulo, artista, momento } = {}) {
  const t = norm(titulo);
  return t && t !== '(sem titulo)' ? 'm:' + t + '|' + norm(artista) : 'x:' + (norm(momento) || 'item');
}
const local = (eventId, key) => eventId + ':' + key;
const separa = (k) => [k.slice(0, 36), k.slice(37)];

// Muda o estado local e põe a mudança na fila. Estado: { estudadas: {k:1}, estudoFila: {k:{v,t}} }
export function markStudy(estado, eventId, key, agora = Date.now()) {
  const k = local(eventId, key); const estudadas = { ...(estado.estudadas || {}) }; const v = !estudadas[k];
  if (v) estudadas[k] = 1; else delete estudadas[k];
  return { estudadas, estudoFila: { ...(estado.estudoFila || {}), [k]: { v, t: agora } } };
}
export const isStudied = (estado, eventId, key) => !!(estado.estudadas || {})[local(eventId, key)];

// Fila → corpo do pedido (só eventos reais; os da demonstração não têm UUID e ficam no aparelho)
export function studyBatch(estado) {
  return Object.entries(estado.estudoFila || {}).filter(([k]) => UUID.test(separa(k)[0])).slice(0, STUDY_BATCH)
    .map(([k, m]) => { const [event_id, song_key] = separa(k); return { event_id, song_key, studied: m.v, changed_at: new Date(m.t).toISOString() }; });
}

// Resposta do servidor → estado local. Sai da fila só o que foi enviado e não mudou de novo no meio do caminho;
// o que continua na fila vence o servidor (ainda não chegou lá).
export function mergeStudy(estado, linhas, enviados = []) {
  const estudoFila = { ...(estado.estudoFila || {}) };
  for (const e of enviados) { const k = local(e.event_id, e.song_key); if (estudoFila[k] && new Date(estudoFila[k].t).toISOString() === e.changed_at) delete estudoFila[k]; }
  const estudadas = {};
  // ficam no aparelho: eventos da demonstração (sem UUID) e marcas antigas por id de item, até o núcleo convertê-las
  for (const k of Object.keys(estado.estudadas || {})) if (!UUID.test(separa(k)[0]) || !/^[mx]:/.test(separa(k)[1])) estudadas[k] = 1;
  for (const l of linhas) if (l.studied) estudadas[local(l.event_id, l.song_key)] = 1;
  for (const [k, m] of Object.entries(estudoFila)) { if (m.v) estudadas[k] = 1; else delete estudadas[k]; }
  return { estudadas, estudoFila };
}

// Entrada do servidor: tudo ou nada, com limites. Devolve null quando algo não confere.
export function parseStudyItems(body) {
  const l = body?.items; if (!Array.isArray(l) || !l.length || l.length > STUDY_BATCH) return null;
  const out = [];
  for (const i of l) {
    const key = i?.song_key; const t = Date.parse(i?.changed_at);
    if (!UUID.test(i?.event_id || '') || typeof key !== 'string' || !/^[mx]:/.test(key) || key.length < 3 || key.length > 520 || typeof i.studied !== 'boolean' || !Number.isFinite(t)) return null;
    out.push({ event_id: i.event_id, song_key: key, studied: i.studied, changed_at: new Date(t).toISOString() });
  }
  return out;
}

// Um ciclo: sobe a fila (em lotes) e lê o estado. Nunca lança; sem rede ou sem a tabela, tudo continua no aparelho.
export async function syncStudy({ ler, aplicar, workspaceId, getSession, fetchImpl = fetch, vigente = () => true }) {
  try {
    const token = (await getSession())?.access_token; if (!token || !workspaceId) return false;
    const url = '/api/membro/song-study?workspace=' + encodeURIComponent(workspaceId);
    const chama = async (init = {}) => { const r = await fetchImpl(url, { cache: 'no-store', ...init, headers: { Authorization: 'Bearer ' + token, ...(init.headers || {}) } }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
    let enviados = [];
    for (let lote = studyBatch(ler()), n = 0; lote.length && n < 10; n++) {
      await chama({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: lote }) });
      if (!vigente()) return false;
      enviados = enviados.concat(lote); const visto = new Set(enviados.map((e) => e.event_id + e.song_key));
      lote = studyBatch({ estudoFila: Object.fromEntries(Object.entries(ler().estudoFila || {}).filter(([k]) => !visto.has(k.slice(0, 36) + k.slice(37)))) });
    }
    const r = await chama(); if (!vigente() || !Array.isArray(r.rows)) return false;
    aplicar(mergeStudy(ler(), r.rows, enviados)); return true;
  } catch { return false; }
}
