// Comandos do líder feitos sem rede. O aparelho mostra o resultado na hora e guarda a ação numa fila;
// o servidor aplica cada ação uma única vez (opId) e descarta a que perdeu o sentido.
import { transition } from './session.mjs';

export const QUEUEABLE = ['start', 'finish', 'select', 'move', 'add'];
export const QUEUE_LIMIT = 200;
// Retenção máxima de uma ação feita sem rede (decisão do dono 26/12): 30 dias. Passou disso, o servidor não aplica.
export const QUEUE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isOpId = (v) => typeof v === 'string' && uuid.test(v);

export function makeOp(action, extra = {}, now = Date.now(), id = globalThis.crypto.randomUUID()) {
  return { ...extra, action, opId: id, at: new Date(now).toISOString() };
}

// Só a última escolha de música importa; as demais ações ficam na ordem em que foram feitas.
export function enqueue(queue, op) {
  if (!QUEUEABLE.includes(op.action)) return queue;
  const rest = op.action === 'select' ? queue.filter((q) => q.action !== 'select') : queue;
  return [...rest.filter((q) => q.opId !== op.opId), op].slice(-QUEUE_LIMIT);
}

// O que a tela mostra: a última leitura do servidor com as ações ainda não enviadas por cima.
export function overlay(data, queue) {
  if (!data?.session || !queue?.length) return data;
  let session = data.session;
  for (const op of queue) {
    try {
      const { audit_log: _log, version: _v, ...patch } = transition({ ...session, audit_log: [] }, op, 'local', op.at, op.opId);
      session = { ...session, ...patch };
    } catch { /* a ação não cabe mais no estado atual: o servidor também vai descartá-la */ }
  }
  return session === data.session ? data : { ...data, session };
}

// Servidor: decide o que fazer com uma ação que chega atrasada. Devolve { done }, { ignored } ou { at }.
// Confere, antes de aplicar: repetição (opId no histórico), idade (30 dias), estado da sessão e se outro líder fez algo mais
// novo que a contradiz (histórico com autor e horário). A gravação ainda exige a mesma versão lida (trava otimista na rota).
export function resolveQueued(session, op, actor, nowMs = Date.now()) {
  const log = session.audit_log || [];
  if (log.some((e) => e.op === op.opId)) return { done: true };
  const at = Date.parse(op.at);
  if (!Number.isFinite(at) || nowMs - at > QUEUE_MAX_AGE_MS) return { ignored: 'expired' };
  if (session.status === 'finished') return { ignored: 'finished' };
  let when = Math.min(at, nowMs);
  const later = (actions, others) => log.some((e) => actions.includes(e.action) && Date.parse(e.at) > when && (!others || e.actor !== actor));
  const index = session.tracks.findIndex((t) => t.id === op.trackId);
  if (op.action === 'start') { if (session.status !== 'ready') return { ignored: 'started' }; }
  else if (op.action === 'finish') {
    if (session.status !== 'live') return { ignored: 'not_live' };
    when = Math.max(when, Date.parse(session.started_at) || when);
    // Outro líder seguiu conduzindo depois: encerrar feito sem rede não derruba o Live dele.
    if (later(['start', 'select', 'move', 'add'], true)) return { ignored: 'newer' };
  } else if (op.action === 'select') {
    if (index < 0) return { ignored: 'missing' };
    if (later(['select', 'start'])) return { ignored: 'newer' };
  } else if (op.action === 'move') {
    const to = index + Number(op.direction);
    if (index < 0 || ![-1, 1].includes(Number(op.direction)) || to < 0 || to >= session.tracks.length) return { ignored: 'missing' };
    if (later(['move'], true)) return { ignored: 'newer' };
  } else if (op.action === 'add') {
    if (session.tracks.some((t) => t.id === op.opId)) return { done: true };
    if (session.tracks.length >= 300) return { ignored: 'full' };
  } else return { ignored: 'unsupported' };
  return { at: new Date(when).toISOString() };
}
