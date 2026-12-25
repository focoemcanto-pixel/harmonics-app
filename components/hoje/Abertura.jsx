'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import '@/app/(admin)/dashboard/abertura.css';
import '@/app/(admin)/dashboard/abertura-icone.css'; // botão embutido: o 1º quadro já tem o ícone decodificado
import { ALINHAR, CONTINUAR } from './abertura-scripts.mjs';

// Abertura animada da Hoje: só na abertura fria do documento (o HTML veio do servidor com a camada).
// Em troca de aba dentro do app a camada não existe: o componente monta no cliente e devolve nada.
const HOJE_PRONTA = '.hxi[data-instrumento]:not([role="status"])';
const SAIDA_MS = 520; // íris (440 ms) + folga
const TRAVA_MS = 12000;

let ativa = null; // null = ainda não decidido neste documento
const ouvintes = new Set();
const assinar = (f) => { ouvintes.add(f); return () => ouvintes.delete(f); };
function encerrar() { if (ativa === false) return; ativa = false; ouvintes.forEach((f) => f()); }
function noCliente() {
  if (ativa === null) ativa = typeof document !== 'undefined' && Boolean(document.querySelector('[data-hxab]'));
  return ativa;
}

// Alinhamento com a imagem do iOS e continuação do laço vindo da casca do service worker (ver abertura-scripts.mjs).
const INICIO = ALINHAR + CONTINUAR;

export default function Abertura() {
  const mostrar = useSyncExternalStore(assinar, noCliente, () => true);
  const ref = useRef(null);

  useEffect(() => {
    if (!mostrar) return undefined;
    // Vindo da casca do service worker: tira o marcador de uso único da URL e do histórico (sem recarregar).
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('hxab')) {
        url.searchParams.delete('hxab');
        window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
      }
    } catch { /* histórico indisponível: segue com o marcador, inofensivo */ }
    const el = ref.current;
    if (!el) return undefined;
    let fim = 0;
    let observador = null;
    const sair = () => {
      if (fim) return;
      el.setAttribute('data-saindo', '');
      fim = window.setTimeout(encerrar, SAIDA_MS);
    };
    if (document.querySelector(HOJE_PRONTA)) sair();
    else {
      observador = new MutationObserver(() => { if (document.querySelector(HOJE_PRONTA)) { observador.disconnect(); sair(); } });
      observador.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['role'] });
    }
    const trava = window.setTimeout(sair, TRAVA_MS);
    return () => { observador?.disconnect(); window.clearTimeout(trava); window.clearTimeout(fim); };
  }, [mostrar]);

  if (!mostrar) return null;
  return (
    <div ref={ref} className="hxab" data-hxab="" aria-hidden="true">
      <script dangerouslySetInnerHTML={{ __html: INICIO }} />
      <div className="hxab-v" />
      <div className="hxab-b" />
      <div className="hxab-m">
        <i className="hxab-i" /><i className="hxab-g" /><i className="hxab-l" />
        <span className="hxab-o hxab-o1"><i className="hxab-a" /><b className="hxab-p" /></span>
        <span className="hxab-o hxab-o2"><i className="hxab-a" /><b className="hxab-p" /></span>
        <span className="hxab-o hxab-o3"><i className="hxab-a" /><b className="hxab-p" /></span>
      </div>
    </div>
  );
}
