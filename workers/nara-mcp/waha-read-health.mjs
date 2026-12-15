import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const labels = new Set(['harmonics', 'foco-em-canto']);

function target(profile) {
  const origin = new URL(profile.origin);
  const validOrigin = origin.protocol === 'http:' && origin.hostname === '127.0.0.1'
    && Boolean(origin.port) && !origin.username && !origin.password && origin.pathname === '/'
    && !origin.search && !origin.hash;
  if (!labels.has(profile.label) || !validOrigin || !/^[A-Za-z0-9_-]{1,64}$/.test(profile.session)
      || typeof profile.keyFile !== 'string' || !profile.keyFile.startsWith('/')) {
    throw new Error('invalid_profile');
  }
  return origin;
}

const failure = status => status === 401 || status === 403 ? 'authentication_failed' : 'http_failed';

export async function probe(profile, since, { get = fetch, read = readFile } = {}) {
  let phase = 'configuration';
  try {
    const origin = target(profile);
    const key = (await read(profile.keyFile, 'utf8')).trim();
    if (!key) throw new Error('missing_key');
    const request = path => get(new URL(path, origin), {
      method: 'GET',
      headers: { 'X-Api-Key': key, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });

    phase = 'session';
    const session = await request('/api/sessions/' + encodeURIComponent(profile.session));
    if (!session.ok) return { phase, outcome: failure(session.status), http: session.status };
    if ((await session.json()).status !== 'WORKING') return { phase, outcome: 'session_not_working' };

    phase = 'history';
    // Verify the backing message store. Do not download media or mark messages as read.
    const path = '/api/' + encodeURIComponent(profile.session) +
      '/chats/all/messages?limit=5&downloadMedia=false&filter.fromMe=false';
    const history = await request(path);
    if (!history.ok) return { phase, outcome: failure(history.status), http: history.status };
    const rows = await history.json();
    if (!Array.isArray(rows) || rows.length > 5 || rows.some(row => !row || typeof row !== 'object')) {
      return { phase, outcome: 'invalid_history' };
    }
    const freshInbound = Number.isFinite(since)
      ? rows.some(row => {
        const stamp = Number(row.timestamp);
        const time = stamp < 1e12 ? stamp * 1000 : stamp;
        return row.fromMe === false && Number.isFinite(time) && time >= since;
      })
      : null;
    return { phase, outcome: 'read_ok', http: history.status, count: rows.length, fresh_inbound: freshInbound };
  } catch (error) {
    return {
      phase,
      outcome: error.name === 'TimeoutError' ? 'timeout'
        : phase === 'configuration' ? 'configuration_failed'
        : error instanceof SyntaxError ? 'invalid_response' : 'unavailable',
    };
  }
}

async function main(args) {
  const [configPath, mode, sinceValue] = args;
  if (!configPath || !['once', 'watch'].includes(mode) || args.length > 3) {
    throw new Error('invalid_arguments');
  }
  const since = sinceValue === undefined ? null : Date.parse(sinceValue);
  if (sinceValue !== undefined && !Number.isFinite(since)) throw new Error('invalid_since');
  const profiles = JSON.parse(await readFile(configPath, 'utf8'));
  if (!Array.isArray(profiles) || profiles.length !== 2 || new Set(profiles.map(x => x.label)).size !== 2) {
    throw new Error('two_distinct_profiles_required');
  }
  for (const profile of profiles) target(profile);

  do {
    const results = await Promise.all(profiles.map(profile => probe(profile, since)));
    for (const [index, health] of results.entries()) {
      console.log(JSON.stringify({ at: new Date().toISOString(), service: profiles[index].label, ...health }));
    }
    process.exitCode = results.every(health => health.outcome === 'read_ok') ? 0 : 1;
    if (mode === 'watch') await delay(120000);
  } while (mode === 'watch');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch(() => {
    console.error('Uso: node waha-read-health.mjs <config.json> <once|watch> [data ISO de início do teste]');
    process.exitCode = 2;
  });
}
