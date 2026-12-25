'use client';

import { useEffect, useMemo, useRef } from 'react';

const RESERVED_TAB_VALUES = new Set(['operacao', 'escala']);
const EVENTOS_LOCAL_TAB_VALUES = ['resumo', 'evento', 'lista', 'precos'];

function scrollToPageStart() {
  if (typeof window === 'undefined') return;

  window.requestAnimationFrame(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

function getUrlTab(paramName) {
  if (typeof window === 'undefined') return '';
  return new URL(window.location.href).searchParams.get(paramName) || '';
}

function isEventosLocalTab(paramName, key) {
  return (
    typeof window !== 'undefined' &&
    window.location.pathname === '/eventos' &&
    paramName === 'tab' &&
    EVENTOS_LOCAL_TAB_VALUES.includes(key)
  );
}

function clearUrlTab(paramName, key) {
  const url = new URL(window.location.href);
  url.searchParams.delete(paramName);
  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (nextUrl !== currentUrl) {
    window.history.replaceState({ harmonicsAdminTab: key }, '', nextUrl);
  }
}

function writeUrlTab(paramName, key, defaultKey, { replace = false } = {}) {
  if (typeof window === 'undefined') return;

  if (isEventosLocalTab(paramName, key)) {
    clearUrlTab(paramName, key);
    return;
  }

  const currentReservedTab = getUrlTab(paramName);
  const shouldPreserveReservedTab =
    RESERVED_TAB_VALUES.has(currentReservedTab) &&
    key !== currentReservedTab &&
    key !== defaultKey;

  if (shouldPreserveReservedTab) return;

  const url = new URL(window.location.href);
  if (!key || key === defaultKey) {
    url.searchParams.delete(paramName);
  } else {
    url.searchParams.set(paramName, key);
  }

  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;

  if (nextUrl !== currentUrl) {
    const state = { harmonicsAdminTab: key || defaultKey };
    if (replace) window.history.replaceState(state, '', nextUrl);
    else window.history.pushState(state, '', nextUrl);
  }
}

export default function AdminSegmentTabs({
  items = [],
  active,
  onChange,
  resetScrollOnChange = true,
  syncWithUrl = true,
  urlParamName = 'tab',
  discreto = false,
}) {
  const initializedFromUrlRef = useRef(false);
  const lastInteractionRef = useRef('external');
  const validKeys = useMemo(() => items.map((item) => item.key).filter(Boolean), [items]);
  const defaultKey = validKeys[0] || '';

  useEffect(() => {
    if (!syncWithUrl || !validKeys.length || initializedFromUrlRef.current) return;

    initializedFromUrlRef.current = true;
    const urlTab = getUrlTab(urlParamName);

    if (isEventosLocalTab(urlParamName, urlTab)) {
      clearUrlTab(urlParamName, urlTab);
      return;
    }

    if (urlTab && validKeys.includes(urlTab) && urlTab !== active) {
      lastInteractionRef.current = 'url';
      onChange?.(urlTab);
    }
  }, [active, onChange, syncWithUrl, urlParamName, validKeys]);

  useEffect(() => {
    if (!syncWithUrl || !validKeys.length) return undefined;

    function handlePopState() {
      const urlTab = getUrlTab(urlParamName);

      if (isEventosLocalTab(urlParamName, urlTab)) {
        clearUrlTab(urlParamName, urlTab);
        return;
      }

      const nextTab = urlTab || defaultKey;
      if (nextTab && validKeys.includes(nextTab)) {
        lastInteractionRef.current = 'popstate';
        onChange?.(nextTab);
        if (resetScrollOnChange) scrollToPageStart();
      }
    }

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [defaultKey, onChange, resetScrollOnChange, syncWithUrl, urlParamName, validKeys]);

  useEffect(() => {
    if (!syncWithUrl || !validKeys.length || !active || !validKeys.includes(active)) return;
    if (!initializedFromUrlRef.current) return;

    const urlTab = getUrlTab(urlParamName) || defaultKey;
    if (urlTab === active) return;

    const shouldReplace = lastInteractionRef.current === 'url' || lastInteractionRef.current === 'popstate';
    writeUrlTab(urlParamName, active, defaultKey, { replace: shouldReplace });
    lastInteractionRef.current = 'external';
  }, [active, defaultKey, syncWithUrl, urlParamName, validKeys]);

  const botoesRef = useRef([]);
  // Padrão de abas da WAI-ARIA APG com ativação manual: setas, Home e End só movem o foco; Enter ou Espaço
  // (o clique nativo do botão) seleciona. Igual em qualquer largura: a ativação automática por seta trocava de
  // aba a cada tecla e, no desktop (aba sincronizada com a URL), trocas em sequência não selecionavam (Critic r5).
  function aoTeclar(evento, indice) {
    const total = items.length;
    const destino = { ArrowRight: indice + 1, ArrowLeft: indice - 1, ArrowDown: indice + 1, ArrowUp: indice - 1, Home: 0, End: total - 1 }[evento.key];
    if (destino === undefined || !total) return;
    evento.preventDefault();
    botoesRef.current[(destino + total) % total]?.focus();
  }

  function handleTabChange(key) {
    lastInteractionRef.current = 'click';
    onChange?.(key);
    if (syncWithUrl) writeUrlTab(urlParamName, key, defaultKey);
    if (resetScrollOnChange) scrollToPageStart();
  }

  return (
    <nav
      aria-label="Seções"
      className="relative z-0 -mx-1 overflow-x-auto overscroll-x-contain px-1 pb-1 [-webkit-overflow-scrolling:touch] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <div role="tablist" aria-label="Abas da seção" className={discreto ? 'hx-chave' : 'hx-abas min-w-full md:inline-grid md:min-w-0'}>
        {items.map((item, indice) => {
          const selected = active === item.key;
          const temAtiva = items.some((x) => x.key === active);
          return (
            <button
              key={item.key}
              ref={(el) => { botoesRef.current[indice] = el; }}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected || (!temAtiva && indice === 0) ? 0 : -1}
              onKeyDown={(e) => aoTeclar(e, indice)}
              onClick={() => handleTabChange(item.key)}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
