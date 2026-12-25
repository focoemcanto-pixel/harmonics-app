'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import AdminSidebar from '@/components/admin/AdminSidebar';
import AdminTopbar from '@/components/admin/AdminTopbar';
import AdminMobileTopbar from '@/components/admin/AdminMobileTopbar';
import AdminBottomNav from '@/components/admin/AdminBottomNav';
import MobileMoreSheet from '@/components/admin/shell/MobileMoreSheet';
import CommandPalette from '@/components/admin/shell/CommandPalette';
import { AdminShellContext } from '@/components/admin/shell/AdminShellContext';
import DeferredOnboardingMount from '@/components/onboarding/DeferredOnboardingMount';
import { useAuth } from '@/contexts/AuthContext';
import { redirectToLogin } from '@/lib/auth/logoutRedirect';
import useWorkspaceMe from '@/hooks/useWorkspaceMe';
import useCurrentWorkspace from '@/hooks/useCurrentWorkspace';
import {
  ADMIN_MOBILE_PRIMARY_KEYS,
  ADMIN_NAV_SECTIONS,
  filterNavSections,
  findActiveChild,
  findActiveNavItem,
} from '@/lib/admin/navigation';

// Abas do dock (exceto a Hoje), na ordem do toque mais provável depois de abrir: Agenda primeiro.
const ROTAS_DO_DOCK = ADMIN_MOBILE_PRIMARY_KEYS
  .filter((key) => key !== 'dashboard')
  .map((key) => ADMIN_NAV_SECTIONS.flatMap((section) => section.items).find((item) => item.key === key)?.href)
  .filter(Boolean);

const CLIENT_PANEL_GUIDE_KEYS = ['harmonics:onboarding-tour:v1', 'harmonics:client-panel:onboarding'];
const SIDEBAR_PREF_KEY = 'harmonics:admin-sidebar-collapsed';

function isMobileViewport() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-width: 767px)').matches;
}

function stripClientPanelGuideFromHref(href) {
  if (!href) return href;
  try {
    const url = new URL(href, typeof window !== 'undefined' ? window.location.origin : 'https://app.bandaharmonics.com');
    url.searchParams.delete('guide');
    url.searchParams.delete('onboarding');
    url.searchParams.delete('returnTo');
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return href.split('?')[0] || href;
  }
}

function clearClientPanelGuideStorage() {
  if (typeof window === 'undefined') return;
  try {
    CLIENT_PANEL_GUIDE_KEYS.forEach((key) => {
      window.localStorage.removeItem(key);
      window.sessionStorage.removeItem(key);
    });
  } catch {
    // storage indisponível (aba privada/bloqueada) não deve quebrar a navegação.
  }
}

const SIDEBAR_PREF_EVENT = 'harmonics:admin-sidebar-pref';

function readSidebarPref() {
  try {
    return window.localStorage.getItem(SIDEBAR_PREF_KEY) === '1';
  } catch {
    return false;
  }
}

