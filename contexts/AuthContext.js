'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { carregarSupabase } from '@/lib/supabase-sob-demanda';
import { definirDonoDaSessao } from '@/lib/cache-sessao';
import { redirectToLogin } from '@/lib/auth/logoutRedirect';
import { forgetStoredSession } from '@/lib/auth/stored-session.mjs';
import AppShellSkeleton from '@/components/layout/AppShellSkeleton';

export const AuthContext = createContext(null);

// Rotas cuja página já vem renderizada pelo servidor com a sessão validada (auth.getUser + RLS):
// mostram o conteúdo do servidor enquanto a sessão do navegador é confirmada.
const ROTAS_COM_SERVIDOR = new Set(['/dashboard']);

export function AuthProvider({ children }) {
  const rotaComServidor = ROTAS_COM_SERVIDOR.has(usePathname() || '');
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [profileResolved, setProfileResolved] = useState(false);
  const sessionFlowRef = useRef(Promise.resolve());
  const isMountedRef = useRef(false);
  const bootstrapResolvedRef = useRef(false);
  const lastSessionFingerprintRef = useRef(null);
  const initializedRef = useRef(false);
  const manualSignOutRef = useRef(false);
  const [sessionEndReason, setSessionEndReason] = useState(null);

  useEffect(() => {
    initializedRef.current = initialized;
  }, [initialized]);

  // Uma só consulta de perfil por usuário em voo: INITIAL_SESSION e o bootstrap por getSession
  // podiam disparar duas leituras idênticas em paralelo na mesma carga.
  const profileInFlightRef = useRef(null);
  const fetchProfileOnce = useCallback((userId) => {
    const atual = profileInFlightRef.current;
    if (atual && atual.userId === userId) return atual.promise;
    // O builder do supabase é um thenable que refaz a requisição a cada then: vira promessa uma vez só.
    const promise = carregarSupabase().then((supabase) => supabase.from('profiles').select('*').eq('id', userId).single());
    const registro = { userId, promise };
    profileInFlightRef.current = registro;
    promise.finally(() => {
      if (profileInFlightRef.current === registro) profileInFlightRef.current = null;
    }).catch(() => {});
    return promise;
  }, []);

  const loadProfile = useCallback(async (user) => {
    try {
      const { data, error } = await fetchProfileOnce(user.id);

      if (error) throw error;

      setUser(user);
      setProfile(data);
      setProfileResolved(true);
      setAuthError(null);
      console.info('[Auth] perfil resolvido', {
        userId: user?.id || null,
        role: data?.role || null,
      });
    } catch (error) {
      console.error('Erro ao carregar perfil:', error);
      setUser(user);
      setProfile(null);
      setProfileResolved(true);
      // Falha de perfil não deve bloquear a liberação da sessão
    }
  }, [fetchProfileOnce]);

  const applySessionState = useCallback((session) => {
    // Caches das telas presos à identidade: saída, expiração ou outra conta esvaziam tudo.
    definirDonoDaSessao(session?.user?.id || null);
    if (session?.user) {
      setUser(session.user);
      setProfileResolved(false);
      setSessionEndReason(null);
      return session.user;
    }

    setUser(null);
    setProfile(null);
    setProfileResolved(true);
    return null;
  }, []);

  const runSessionFlow = useCallback((session, source = 'unknown', options = {}) => {
    const { markLoading = false, force = false } = options;
    const sessionFingerprint = session?.access_token || session?.user?.id || 'no-session';

    if (!force && lastSessionFingerprintRef.current === sessionFingerprint && initializedRef.current) {
      return sessionFlowRef.current;
    }

    sessionFlowRef.current = sessionFlowRef.current
      .catch(() => undefined)
      .then(async () => {
        if (!isMountedRef.current) return;

        console.info('[Auth] sync session', {
          source,
          hasSession: Boolean(session?.user),
          userId: session?.user?.id || null,
        });

        setAuthError(null);
        if (markLoading) setLoading(true);
        const sessionUser = applySessionState(session);
        if (!isMountedRef.current) return;
        lastSessionFingerprintRef.current = sessionFingerprint;
        bootstrapResolvedRef.current = true;
        setInitialized(true);
        setLoading(false);

        if (sessionUser) {
          loadProfile(sessionUser).catch((error) => {
            console.warn('[Auth] perfil indisponível no bootstrap, liberando app sem perfil:', error);
            setProfileResolved(true);
          });
        }
      })
      .catch((error) => {
        if (!isMountedRef.current) return;
        console.error('[Auth] falha ao sincronizar sessão:', error);
        setAuthError(error?.message || 'Erro ao sincronizar sessão');
        bootstrapResolvedRef.current = true;
        setInitialized(true);
        setLoading(false);
      });

    return sessionFlowRef.current;
  }, [applySessionState, loadProfile]);

  useEffect(() => {
    let active = true;
    isMountedRef.current = true;

    const bootstrapWatchdog = setTimeout(() => {
      if (!active || bootstrapResolvedRef.current) return;
      console.warn('[Auth] bootstrap excedeu tempo limite, liberando interface');
      bootstrapResolvedRef.current = true;
      setInitialized(true);
      setLoading(false);
    }, 8000);

    let subscription = null;
    (async () => {
    let supabase = null;
    try {
      supabase = await carregarSupabase();
    } catch (error) {
      console.error('[Auth] falha ao carregar o cliente Supabase:', error);
    }
    if (!active) return;
    if (!supabase) {
      const errorMessage = 'Supabase client indisponível no browser';
      console.error('[Auth] erro crítico:', errorMessage);
      setAuthError(errorMessage);
      setLoading(false);
      setInitialized(true);
      clearTimeout(bootstrapWatchdog);
      return;
    }

    ({ data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!active) return;
        console.info('[Auth] onAuthStateChange', {
          event,
          hasSession: Boolean(session?.user),
          userId: session?.user?.id || null,
        });

        if (event === 'INITIAL_SESSION') {
          await runSessionFlow(session, 'listener:INITIAL_SESSION', { markLoading: true, force: true });
          return;
        }

        // Conta confirmada: outra conta que tenha usado o Live neste aparelho perde o que guardou.
        if (session?.user?.id && typeof indexedDB !== 'undefined') void import('@/lib/membro/live-offline.mjs').then((m) => m.liveOffline.setOwner(session.user.id)).catch(() => {});

        if (event === 'SIGNED_OUT' && !session?.user) {
          // Sair por qualquer tela apaga também o que o Live guardou neste aparelho.
          if (typeof indexedDB !== 'undefined') void import('@/lib/membro/live-offline.mjs').then((m) => m.liveOffline.wipe()).catch(() => {});
          setSessionEndReason(manualSignOutRef.current ? 'manual' : 'expired');
          manualSignOutRef.current = false;
        }

        await runSessionFlow(session, `listener:${event}`);
      }
    ));

    (async () => {
      try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error) throw error;
        if (!active) return;
        if (bootstrapResolvedRef.current) return;
        await runSessionFlow(session, 'bootstrap:getSession', { markLoading: true });
      } catch (error) {
        if (!active) return;
        console.error('[Auth] falha no bootstrap de sessão:', error);
        setAuthError(error?.message || 'Erro ao verificar sessão');
        setInitialized(true);
        setLoading(false);
      }
    })();
    })();

    return () => {
      active = false;
      isMountedRef.current = false;
      clearTimeout(bootstrapWatchdog);
      subscription?.unsubscribe();
    };
  }, [runSessionFlow]);

  async function signIn(email, password) {
    setAuthError(null);
    const supabase = await carregarSupabase();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) throw error;

    // Carregar profile e usar o retorno direto (não o state) para evitar race condition
    const { data: userProfile, error: profileError } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .single();

    if (profileError) throw profileError;

    setUser(data.user);
    setProfile(userProfile);

    return data;
  }

  async function signOut({ redirect = false, onAfterSignOut } = {}) {
    let success = false;

    try {
      manualSignOutRef.current = true;
      setSessionEndReason('manual');
      if (typeof window !== 'undefined' && profile?.email) {
        try {
          const existing = JSON.parse(localStorage.getItem('accessHistory') || '[]');
          const updated = [
            { email: profile.email, name: profile.name || profile.email, lastAccess: new Date().toISOString() },
            ...existing.filter((h) => h.email !== profile.email),
          ].slice(0, 5);
          localStorage.setItem('accessHistory', JSON.stringify(updated));
        } catch {
          // Ignore storage errors
        }
      }
      const supabase = await carregarSupabase();
      const out = await supabase.auth.signOut().catch((error) => ({ error }));
      // Sem rede a biblioteca não apaga a sessão guardada nem avisa SIGNED_OUT: apaga aqui, com o que o Live guardou.
      if (out?.error) {
        try { await supabase.auth.stopAutoRefresh?.(); } catch { /* segue */ }
        forgetStoredSession();
        if (typeof indexedDB !== 'undefined') await import('@/lib/membro/live-offline.mjs').then((m) => m.liveOffline.wipe()).catch(() => {});
      }
      success = true;
    } catch (error) {
      console.error('Erro ao fazer logout:', error);
      forgetStoredSession();
    } finally {
      setUser(null);
      setProfile(null);
      setProfileResolved(true);
      setInitialized(true);
      setLoading(false);

      if (redirect) {
        redirectToLogin();
      }

      if (typeof onAfterSignOut === 'function') {
        onAfterSignOut(success);
      }
    }

    return success;
  }

  const value = {
    user,
    profile,
    role: profile?.role || null,
    profileResolved,
    loading,
    initialized,
    authError,
    sessionEndReason,
    signIn,
    signOut,
  };

  return (
    <AuthContext.Provider value={value}>
      {/* Com usuário já validado no servidor, a tela renderiza no servidor; o cliente confirma a sessão em seguida. */}
      {initialized || rotaComServidor ? children : <AppShellSkeleton label="Restaurando sessão" />}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider');
  }
  return context;
}
