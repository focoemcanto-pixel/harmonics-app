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

  useEffect(() => {
    if (!supabase) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      const next = session?.user?.id ?? null;
      const previous = identity.current;
      if (next === previous) return;
      if (previous || event === 'SIGNED_OUT') {
        clearLiveResume();
        clearLiveCheckpoint();
        stopPlayer();
        scroll.current.clear();
      }
      identity.current = next;
      setUserId(next);
    });
    return () => subscription.unsubscribe();
  }, []);

  useLayoutEffect(() => {
    if (restoredOnLaunch.current || userId === undefined) return;
    restoredOnLaunch.current = true;
    if (!userId || eventId || window.location.hash || !isMemberStandalone()) return;
    // The installed app opens at /membro?source=pwa. Other parameters can
    // request an explicit destination, so leave those launches alone.
    const launchParams = new URLSearchParams(window.location.search);
    if ([...launchParams].some(([name, value]) => name !== 'source' || value !== 'pwa')) return;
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
      <div hidden={Boolean(eventId)} data-member-dashboard>
        <MemberDashboard routeActive={!eventId} />
      </div>
      {retainedEventId && (
        <div hidden={!eventId} data-member-live>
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
