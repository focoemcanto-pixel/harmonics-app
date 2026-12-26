'use client';

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import MemberDashboard from '@/app/membro/MemberDashboard';
import MemberLive from './MemberLive';
import MemberLink, { MemberNavigation } from './MemberLink';
import { MemberAnimatedStartup } from './MemberStartupShell';
import { useGlobalPlayerControls } from '@/components/player/GlobalPlayerProvider';
import { supabase } from '@/lib/supabase';
import { clearLiveCheckpoint, clearLiveResume, isMemberStandalone, restoreLiveCheckpoint } from '@/lib/membro/live-resume.mjs';
import { clearLiveSeeds } from '@/lib/membro/live-prefetch.mjs';
import { bestPack, liveOffline } from '@/lib/membro/live-offline.mjs';
import { storedSessionUserId } from '@/lib/auth/stored-session.mjs';

// A sessão do login fica guardada até a pessoa sair. Sem rede e com o acesso vencido, a biblioteca informa "sem sessão"
// mesmo com ela guardada; nesse caso vale a última conta confirmada neste aparelho, só para ler o que está guardado,
// e só se a sessão guardada for dessa mesma conta (outra pessoa logada no mesmo navegador não lê o que é dela).
const storedOwner = () => storedSessionUserId(document.cookie);
const hasStoredSession = () => storedOwner() !== null;
const localDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(new Date());
const OFFLINE_WAIT_MS = 2500;

function MemberWorkspace({ eventId, prepare }) {
  const [lastEventId, setLastEventId] = useState(eventId);
  if (eventId && eventId !== lastEventId) setLastEventId(eventId);
  const retainedEventId = eventId || lastEventId;
  const [userId, setUserId] = useState(supabase ? undefined : null);
  const identity = useRef(undefined);
  const { actions: { closeSession } } = useGlobalPlayerControls();
  const stopPlayer = useEffectEvent(closeSession);
  const scroll = useRef(new Map());
  const previousRoute = useRef(eventId);
  const restoredOnLaunch = useRef(false);
  const navigate = href => {
    scroll.current.set(eventId, window.scrollY);
    window.history.pushState(null, '', href);
  };

  // Assim que a pessoa é identificada (com ou sem rede): cópia vencida sai do aparelho e pendência com mais de 30 dias vira aviso.
  useEffect(() => { if (userId) { void liveOffline.list(userId); void liveOffline.expireOld(userId); } }, [userId]);

  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    const openStored = async () => {
      if (!alive || identity.current !== undefined || !hasStoredSession()) return false;
      const owner = await liveOffline.owner();
      if (!alive || !owner || owner !== storedOwner() || identity.current !== undefined) return false;
      const packs = await liveOffline.list(owner);
      if (!alive || !packs.length || identity.current !== undefined) return false;
      identity.current = owner;
      if (window.location.pathname.replace(/\/$/, '') === '/membro') {
        const resume = restoreLiveCheckpoint(owner) || bestPack(packs, localDay());
        if (resume) window.history.replaceState(null, '', '/membro/live/' + encodeURIComponent(resume));
      }
      setUserId(owner);
      return true;
    };
    const timer = setTimeout(() => { void openStored(); }, navigator.onLine === false ? 0 : OFFLINE_WAIT_MS);
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const next = session?.user?.id ?? null;
      const previous = identity.current;
      if (!next && event !== 'SIGNED_OUT' && hasStoredSession()) {
        void openStored().then(opened => {
          if (alive && !opened && identity.current === undefined) { identity.current = null; setUserId(null); }
        });
        return;
      }
      if (next === previous) return;
      if (previous || event === 'SIGNED_OUT') {
        clearLiveResume();
        clearLiveSeeds();
        void liveOffline.wipe();
        clearLiveCheckpoint();
        stopPlayer();
        scroll.current.clear();
      }
      identity.current = next;
      // Sem isto, quem abre direto no Live ficaria sem cópia nem fila no aparelho.
      if (next) void liveOffline.setOwner(next);
      setUserId(next);
    });
    return () => { alive = false; clearTimeout(timer); subscription.unsubscribe(); };
  }, []);

  useLayoutEffect(() => {
    if (restoredOnLaunch.current || userId === undefined) return;
    restoredOnLaunch.current = true;
    // O app instalado abre em /membro?source=pwa: essa marca não impede retomar o Live.
    const search = window.location.search;
    if (!userId || eventId || (search && search !== '?source=pwa') || window.location.hash || !isMemberStandalone()) return;
    const resume = restoreLiveCheckpoint(userId);
    if (resume) window.history.replaceState(null, '', '/membro/live/' + encodeURIComponent(resume));
  }, [userId, eventId]);

  useLayoutEffect(() => {
    const original = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    return () => { history.scrollRestoration = original; };
  }, []);

  useLayoutEffect(() => {
    if (previousRoute.current !== eventId) {
      if (!eventId) clearLiveCheckpoint();
      window.scrollTo({ top: scroll.current.get(eventId) || 0, behavior: 'instant' });
      previousRoute.current = eventId;
    }
    const save = () => scroll.current.set(eventId, window.scrollY);
    window.addEventListener('scroll', save, { passive: true });
    return () => window.removeEventListener('scroll', save);
  }, [eventId]);

  return (
    <MemberNavigation.Provider value={navigate}>
      {/* Largura cheia: a partir de 700 px o portal centraliza pelo body (grid), e uma caixa sem largura deixaria o #app com 0 px. */}
      <div hidden={Boolean(eventId)} data-member-dashboard className="w-full">
        <MemberDashboard routeActive={!eventId} />
      </div>
      {retainedEventId && (
        <div hidden={!eventId} data-member-live className="w-full self-start">
          {userId ? (
            <MemberLive
              key={userId + ':' + retainedEventId}
              eventId={retainedEventId}
              userId={userId}
              routeActive={Boolean(eventId)}
              prepareRequested={Boolean(eventId && prepare)}
            />
          ) : userId === undefined ? (
            <MemberAnimatedStartup live />
          ) : (
            <main className="grid min-h-[100dvh] place-content-center gap-4 bg-[#0a0810] p-6 text-center text-white">
              <p>Entre no portal do membro para abrir o Live.</p>
              <MemberLink href="/membro" className="rounded-xl bg-violet-600 p-3 font-bold">Abrir portal do membro</MemberLink>
            </main>
          )}
        </div>
      )}
    </MemberNavigation.Provider>
  );
}

export default function MemberRouteShell({ children }) {
  const path = usePathname()?.replace(/\/$/, '');
  const params = useSearchParams();
  const live = path?.match(/^\/membro\/live\/([^/]+)$/);
  const dashboard = path === '/membro' && params?.get('guide')?.trim().toLowerCase() !== 'member-panel-demo';
  if (!dashboard && !live) return children;
  let eventId = null;
  if (live) {
    try { eventId = decodeURIComponent(live[1]); } catch { eventId = live[1]; }
  }
  return <MemberWorkspace eventId={eventId} prepare={params?.get('prepare') === '1'} />;
}
