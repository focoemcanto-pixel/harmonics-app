// Run against a local build compiled with the synthetic Supabase URL and key below.
// Every application API is intercepted. No live event or production account can be touched.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { chromium, devices, webkit } from 'playwright';

const base = new URL(process.env.SMOKE_BASE_URL || 'http://127.0.0.1:3100');
assert.ok(['localhost', '127.0.0.1'].includes(base.hostname));
const memberManifest = JSON.parse(readFileSync(new URL('../../public/membro.webmanifest', import.meta.url), 'utf8'));
const fixtureHost = 'harmonics-fixture.supabase.co';
const eventId = '00000000-0000-4000-8000-000000000011';
const workspaceId = '00000000-0000-4000-8000-000000000012';
const userId = '00000000-0000-4000-8000-000000000013';
const nextUserId = '00000000-0000-4000-8000-000000000014';
const eventTitle = 'Cerimônia sintética Aurora';
const eventDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Bahia', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());
const user = { id: userId, email: 'aurora@example.test', app_metadata: {}, user_metadata: {}, aud: 'authenticated' };
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const expiresAt = Math.floor(Date.now() / 1000) + 3600;
const makeSession = (account, expiration) => ({
  access_token: [encode({ alg: 'HS256' }), encode({ sub: account.id, exp: expiration }), 'synthetic'].join('.'),
  refresh_token: 'synthetic', token_type: 'bearer', expires_at: expiration, expires_in: 3600, user: account,
});
const session = makeSession(user, expiresAt);
const tracks = ['Canção de Ensaio A', 'Canção de Ensaio B'].map((title, i) => ({
  id: 'song-' + i, title, artist: 'Quarteto Sintético', moment: 'Ensaio', section: 'cerimonia',
  videoId: i === 0 ? 'testVideo01' : 'testVideo02', notes: 'Orientação individual sintética',
}));
const materials = Object.fromEntries(tracks.map(track => ['yt:' + track.videoId, {
  lyrics: Array.from({ length: 80 }, (_, i) => 'Verso sintético ' + (i + 1)).join('\n'),
  chords: 'D A G',
}]));
const useWebKit = process.env.MEMBER_BROWSER === 'webkit';
const browser = useWebKit
  ? await webkit.launch()
  : await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
const output = process.env.MEMBER_SCREENSHOTS;
const measuringBaseline = process.env.MEMBER_BASELINE === '1';
const selectedViewport = process.env.MEMBER_VIEWPORT;
if (output) await mkdir(output, { recursive: true });
const results = [];

