'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { montarMesa } from '@/lib/escalas/painel.mjs';
import { dia, longo, mes } from './datas';

const PESO = { vaga: 0, aguardando: 1, confirmado: 2 };
// Régua do desenho: 350 de largura, 92 para os nomes. Cada show é desenhado em volta do próprio centro;
// a largura real da coluna vem do CSS e nunca fica abaixo de 44 px.
const NOMES = 92;
const MIOLO = 30;

function LegendaMesa() {
  return (
    <p className="hx-legenda" aria-label="Legenda">
      <span><i className="cb" />cor da função: confirmado</span><span><i className="es" />aguardando</span><span><i className="va" />vaga</span>
    </p>
  );
}

// Os cabos correm por trás das tomadas: nunca escondem uma vaga.
function Fios({ lugares, linhas, impar, passo, altura, jaque }) {
  const cabos = []; const furos = []; const pinos = [];
  linhas.forEach(([chave, , cor], k) => {
    const y = 20 + k * passo;
    const estados = [...(lugares[chave] || [])].sort((a, b) => PESO[a] - PESO[b]).slice(0, 2);
    if (!estados.length) { furos.push(<path key={k} d={`M-4 ${y}h8`} stroke="#8a8174" strokeWidth="2" />); return; }
    const par = estados.length > 1; const r = par ? 8.5 : 11;
    estados.forEach((estado, n) => {
      const x = par ? (n ? 9 : -9) : 0; const id = `${k}-${n}`;
      furos.push(<g key={id}><circle cx={x} cy={y} r={r} fill={`url(#${jaque})`} /><circle cx={x} cy={y} r={r * 0.56} fill="#0b0610" /></g>);
      if (estado === 'confirmado') {
        const fx = k * 5 - 9; const d = `M${x} ${y}C${x + 3} ${y + 30} ${fx + (impar ? -9 : 9)} ${altura - 12} ${fx} ${altura + 12}`;
        cabos.push(<g key={id} opacity=".85"><path d={d} stroke="rgba(30,18,10,.28)" strokeWidth="4.5" transform="translate(3 4)" /><path d={d} stroke={cor} strokeWidth="3.6" /><path d={d} stroke="rgba(255,255,255,.4)" strokeWidth="1" transform="translate(-1 0)" /></g>);
        pinos.push(<g key={id}><circle cx={x} cy={y} r={r * 0.74} fill={cor} stroke="rgba(40,24,10,.5)" /><circle cx={x - 2} cy={y - 2.6} r={r * 0.23} fill="rgba(255,255,255,.75)" /></g>);
      } else if (estado === 'aguardando') {
        pinos.push(<g key={id}><circle className="hx-pisca" cx={x} cy={y} r={r + 2.5} fill="none" stroke="#e8401c" strokeWidth="2" /><circle cx={x} cy={y} r={r * 0.62} fill="#ff5c3a" stroke="#fff0e8" strokeWidth="1.4" /></g>);
      }
    });
  });
  return (
    <svg viewBox={`${-MIOLO / 2} 0 ${MIOLO} ${altura}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      <g fill="none" strokeLinecap="round">{cabos}</g>{furos}{pinos}
    </svg>
  );
}

// Mesa de cabos: linhas são instrumentos, colunas são os shows. Com mais shows do que cabem, a faixa rola de lado.
export default function Mesa({ cards, foco, onFoco }) {
  const jaque = `jk${useId().replace(/\W/g, '')}`;
  const rolo = useRef(null);
  const { linhas, colunas } = montarMesa(cards);
  // Quando nem todos os shows cabem, uma seta em cada ponta diz que a faixa continua.
  const [continua, setContinua] = useState({ antes: false, depois: false });
  const medir = useCallback(() => {
    const faixa = rolo.current;
    if (!faixa) return;
    const antes = faixa.scrollLeft > 8; const depois = faixa.scrollLeft + faixa.clientWidth < faixa.scrollWidth - 24;
    setContinua((atual) => (atual.antes === antes && atual.depois === depois ? atual : { antes, depois }));
  }, []);
  useEffect(() => {
    medir();
    window.addEventListener('resize', medir);
    return () => window.removeEventListener('resize', medir);
  }, [medir, colunas.length]);

  // O show em foco fica sempre à vista, venha ele das setas, da lista ou de um convite.
  useEffect(() => {
    const faixa = rolo.current; const alvo = faixa?.querySelector('[aria-pressed=true]');
    if (!faixa || !alvo) return;
    const inicio = alvo.offsetLeft; const fim = inicio + alvo.offsetWidth;
    if (inicio < faixa.scrollLeft) faixa.scrollLeft = inicio;
    else if (fim > faixa.scrollLeft + faixa.clientWidth - 20) faixa.scrollLeft = fim - faixa.clientWidth + 20;
  }, [foco, colunas.length]);

  // As setas rolam a faixa uma página; não escolhem show.
  const rolar = (sentido) => {
    const faixa = rolo.current;
    if (!faixa) return;
    const calmo = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    faixa.scrollBy({ left: sentido * Math.max(88, faixa.clientWidth - 45), behavior: calmo ? 'auto' : 'smooth' });
  };

  if (!colunas.length || !linhas.length) return null;
  const passo = linhas.length > 4 ? 25 : 30;
  const altura = 20 + linhas.length * passo;
  return (
    <>
      <div className="hx-mesa"><div className="hx-mesa-face">
        <div className="hx-mesa-nomes" style={{ flexBasis: `${(NOMES / 350) * 100}%` }}>
          <svg viewBox={`0 0 ${NOMES} ${altura}`} aria-hidden="true">
            <defs><radialGradient id={jaque} cx=".35" cy=".3"><stop stopColor="#fff3cf" /><stop offset=".45" stopColor="#c9a55e" /><stop offset="1" stopColor="#5a3f18" /></radialGradient></defs>
            {linhas.map(([chave, nome, cor], k) => (
              <g key={chave}><circle cx="7" cy={20 + k * passo} r="5" fill={cor} stroke="#4b4238" /><text x="17" y={25 + k * passo}>{nome}</text></g>
            ))}
          </svg>
        </div>
        <div className="hx-mesa-janela">
        <div className="hx-mesa-rolo" ref={rolo} onScroll={medir} style={{ '--n': colunas.length }}>
          {colunas.map(({ card, lugares, prontos, total }, i) => (
            <button key={card.eventId} type="button" className={`hx-livre ${card.aberta ? 'ab' : ''}`} aria-pressed={String(foco) === String(card.eventId)} onClick={() => onFoco(card.eventId)}
              aria-label={`${longo(card.eventDate, card.daysToEvent)}, ${card.clientName || 'show'}: ${prontos} de ${total} confirmados`}>
              <span className="hx-mesa-fios"><Fios lugares={lugares} linhas={linhas} impar={i % 2 === 1} passo={passo} altura={altura} jaque={jaque} /></span>
              <span className="hx-mesa-data"><em>{i && mes(card.eventDate) === mes(colunas[i - 1].card.eventDate) ? '\u00a0' : mes(card.eventDate)}</em>{dia(card.eventDate)}<small>{prontos}/{total}</small></span>
            </button>
          ))}
        </div>
        {continua.antes ? <button type="button" className="hx-livre hx-mesa-seta antes" aria-label="Ver shows anteriores" onClick={() => rolar(-1)}>‹</button> : null}
        {continua.depois ? <button type="button" className="hx-livre hx-mesa-seta" aria-label="Ver mais shows" onClick={() => rolar(1)}>›</button> : null}
        </div>
      </div></div>
      <LegendaMesa />
    </>
  );
}
