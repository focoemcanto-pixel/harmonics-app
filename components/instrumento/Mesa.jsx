'use client';

import { useId } from 'react';
import { montarMesa } from '@/lib/escalas/painel.mjs';
import { dia, longo, mes } from './datas';

const PESO = { vaga: 0, aguardando: 1, confirmado: 2 };

// Mesa de cabos: linhas são instrumentos, colunas são os próximos shows.
export default function Mesa({ cards, foco, onFoco }) {
  const jaque = `jk${useId().replace(/\W/g, '')}`;
  const { linhas, colunas } = montarMesa(cards);
  if (!colunas.length || !linhas.length) return null;
  const X0 = 92; const L = (350 - X0) / Math.max(colunas.length, 5); const passo = linhas.length > 4 ? 25 : 30;
  const base = 14 + linhas.length * passo; const altura = base + 6;
  // Os cabos correm por trás das tomadas: nunca escondem uma vaga.
  const cabos = []; const furos = []; const pinos = [];
  colunas.forEach(({ lugares }, i) => {
    linhas.forEach(([chave, , cor], k) => {
      const centro = X0 + L * i + L / 2; const y = 20 + k * passo;
      const estados = [...(lugares[chave] || [])].sort((a, b) => PESO[a] - PESO[b]).slice(0, 2);
      if (!estados.length) { furos.push(<path key={`${i}-${k}`} d={`M${centro - 4} ${y}h8`} stroke="#8a8174" strokeWidth="2" />); return; }
      const par = estados.length > 1; const r = par ? 8.5 : 11;
      estados.forEach((estado, n) => {
        const x = par ? centro + (n ? 9 : -9) : centro; const id = `${i}-${k}-${n}`;
        furos.push(<g key={id}><circle cx={x} cy={y} r={r} fill={`url(#${jaque})`} /><circle cx={x} cy={y} r={r * 0.56} fill="#0b0610" /></g>);
        if (estado === 'confirmado') {
          const fx = centro - 9 + k * 5; const d = `M${x} ${y}C${x + 3} ${y + 30} ${fx + (i % 2 ? -9 : 9)} ${base - 6} ${fx} ${altura + 12}`;
          cabos.push(<g key={id} opacity=".85"><path d={d} stroke="rgba(30,18,10,.28)" strokeWidth="4.5" transform="translate(3 4)" /><path d={d} stroke={cor} strokeWidth="3.6" /><path d={d} stroke="rgba(255,255,255,.4)" strokeWidth="1" transform="translate(-1 0)" /></g>);
          pinos.push(<g key={id}><circle cx={x} cy={y} r={r * 0.74} fill={cor} stroke="rgba(40,24,10,.5)" /><circle cx={x - 2} cy={y - 2.6} r={r * 0.23} fill="rgba(255,255,255,.75)" /></g>);
        } else if (estado === 'aguardando') {
          pinos.push(<g key={id}><circle className="hx-pisca" cx={x} cy={y} r={r + 2.5} fill="none" stroke="#e8401c" strokeWidth="2" /><circle cx={x} cy={y} r={r * 0.62} fill="#ff5c3a" stroke="#fff0e8" strokeWidth="1.4" /></g>);
        }
      });
    });
  });
  return (
    <>
      <div className="hx-mesa"><div className="hx-mesa-face">
        <svg viewBox={`0 0 350 ${altura}`} aria-hidden="true">
          <defs><radialGradient id={jaque} cx=".35" cy=".3"><stop stopColor="#fff3cf" /><stop offset=".45" stopColor="#c9a55e" /><stop offset="1" stopColor="#5a3f18" /></radialGradient></defs>
          {linhas.map(([chave, nome, cor], k) => (
            <g key={chave}><circle cx="7" cy={20 + k * passo} r="5" fill={cor} stroke="#4b4238" /><text x="17" y={25 + k * passo}>{nome}</text></g>
          ))}
          <g fill="none" strokeLinecap="round">{cabos}</g>{furos}{pinos}
        </svg>
        <div className="hx-mesa-pe" style={{ paddingLeft: `calc(8px + ${(X0 / 350) * 100}% - ${(X0 / 350) * 16}px)`, gridTemplateColumns: `repeat(${Math.max(colunas.length, 5)},1fr)` }}>
          {colunas.map(({ card, prontos, total }, i) => (
            <button key={card.eventId} type="button" className={`hx-livre ${card.aberta ? 'ab' : ''}`} aria-pressed={String(foco) === String(card.eventId)} onClick={() => onFoco(card.eventId)}
              aria-label={`${longo(card.eventDate, card.daysToEvent)}, ${card.clientName || 'show'}: ${prontos} de ${total} confirmados`}>
              <em>{i && mes(card.eventDate) === mes(colunas[i - 1].card.eventDate) ? '\u00a0' : mes(card.eventDate)}</em>{dia(card.eventDate)}<small>{prontos}/{total}</small>
            </button>
          ))}
        </div>
      </div></div>
      <p className="hx-legenda" aria-label="Legenda"><span><i className="cb" />confirmado</span><span><i className="es" />aguardando</span><span><i className="va" />vaga</span></p>
    </>
  );
}
