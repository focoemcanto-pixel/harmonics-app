'use client';

import { useEffect, useRef } from 'react';

const FOCAVEIS = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex="0"]';

// Diálogo em tela cheia: prende o foco, fecha com Esc, trava a rolagem do fundo e devolve o foco.
export default function useDialogo(aberto, aoFechar) {
  const ref = useRef(null);
  const fechar = useRef(aoFechar);
  useEffect(() => { fechar.current = aoFechar; });
  useEffect(() => {
    if (!aberto) return undefined;
    const antes = document.activeElement;
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus({ preventScroll: true });
    function tecla(evento) {
      const caixa = ref.current;
      // Outra janela por cima (confirmação) cuida das próprias teclas.
      if (!caixa || (document.activeElement !== document.body && !caixa.contains(document.activeElement))) return;
      if (evento.key === 'Escape') { evento.preventDefault(); fechar.current?.(); return; }
      if (evento.key !== 'Tab') return;
      const lista = [...caixa.querySelectorAll(FOCAVEIS)].filter((el) => el.getClientRects().length);
      if (!lista.length) return;
      const primeiro = lista[0]; const ultimo = lista.at(-1);
      if (evento.shiftKey && (document.activeElement === primeiro || document.activeElement === caixa)) { evento.preventDefault(); ultimo.focus(); }
      else if (!evento.shiftKey && document.activeElement === ultimo) { evento.preventDefault(); primeiro.focus(); }
    }
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('keydown', tecla);
      document.body.style.overflow = rolagem;
      antes?.focus?.({ preventScroll: true });
    };
  }, [aberto]);
  return ref;
}