function subscribeSidebarPref(callback) {
  window.addEventListener(SIDEBAR_PREF_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(SIDEBAR_PREF_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

function writeSidebarPref(collapsed) {
  try {
    window.localStorage.setItem(SIDEBAR_PREF_KEY, collapsed ? '1' : '0');
  } catch {
    // preferência visual apenas.
  }
  window.dispatchEvent(new Event(SIDEBAR_PREF_EVENT));
}

/**
 * Frame persistente do admin. Montado uma única vez em app/(admin)/layout.js: menu, topo,
 * navegação mobile, permissões do workspace e onboarding não são reconstruídos a cada tela.
 * As páginas continuam usando <AdminShell pageTitle=… mobileActions=…>, que só registra
 * esses dados aqui (ver components/layout/AdminShell.jsx).
 */
export default function AdminFrame({ children }) {
  const router = useRouter();
  const pathname = usePathname();
  const [cascaAquecida, setCascaAquecida] = useState(() => pathname !== '/dashboard');
  useEffect(() => {
    if (cascaAquecida) return undefined;
    const ocioso = window.requestIdleCallback || ((f) => setTimeout(f, 1500));
    const cancela = window.cancelIdleCallback || clearTimeout;
    const id = ocioso(() => setCascaAquecida(true), { timeout: 4000 });
    return () => cancela(id);
  }, [cascaAquecida]);
  const searchParams = useSearchParams();
  const { user, initialized, loading } = useAuth();
  const [moreOpen, setMoreOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const collapsed = useSyncExternalStore(subscribeSidebarPref, readSidebarPref, () => false);
  const [lastPathname, setLastPathname] = useState(pathname);
  const [meta, setMetaState] = useState({});
  const contentRef = useRef(null);
  const prefetchedRef = useRef(new Map());

  const authReady = Boolean(initialized && !loading && user);
  const { workspaceMe, modules, role, loading: workspaceLoading, error: workspaceError } = useWorkspaceMe({ enabled: authReady });
  const { workspace, loading: currentWorkspaceLoading } = useCurrentWorkspace();

  const toggleCollapsed = useCallback(() => {
    writeSidebarPref(!readSidebarPref());
  }, []);

  // Fecha menus abertos ao trocar de tela (ajuste de estado durante a renderização).
  if (lastPathname !== pathname) {
    setLastPathname(pathname);
    setMoreOpen(false);
    setSearchOpen(false);
  }

  // Usuário autenticado sem workspace (cadastro interrompido antes do bootstrap):
  // em vez de um painel vazio, retoma a criação do workspace.
  // Conta que só é músico/membro (sem membership administrativa): o lugar dela é o portal /membro.
  useEffect(() => {
    if (workspaceError?.code === 'MEMBER_ONLY') {
      router.replace('/membro');
      return;
    }
    if (workspaceError?.code === 'NO_WORKSPACE' && pathname !== '/workspace/new') {
      router.replace('/workspace/new');
    }
  }, [workspaceError, pathname, router]);

  // Assinatura só para workspaces de clientes (o interno da Harmonics não tem plano a contratar).
  const workspacePlanKey = String(workspaceMe?.workspace?.plan_key || workspace?.workspace?.plan_key || '').toLowerCase();
  const showClientBilling = Boolean(workspacePlanKey) && workspacePlanKey !== 'internal';

  const visibleSections = useMemo(
    () => filterNavSections({ modules, loading: workspaceLoading, showClientBilling }),
    [modules, workspaceLoading, showClientBilling]
  );
  const visibleItems = useMemo(() => visibleSections.flatMap((section) => section.items), [visibleSections]);
  const mobilePrimaryItems = useMemo(
    () => ADMIN_MOBILE_PRIMARY_KEYS.map((key) => visibleItems.find((item) => item.key === key)).filter(Boolean),
    [visibleItems]
  );
  const prefetchableAdminHrefs = useMemo(() => visibleItems.map((item) => item.href), [visibleItems]);

  const isClientPublicRoute = pathname?.startsWith('/cliente/') || pathname?.startsWith('/contrato/');
  const isClientPanelGuideParam = searchParams?.get('guide') === 'client-panel' || searchParams?.get('onboarding') === 'client-panel';
  const forceTemplateGuide = pathname === '/contratos/templates' && (searchParams?.get('guide') === 'template' || searchParams?.get('onboarding') === 'template');
  const forceFreshWorkspaceTour = pathname === '/dashboard' && (
    searchParams?.get('onboarding') === 'fresh-workspace' || searchParams?.get('tour') === 'workspace-created'
  );

  useEffect(() => {
    if (initialized && !loading && !user && pathname !== '/login') {
      redirectToLogin();
    }
  }, [initialized, loading, pathname, user]);

  const prefetch = useCallback((href) => {
    if (!href) return;
    const clean = stripClientPanelGuideFromHref(href);
    // Evita repetir o mesmo prefetch em sequência (hover/foco); o cache do roteador cuida do resto.
    const last = prefetchedRef.current.get(clean) || 0;
    if (Date.now() - last < 30000) return;
    prefetchedRef.current.set(clean, Date.now());
    try {
      router.prefetch(clean);
    } catch {
      // Prefetch é apenas otimização de navegação.
    }
  }, [router]);

  // Na Hoje (vinda do servidor com a sessão já validada), as abas do dock no celular são páginas estáticas, iguais
  // para todos e sem dado de usuário: o código delas vem logo que a página termina de carregar e fica ociosa, sem
  // esperar sessão e workspace no navegador (com o clique logo após abrir, a Agenda chegava a 804 ms, 25/12).
  useEffect(() => {
    if (pathname !== '/dashboard' || typeof window === 'undefined' || !isMobileViewport()) return undefined;
    if (navigator.connection?.saveData) return undefined;
    let id = null;
    const run = () => ROTAS_DO_DOCK.forEach(prefetch);
    const agendar = () => {
      id = 'requestIdleCallback' in window ? window.requestIdleCallback(run, { timeout: 1200 }) : window.setTimeout(run, 300);
    };
    if (document.readyState === 'complete') agendar();
    else window.addEventListener('load', agendar, { once: true });
    return () => {
      window.removeEventListener('load', agendar);
      if (id === null) return;
      if ('requestIdleCallback' in window) window.cancelIdleCallback?.(id);
      else window.clearTimeout(id);
    };
  }, [pathname, prefetch]);

  // Pré-carrega as telas do menu uma única vez por sessão (desktop), com a página já ociosa.
  useEffect(() => {
    if (!authReady || isClientPublicRoute || workspaceLoading || typeof window === 'undefined') return undefined;
    // No celular, só as abas principais do dock (rotas estáticas, leves) e nunca no modo economia de dados:
    // sem isso a 1ª visita a cada aba buscava código e página no clique (Agenda 785 ms no Chromium 4×, 24/12).
    const celular = isMobileViewport();
    if (celular && navigator.connection?.saveData) return undefined;
    // Nunca a própria tela: a Hoje é dinâmica (consulta o banco) e só disputaria a rede com as outras abas.
    const alvos = (celular ? mobilePrimaryItems.map((item) => item.href) : prefetchableAdminHrefs.slice(0, 12)).filter((href) => href !== pathname);
    const run = () => alvos.forEach(prefetch);
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(run, { timeout: 2500 });
      return () => window.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(run, 900);
    return () => window.clearTimeout(timer);
  }, [authReady, isClientPublicRoute, mobilePrimaryItems, pathname, prefetch, prefetchableAdminHrefs, workspaceLoading]);

  useEffect(() => {
    if (typeof window === 'undefined' || isClientPublicRoute || !isClientPanelGuideParam) return;

    clearClientPanelGuideStorage();

    const current = new URL(window.location.href);
    current.searchParams.delete('guide');
    current.searchParams.delete('onboarding');
    current.searchParams.delete('returnTo');

    const cleanUrl = `${current.pathname}${current.search}${current.hash}` || '/dashboard';
    window.history.replaceState(null, '', cleanUrl);
    if (process.env.NODE_ENV !== 'production') console.debug('[ONBOARDING][GUIDE_PARAM_STRIPPED]', { cleanUrl });
    router.replace(cleanUrl, { scroll: false });
  }, [isClientPanelGuideParam, isClientPublicRoute, router, pathname, searchParams]);

  useEffect(() => {
    if (typeof window === 'undefined' || isClientPublicRoute) return;
    clearClientPanelGuideStorage();
  }, [isClientPublicRoute, pathname]);

  // Tour guiado só quando pedido explicitamente pela URL (template de contrato ou workspace recém-criado).
  const showTour = !isClientPublicRoute && !isClientPanelGuideParam && (forceTemplateGuide || forceFreshWorkspaceTour);

  // Fecha menus e reanima a entrada do conteúdo a cada troca de tela, sem remontar a página.
  useEffect(() => {
    const node = contentRef.current;
    if (!node) return;
    node.removeAttribute('data-hx-enter');
    void node.offsetWidth;
    node.setAttribute('data-hx-enter', 'true');
  }, [pathname]);

  // Atalho Ctrl/⌘+K para a busca rápida de telas.
  useEffect(() => {
    function handleKey(event) {
      if ((event.metaKey || event.ctrlKey) && String(event.key).toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen((value) => !value);
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const handleNavigate = useCallback((href) => {
    setMoreOpen(false);
    setSearchOpen(false);
    clearClientPanelGuideStorage();
    const cleanHref = stripClientPanelGuideFromHref(href);
    prefetch(cleanHref);
    router.push(cleanHref);
  }, [prefetch, router]);

  const setMeta = useCallback((next) => {
    setMetaState((current) => {
      const keys = ['pageTitle', 'mobileSubtitle', 'mobileActions', 'activeItem'];
      if (keys.every((key) => current[key] === next[key])) return current;
      return next;
    });
  }, []);

  const openSearch = useCallback(() => setSearchOpen(true), []);
  const openMore = useCallback(() => setMoreOpen(true), []);
  const contextValue = useMemo(() => ({ setMeta, openSearch, openMore }), [setMeta, openSearch, openMore]);

  const activeItem = useMemo(() => findActiveNavItem(pathname), [pathname]);
  const activeChild = useMemo(() => findActiveChild(pathname, activeItem), [activeItem, pathname]);
  const activeSection = useMemo(
    () => ADMIN_NAV_SECTIONS.find((section) => section.items.some((item) => item.key === activeItem?.key)) || null,
    [activeItem]
  );
  const title = meta.pageTitle || activeItem?.label || 'Harmonics';
  const breadcrumbChild = activeChild && activeChild.href !== activeItem?.href ? activeChild.label : null;

  if (initialized && !loading && !user) {
    return null;
  }

  const showDashboardOnboarding = !isClientPanelGuideParam && pathname === '/dashboard';
  // Na Hoje, a tela inteira é o artefato Instrumento: cabeçalho, dock e "Mais" próprios (todos os módulos seguem no Mais e na busca).
  const instrumento = pathname === '/dashboard';
  // A casca (menu, barras, dock) não é desmontada ao entrar na Hoje: fica montada e escondida, para que sair da Hoje
  // não monte tudo de novo (perfil de 24/12: entrar e sair da Hoje eram as trocas mais lentas). Na abertura fria direto
  // na Hoje ela só monta depois de a Hoje ficar ociosa, para não pesar na hidratação do dial.
  const cascaVisivel = !instrumento;
  const cascaMontada = cascaVisivel || cascaAquecida;
  const showOperationalRouteOnboarding = !isClientPanelGuideParam && (showTour || forceTemplateGuide) && pathname !== '/dashboard';

  return (
    <AdminShellContext.Provider value={contextValue}>
      <div className="hx-admin min-h-[100dvh]">
        <div className="flex min-h-[100dvh]">
          {cascaMontada ? <div style={{ display: cascaVisivel ? 'contents' : 'none' }}><AdminSidebar
            sections={visibleSections}
            workspace={workspace}
            workspaceLoading={currentWorkspaceLoading}
            collapsed={collapsed}
            onToggleCollapsed={toggleCollapsed}
            onPrefetch={prefetch}
          /></div> : null}

          <div className="flex min-w-0 flex-1 flex-col">
            {cascaMontada ? <div style={{ display: cascaVisivel ? 'contents' : 'none' }}><AdminTopbar
              sectionLabel={activeSection?.label === activeItem?.label ? undefined : activeSection?.label}
              title={activeItem?.label || title}
              childLabel={breadcrumbChild}
              onOpenSearch={() => setSearchOpen(true)}
              role={role || workspaceMe?.role}
              workspaceName={workspace?.displayName}
            /></div> : null}
            {cascaMontada ? <div style={{ display: cascaVisivel ? 'contents' : 'none' }}><AdminMobileTopbar
              title={title}
              subtitle={meta.mobileSubtitle}
              actions={meta.mobileActions}
              workspaceName={workspace?.displayName}
              workspaceLoading={currentWorkspaceLoading}
              onOpenSearch={() => setSearchOpen(true)}
            /></div> : null}

            <main
              id="admin-content"
              ref={contentRef}
              className={instrumento ? 'w-full min-w-0' : 'mx-auto w-full min-w-0 max-w-[1440px] overflow-x-clip px-4 pb-[calc(env(safe-area-inset-bottom,0px)+var(--hx-mobile-nav-h)+24px)] pt-4 md:px-6 md:pb-12 md:pt-6 lg:px-8'}
            >
              {showDashboardOnboarding ? (
                <DeferredOnboardingMount variant="dashboard" showTour={showTour} dashboardTimelineLimit={6} />
              ) : null}

              {showOperationalRouteOnboarding ? (
                <DeferredOnboardingMount variant="route" showTour={showTour || forceTemplateGuide} />
              ) : null}

              {children}
            </main>
          </div>
        </div>

        {cascaMontada ? <div style={{ display: cascaVisivel ? 'contents' : 'none' }}><AdminBottomNav items={mobilePrimaryItems} onOpenMore={() => setMoreOpen(true)} moreActive={moreOpen} onPrefetch={prefetch} /></div> : null}
        <MobileMoreSheet
          todasLarguras={instrumento}
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          onNavigate={handleNavigate}
          onPrefetch={prefetch}
          visibleSections={visibleSections}
          workspaceRole={role || workspaceMe?.role}
        />
        {searchOpen ? <CommandPalette
          open
          onClose={() => setSearchOpen(false)}
          sections={visibleSections}
          onNavigate={handleNavigate}
          onPrefetch={prefetch}
        /> : null}
      </div>
    </AdminShellContext.Provider>
  );
}

export { clearClientPanelGuideStorage, stripClientPanelGuideFromHref };
