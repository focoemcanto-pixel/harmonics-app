'use client';

import { useEffect, useRef } from 'react';
import { dia, longo, mes } from './datas';
import { toca } from './som';

const PASSO = 34;
const INICIO = -119;

// Botão giratório dos próximos shows: arrastar, tocar na data ou usar as setas.
// Sem shows futuros, a peça continua no painel (desativada): agenda vazia não remove o instrumento.
export default function Dial({ shows, sel, onSel }) {
  if (!shows.length) return <DialParado />;
  return <DialAtivo shows={shows} sel={sel} onSel={onSel} />;
}

function Peca() {
  return <><i className="hx-dial-base" /><i className="hx-dial-anel" /><span className="hx-dial-botao"><i className="topo" /><i className="ind" /></span></>;
}

function DialParado() {
  return (
    <div className="hx-dial hx-dial-parado" style={{ '--a': `${INICIO}deg` }} role="img" aria-label="Botão dos próximos shows, sem shows futuros">
      <i className="hx-dial-brilho" /><Peca />
      <span className="hx-dial-legd">sem shows futuros</span>
    </div>
  );
}

function DialAtivo({ shows, sel, onSel }) {
  const ref = useRef(null);
  const giro = useRef({ ang: sel * PASSO, alvo: sel * PASSO, vel: 0, raf: 0, arrasto: null });
  const atual = useRef({ sel, onSel });
  const ultimo = shows.length - 1;
  function anima() {
    const g = giro.current;
    const pinta = () => ref.current?.style.setProperty('--a', `${g.ang + INICIO}deg`);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { g.ang = g.alvo; pinta(); return; }
    if (g.raf) return;
    let antes = performance.now();
    const quadro = (agora) => {
      const dt = Math.min(0.032, (agora - antes) / 1000); antes = agora;
      g.vel += ((g.alvo - g.ang) * 170 - g.vel * 19) * dt;
      g.ang += g.vel * dt; pinta();
      if (Math.abs(g.alvo - g.ang) < 0.05 && Math.abs(g.vel) < 0.1 && !g.arrasto) { g.ang = g.alvo; g.vel = 0; g.raf = 0; pinta(); return; }
      g.raf = requestAnimationFrame(quadro);
    };
    g.raf = requestAnimationFrame(quadro);
  }

  useEffect(() => { atual.current = { sel, onSel }; });

  useEffect(() => {
    const g = giro.current;
    if (!g.arrasto) g.alvo = sel * PASSO;
    anima();
  });
  useEffect(() => { const g = giro.current; return () => { cancelAnimationFrame(g.raf); g.raf = 0; }; }, []);

  const limita = (i) => Math.max(0, Math.min(ultimo, i));
  function vai(i) {
    const novo = limita(i);
    giro.current.alvo = novo * PASSO;
    if (novo !== atual.current.sel) { navigator.vibrate?.(8); toca(160 + novo * 22, 'square', 0.05, 0.05); atual.current.onSel(novo); }
    anima();
  }
  const angulo = (e) => { const r = ref.current.getBoundingClientRect(); return (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI; };

  function pega(e) { giro.current.arrasto = { u: angulo(e), a: giro.current.alvo, m: 0 }; ref.current.setPointerCapture(e.pointerId); }
  function move(e) {
    const g = giro.current; const t = g.arrasto;
    if (!t) return;
    let d = angulo(e) - t.u; t.u = angulo(e);
    if (d > 180) d -= 360; if (d < -180) d += 360;
    t.m += Math.abs(d); t.a = Math.max(-12, Math.min(ultimo * PASSO + 12, t.a + d)); g.alvo = t.a;
    const i = limita(Math.round(t.a / PASSO));
    if (i !== atual.current.sel) { navigator.vibrate?.(8); toca(160 + i * 22, 'square', 0.05, 0.05); atual.current.onSel(i); }
    anima();
  }
  function solta(e) {
    const t = giro.current.arrasto;
    if (!t) return;
    giro.current.arrasto = null;
    if (t.m >= 4) { vai(Math.round(t.a / PASSO)); return; }
    let g = angulo(e) + 90; if (g > 180) g -= 360;
    vai(Math.round((g - INICIO) / PASSO));
  }
  function tecla(e) {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (d) { e.preventDefault(); vai(sel + d); } else if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); vai(e.key === 'Home' ? 0 : ultimo); }
  }

  return (
    <div className="hx-dial" ref={ref} style={{ '--a': `${INICIO}deg` }} role="slider" tabIndex={0} aria-label="Girar entre os próximos shows" aria-valuemin={1} aria-valuemax={shows.length} aria-valuenow={sel + 1} aria-valuetext={[shows[sel].nome, longo(shows[sel].data, shows[sel].dias), shows[sel].equipe].filter(Boolean).join(', ')}
      onPointerDown={pega} onPointerMove={move} onPointerUp={solta} onPointerCancel={solta} onKeyDown={tecla}>
      <i className="hx-dial-brilho" />
      {shows.map((show, i) => (
        <span key={show.id} className={`hx-marca ${show.aberta ? 'ab' : ''} ${i === sel ? 'on' : ''}`} style={{ '--g': `${i * PASSO + INICIO}deg` }} aria-hidden="true">
          <b>{dia(show.data)}{i === 0 || mes(show.data) !== mes(shows[i - 1].data) ? <small>{mes(show.data)}</small> : null}</b>
        </span>
      ))}
      <span className="hx-dial-legd" aria-hidden="true"><i />equipe aberta</span>
      <Peca />
    </div>
  );
}