try {
  for (const mobile of [true, false]) {
    const variant = mobile ? 'mobile' : 'desktop';
    if (selectedViewport && selectedViewport !== variant) continue;
    const context = await browser.newContext({
      ...(useWebKit && mobile ? devices['iPhone 13'] : {}),
      serviceWorkers: 'block',
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 1000 },
      isMobile: mobile, hasTouch: mobile,
    });
    await context.addCookies([{
      url: base.origin, name: 'sb-harmonics-fixture-auth-token', value: 'base64-' + encode(session),
    }]);
    const page = await context.newPage();
    const cdp = useWebKit ? null : await context.newCDPSession(page);
    await cdp?.send('Performance.enable');
    const sample = async () => cdp
      ? Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value]))
      : null;
    let currentTrack = tracks[1].id;
    let version = 1;
    let startedAt = null;
    let denied = false;
    let unavailable = false;
    let liveDelay = 0;
    let activeUser = user;
    let membersRead = 0;
    let tokenRefreshes = 0;
    let socket;
    let topic;
    let joinRef;
    let agendaTitle = eventTitle;
    await context.routeWebSocket('wss://' + fixtureHost + '/realtime/v1/websocket?**', connection => {
      socket = connection;
      connection.onMessage(raw => {
        if (typeof raw !== 'string') return;
        const [join, ref, channel, event] = JSON.parse(raw);
        if (event === 'phx_join') { topic = channel; joinRef = ref; }
        if (['phx_join', 'heartbeat', 'phx_leave'].includes(event)) {
          connection.send(JSON.stringify([join, ref, channel, 'phx_reply', { status: 'ok', response: {} }]));
        }
      });
    });
    const requests = [];
    const errors = [];
    page.on('pageerror', error => { errors.push(error.message); console.error(error.message); });
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'standalone', { value: true });
      window.positions = [];
      window.playerStarts = 0;
      class FixturePlayer {
        constructor(node, options) {
          this.options = options;
          this.iframe = document.createElement('iframe');
          this.iframe.title = 'Player sintético';
          node.append(this.iframe);
          this.state = -1;
          window.playerStarts++;
          setTimeout(() => options.events.onReady({ target: this }), 0);
        }
        getIframe() { return this.iframe; }
        getPlayerState() { return this.state; }
        getCurrentTime() { return 8; }
        loadVideoById(videoId) { this.videoId = videoId; }
        cueVideoById(videoId) { this.videoId = videoId; this.state = 5; }
        changeState(value) {
          if (this.state === value) return;
          this.state = value;
          this.options.events.onStateChange({ target: this, data: value });
        }
        playVideo() { this.changeState(1); }
        pauseVideo() { this.changeState(2); }
        stopVideo() { this.changeState(2); }
      }
      window.YT = { Player: FixturePlayer, PlayerState: { PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5, ENDED: 0 } };
      let visible = false;
      const observer = new MutationObserver(() => {
        const splash = [...document.querySelectorAll('h1')].some(el =>
          /Preparando sua agenda|Preparando seu palco|Abrindo performance/.test(el.textContent) && el.getClientRects().length);
        if (splash !== visible) {
          visible = splash;
          if (splash) window.positions.push(performance.now());
        }
      });
      observer.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden', 'style'] });
    });
    await context.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      const json = (data, status = 200) => route.fulfill({
        status, json: data, headers: { 'Access-Control-Allow-Origin': '*' },
      });
      if (url.origin === base.origin) {
        requests.push(url.pathname + (url.searchParams.has('_rsc') ? ' [RSC]' : ''));
        if (!url.pathname.startsWith('/api/')) return route.continue();
        if (url.pathname === '/api/membro/global-dashboard') {
          membersRead++;
          if (unavailable) return route.abort();
          return json({
            ok: true, userId: activeUser.id, workspaceId, precontracts: [], contracts: [], scales: [],
            invites: activeUser.id === userId ? [{
              id: 'synthetic-invite', event_id: eventId, status: 'confirmed', suggested_role_name: 'Voz',
              source_flags: { globalAgenda: true, personalInvite: true },
              events: { id: eventId, workspace_id: workspaceId, client_name: agendaTitle,
                event_date: eventDate,
                event_time: '23:59', status: 'confirmed', location_name: 'Salão Sintético' },
            }] : [],
            repertoireConfigs: [], repertoireItems: [],
          });
        }
        if (url.pathname === '/api/membro/live/' + eventId) {
          if (unavailable) return route.abort();
          if (liveDelay) await new Promise(resolve => setTimeout(resolve, liveDelay));
          if (activeUser.id !== userId || denied) return json({ ok: false, error: 'Acesso revogado no ensaio.' }, 403);
          if (request.method() === 'POST') {
            const command = request.postDataJSON();
            if (command.action === 'start') {
              startedAt = new Date().toISOString();
              currentTrack = tracks[0].id;
            }
            if (command.action === 'select') currentTrack = command.trackId;
            version++;
          }
          if (url.searchParams.get('knownVersion') === String(version)) {
            return json({ ok: true, unchanged: true, canControl: true, role: 'Voz', serverNow: new Date().toISOString() });
          }
          return json({
            ok: true, role: 'Voz', canControl: true, persisted: true, serverNow: new Date().toISOString(),
            event: { id: eventId, title: eventTitle },
            session: { event_id: eventId, status: startedAt ? 'live' : 'ready', version, tracks,
              current_track_id: currentTrack, started_at: startedAt },
            instructions: { general_notes: 'Orientação geral sintética' }, materials,
          });
        }
        return json({});
      }
      if (url.hostname === fixtureHost) {
        requests.push(url.pathname);
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': '*',
        } });
        if (url.pathname === '/rest/v1/profiles') return json({ id: activeUser.id, name: activeUser.user_metadata.name || 'Músico Sintético', role: 'admin' });
        if (url.pathname === '/rest/v1/contacts') return json(null);
        if (url.pathname === '/auth/v1/user') return json(activeUser);
        if (url.pathname === '/auth/v1/token') {
          tokenRefreshes++;
          return json(makeSession(activeUser, expiresAt + 3600));
        }
        if (url.pathname === '/auth/v1/logout') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*' } });
        return json([]);
      }
      return route.abort();
    });
    const nav = name => page.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true }).first();
    const agenda = () => nav(mobile ? /Agenda$/ : /Escalas/);
    const liveHeading = () => page.getByRole('heading', { name: eventTitle, exact: true });
    const back = page.getByRole('link', { name: 'Voltar à escala' });
    const started = Date.now();
    await page.goto(base.origin + '/membro');
    await agenda().waitFor();
    const openingMs = Date.now() - started;
    const initialRequests = requests.length;
    await agenda().click();
    const live = page.locator('a[href="/membro/live/' + eventId + '"]').filter({ visible: true }).first();
    await live.click();
    await liveHeading().waitFor();
    const readerPosition = () => page.getByText(/^Verso sintético 1\n/).evaluate(el => el.parentElement.scrollTop);
    await page.getByText(/^Verso sintético 1\n/).evaluate(el => { el.parentElement.scrollTop = 530; });
    await page.waitForFunction(() => Object.keys(sessionStorage).some(key => key.endsWith(':scroll:song-1:lyrics')));
    assert.equal(await readerPosition(), 530);
    if (output) await page.screenshot({ path: output + '/' + variant + '-live.png' });
    const startIndex = requests.length;
    const before = await sample();
    const splashCount = await page.evaluate(() => window.positions.length);
    const latencies = [];
    const hop = async (link, target) => {
      await page.evaluate(({ target, eventTitle }) => {
        window.lastPaintMs = null;
        document.addEventListener('click', () => {
          const start = performance.now();
          const frame = () => {
            const ready = target === 'live'
              ? [...document.querySelectorAll('h1')].some(el => el.textContent === eventTitle && el.getClientRects().length)
              : [...document.querySelectorAll('button')].some(el =>
                /^(📅\s*Agenda|🎼\s*Escalas)/.test(el.textContent.trim()) && el.getClientRects().length);
            if (ready) window.lastPaintMs = performance.now() - start;
            else requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
        }, { capture: true, once: true });
      }, { target, eventTitle });
      await link.click();
      await page.waitForFunction(() => window.lastPaintMs !== null);
      latencies.push(Math.round(await page.evaluate(() => window.lastPaintMs)));
    };
    for (let i = 0; i < 10; i++) {
      await hop(back, 'dashboard');
      if (measuringBaseline) await agenda().click();
      await hop(live, 'live');
      assert.equal(await readerPosition(), 530);
    }
    const hopRequests = requests.slice(startIndex);
    const additionalSplashes = await page.evaluate(() => window.positions.length) - splashCount;
    const p95 = [...latencies].sort((a, b) => a - b)[18];
    const after = await sample();
    results.push({ variant, openingMs, initialRequests, p95, additionalSplashes,
      ...(before && after ? {
        mainThreadMs: Math.round((after.TaskDuration - before.TaskDuration) * 1000),
        heapBeforeMiB: Number((before.JSHeapUsedSize / 1048576).toFixed(1)),
        heapAfterMiB: Number((after.JSHeapUsedSize / 1048576).toFixed(1)),
      } : {}),
      navigationRsc: hopRequests.filter(path => path.endsWith('[RSC]')).length,
      navigationMemberReads: hopRequests.filter(path => path === '/api/membro/global-dashboard').length,
      navigationLiveReads: hopRequests.filter(path => path === '/api/membro/live/' + eventId).length });
    if (!measuringBaseline) {
      assert.equal(additionalSplashes, 0);
      assert.equal(hopRequests.filter(path => path.endsWith('[RSC]')).length, 0);
      await back.click();
      const portalTabs = mobile
        ? [/Solicitações/, /Repertórios/, /Perfil/, /Home$/, /Agenda$/]
        : [/Solicitações/, /Repertórios/, /Perfil/, /Início/, /Escalas/];
      const readsBeforeTabs = membersRead;
      for (let round = 0; round < 2; round++) {
        for (const tab of portalTabs) await nav(tab).click();
      }
      assert.equal(membersRead, readsBeforeTabs);
      if (output) await page.screenshot({ path: output + '/' + variant + '-agenda.png' });

      assert.ok(topic?.endsWith(':agenda'), 'private agenda Realtime topic joined');
      agendaTitle = 'Agenda atualizada por Realtime';
      const realtimeRead = page.waitForResponse(response => response.url().includes('/api/membro/global-dashboard'));
      socket.send(JSON.stringify([joinRef, null, topic, 'broadcast', { event: 'invalidate', payload: {} }]));
      await realtimeRead;
      await page.getByText(agendaTitle).filter({ visible: true }).first().waitFor({ timeout: 5000 });
      assert.equal(await page.evaluate(() => window.positions.length), splashCount);

      liveDelay = 1200;
      await live.click();
      await liveHeading().waitFor({ timeout: 900 });
      await page.getByRole('button', { name: 'Expandir leitura' }).click();
      const expanded = page.getByRole('dialog', { name: 'Leitura em tela cheia' });
      await expanded.waitFor();
      await expanded.getByText(/^Verso sintético 1\n/).evaluate(el => { el.parentElement.scrollTop = 710; });
      await page.waitForFunction(() => Object.keys(sessionStorage).some(key => key.endsWith(':focus:song-1:lyrics')));
      await page.goBack();
      await agenda().waitFor();
      assert.equal(await expanded.count(), 0);
      await page.goForward();
      await expanded.waitFor();
      assert.equal(await expanded.getByText(/^Verso sintético 1\n/).evaluate(el => el.parentElement.scrollTop), 710);
      await page.reload();
      await expanded.waitFor();
      assert.equal(await expanded.getByText(/^Verso sintético 1\n/).evaluate(el => el.parentElement.scrollTop), 710);
      if (output) await page.screenshot({ path: output + '/' + variant + '-reader.png' });
      await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));
      const checkpointKey = 'harmonics:live-checkpoint:v1';
      const checkpoint = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), checkpointKey);
      assert.ok(checkpoint?.entries?.length);
      for (const minutes of [30, 60]) {
        await page.evaluate(({ key, saved, minutes }) => {
          localStorage.setItem(key, JSON.stringify({ ...saved, savedAt: Date.now() - minutes * 60_000 }));
        }, { key: checkpointKey, saved: checkpoint, minutes });
        const relaunched = await context.newPage();
        relaunched.on('pageerror', error => errors.push(error.message));
        await relaunched.goto(new URL(memberManifest.start_url, base).href);
        const restoredReader = relaunched.getByRole('dialog', { name: 'Leitura em tela cheia' });
        await restoredReader.waitFor();
        assert.equal(await restoredReader.getByText(/^Verso sintético 1\n/).evaluate(el => el.parentElement.scrollTop), 710);
        assert.equal(await relaunched.evaluate(() => Object.keys(sessionStorage).some(key => key.endsWith(':data'))), false);
        await relaunched.close();
      }
      await page.keyboard.press('Escape');
      liveDelay = 0;
      await page.getByRole('button', { name: 'Vídeo de referência', exact: true }).click();
      await page.waitForFunction(() => window.playerStarts === 1 && window.__harmonicsGlobalPlayerInstance?.state === 1);
      const mini = page.getByRole('button', { name: 'Abrir player completo' });
      await mini.click();
      await page.getByRole('button', { name: 'Minimizar player' }).click();
      await page.getByRole('button', { name: 'Recolher mini player' }).click();
      await page.getByRole('button', { name: 'Mostrar mini player' }).click();
      await page.getByRole('button', { name: 'Próxima faixa' }).click();
      await page.getByRole('heading', { name: tracks[1].title, exact: true }).waitFor();
      await back.click();
      await mini.waitFor();
      await live.click();
      await liveHeading().waitFor();
      assert.equal(await page.evaluate(() => window.playerStarts), 1);
      assert.equal(await page.evaluate(() => window.__harmonicsGlobalPlayerInstance.state), 1);
      await page.getByRole('heading', { name: tracks[1].title, exact: true }).waitFor();
      await page.getByRole('button', { name: 'Encerrar player' }).click();

      let status = 'hidden';
      await page.evaluate(visibility => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: visibility });
        document.dispatchEvent(new Event('visibilitychange'));
      }, status);
      await page.clock.setFixedTime(new Date((expiresAt - 10) * 1000));
      status = 'visible';
      await page.evaluate(visibility => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: visibility });
        document.dispatchEvent(new Event('visibilitychange'));
      }, status);
      await liveHeading().waitFor();
      if (tokenRefreshes === 0) await page.waitForResponse(response => response.url().includes('/auth/v1/token'), { timeout: 5000 }).catch(error => {
        if (tokenRefreshes === 0) throw error;
      });
      assert.equal(tokenRefreshes, 1);
      assert.equal(await readerPosition(), 530);

      await page.getByRole('button', { name: 'Iniciar', exact: true }).click();
      await page.getByRole('button', { name: 'Confirmar', exact: true }).click();
      await page.getByRole('heading', { name: tracks[0].title }).first().waitFor();
      unavailable = true;
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await page.getByText(/últim[oa] (estado recebido|atualização)/).first().waitFor();
      await page.getByRole('heading', { name: tracks[0].title }).first().waitFor();
      unavailable = false;
      denied = true;
      await page.evaluate(() => window.dispatchEvent(new Event('online')));
      await page.getByText('Acesso revogado no ensaio.').waitFor();
      assert.equal(await liveHeading().count(), 0);
      await page.goBack();
      await agenda().waitFor();
      await nav(/Perfil/).click();
      await page.getByRole('button', { name: 'Sair da conta' }).click();
      await page.getByText(/Continuar com Google/).first().waitFor();
      assert.equal(await page.evaluate(() => Object.keys(sessionStorage).some(key => key.startsWith('harmonics:live:'))), false);
      assert.equal(await page.evaluate(() => localStorage.getItem('harmonics:live-checkpoint:v1')), null);
      activeUser = { ...user, id: nextUserId, email: 'violeta@example.test', user_metadata: { name: 'Músico Violeta' } };
      const nextSession = makeSession(activeUser, expiresAt + 3600);
      await context.addCookies([{
        url: base.origin, name: 'sb-harmonics-fixture-auth-token', value: 'base64-' + encode(nextSession),
      }]);
      await page.evaluate(next => {
        const channel = new BroadcastChannel('sb-harmonics-fixture-auth-token');
        channel.postMessage({ event: 'SIGNED_IN', session: next });
        channel.close();
      }, nextSession);
      await agenda().waitFor();
      assert.equal(await page.locator('a[href="/membro/live/' + eventId + '"]').count(), 0);
      results.at(-1).extendedChecks = 'tabs, Realtime, slow connection, history, reload, standalone relaunch, reader, player, token renewal, offline, revocation, logout, user switch';
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
} finally {
  console.log(JSON.stringify(results, null, 2));
  await browser.close();
}
