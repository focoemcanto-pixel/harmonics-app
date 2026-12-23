'use client';

import { useId } from 'react';
import { montarMesa } from '@/lib/escalas/painel.mjs';
import { dia, longo } from './datas';

// Mesa de cabos: linhas são instrumentos, colunas são os próximos shows.
export default function Mesa({ cards, foco, onFoco }) {
  const jaque = `jk${useId().replace(/\W/g, '')}`;
  const { linhas, colunas } = montarMesa(cards);
  if (!colunas.length || !linhas.length) return null;
  const X0 = 84; const L = (350 - X0) / Math.max(colunas.length, 5); const passo = linhas.length > 4 ? 27 : 31;
  const base = 22 + linhas.length * passo; const altura = base + 24;
  const cabos = []; const furos = []; const luzes = [];
  colunas.forEach(({ celulas }, i) => {
    linhas.forEach(([chave, , cor], k) => {
      const x = X0 + L * i + L / 2; const y = 22 + k * passo; const estado = celulas[chave]; const id = `${i}-${k}`;
      if (!estado) { furos.push(<path key={id} d={`M${x - 5} ${y}h10`} stroke="#6d6459" strokeWidth="2" />); return; }
      furos.push(<g key={id}><circle cx={x} cy={y} r="11" fill={`url(#${jaque})`} /><circle cx={x} cy={y} r="6" fill="#0b0610" /></g>);
      if (estado === 'confirmado') {
        const fx = x - 9 + k * 6; const d = `M${x} ${y}C${x + 3} ${y + 34} ${fx + (i % 2 ? -9 : 9)} ${base - 6} ${fx} ${altura + 12}`;
        cabos.push(<g key={id}>
          <path d={d} stroke="rgba(30,18,10,.32)" strokeWidth="5" transform="translate(4 5)" />
          <path d={d} stroke={cor} strokeWidth="4.5" /><path d={d} stroke="rgba(255,255,255,.4)" strokeWidth="1.2" transform="translate(-1 0)" />
          <circle cx={x} cy={y} r="8" fill={cor} stroke="rgba(40,24,10,.5)" /><circle cx={x - 2} cy={y - 3} r="2.6" fill="rgba(255,255,255,.75)" />
        </g>);
      } else if (estado === 'aguardando') {
        luzes.push(<g key={id}><circle className="hx-pisca" cx={x} cy={y} r="7" fill="#ff5c3a" /><circle cx={x - 2} cy={y - 2} r="2.5" fill="#ffd9cc" /></g>);
      }
    });
  });
  return (
    <>
      <div className="hx-mesa"><div className="hx-mesa-face">
        <svg viewBox={`0 0 350 ${altura}`} aria-hidden="true">
          <defs><radialGradient id={jaque} cx=".35" cy=".3"><stop stopColor="#fff3cf" /><stop offset=".45" stopColor="#c9a55e" /><stop offset="1" stopColor="#5a3f18" /></radialGradient></defs>
          {linhas.map(([chave, nome, cor], k) => (
            <g key={chave}><circle cx="7" cy={22 + k * passo} r="5" fill={cor} stroke="#4b4238" /><text x="17" y={27 + k * passo}>{nome}</text></g>
          ))}
          {furos}<g fill="none" strokeLinecap="round">{cabos}</g>{luzes}
        </svg>
        <div className="hx-mesa-pe" style={{ paddingLeft: `calc(8px + ${(X0 / 350) * 100}% - ${(X0 / 350) * 16}px)`, gridTemplateColumns: `repeat(${Math.max(colunas.length, 5)},1fr)` }}>
          {colunas.map(({ card, prontos, total }) => (
            <button key={card.eventId} type="button" className={`hx-livre ${card.aberta ? 'ab' : ''}`} aria-pressed={String(foco) === String(card.eventId)} onClick={() => onFoco(card.eventId)}
              aria-label={`${longo(card.eventDate, card.daysToEvent)}, ${card.clientName || 'show'}: ${prontos} de ${total} confirmados`}>
              {dia(card.eventDate)}<small>{prontos}/{total}</small>
            </button>
          ))}
        </div>
      </div></div>
      <p className="hx-legenda" aria-label="Legenda"><span><i className="cb" />confirmado</span><span><i className="es" />aguardando</span><span><i className="va" />vaga</span></p>
    </>
  );
}
