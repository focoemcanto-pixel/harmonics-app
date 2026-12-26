'use client';

import { useEffect, useRef } from 'react';
import { tecido } from '@/lib/outfits/outfit-view.mjs';
import './trajes.css';

export function Tecido({ colors }) {
  return <span className="hx-tr-tecido" aria-hidden="true"><i style={{ backgroundImage: tecido(colors) }} /></span>;
}

// Arara de latão: um cabide por combinação. `itens`: { id, name, colors, resumo? }.
export default function Arara({ rotulo, itens, valor, aoEscolher, extra = null, vazia = false }) {
  const ref = useRef(null);
  useEffect(() => {
    const trilho = ref.current; const el = trilho?.querySelector('[aria-pressed=true]'); if (!el) return;
    const calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    trilho.scrollTo({ left: el.offsetLeft - (trilho.clientWidth - el.offsetWidth) / 2, behavior: calmo ? 'auto' : 'smooth' });
  }, [valor]);
  return (
    <div className="hx-tr-arara" role="group" aria-label={rotulo}>
      <div className="hx-tr-trilho" ref={ref}>
        {vazia ? [0, 1, 2, 3].map((i) => <span key={i} className="hx-tr-cabide" data-vazio="" aria-hidden="true"><span className="hx-tr-tecido" data-falta=""><i /></span></span>) : null}
        {itens.map((p) => (
          <button key={p.id} type="button" className="hx-tr-cabide" aria-pressed={valor === p.id} onClick={() => aoEscolher(p.id)}>
            <Tecido colors={p.colors} />
            <b>{p.name || 'Sem nome'}</b>
            {p.resumo ? <small data-tom={p.resumo.tom}>{p.resumo.texto}</small> : null}
          </button>
        ))}
        {extra}
      </div>
    </div>
  );
}
