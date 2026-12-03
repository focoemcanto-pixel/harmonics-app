// User Timing only: no user identifiers, payloads, network telemetry or persistent storage.
const prefix = 'harmonics.member.';
export function memberPerfMark(name, perf = globalThis.performance) {
  try { perf?.mark?.(prefix + name); } catch {}
}
export function memberPerfStart(name, perf = globalThis.performance) {
  try {
    const start = perf?.now?.();
    return Number.isFinite(start) ? { name, start, perf } : null;
  } catch { return null; }
}
export function memberPerfEnd(span) {
  try {
    if (!span) return;
    span.perf?.measure?.(prefix + span.name, { start: span.start, end: span.perf.now() });
  } catch {}
}
