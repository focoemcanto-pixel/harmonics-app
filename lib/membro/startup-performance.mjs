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

// Only a fully authorized, already restored Home snapshot can escape a failed
// cold startup. Keep the incomplete full dashboard marked as loading so other
// tabs cannot present empty data as authoritative or enable unsupported actions.
export function shouldShowMemberStartup({loadingData,bootError,homeSnapshot,syncError,isDemo=false}) {
  return Boolean(loadingData && !bootError && (isDemo || !(homeSnapshot && syncError)));
}
