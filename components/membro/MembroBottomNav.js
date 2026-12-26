'use client';

import { Home, Bell, CalendarDays, Music2, UserRound } from 'lucide-react';

// Mesmos 5 itens, rótulos e contador de convites; visual Cortejo Amethyst (indicador que desliza).
const ITEMS = [
  { key: 'home', label: 'Home', Icon: Home },
  { key: 'pendentes', label: 'Solicitações', Icon: Bell },
  { key: 'escalas', label: 'Agenda', Icon: CalendarDays },
  { key: 'repertorios', label: 'Repertórios', Icon: Music2 },
  { key: 'perfil', label: 'Perfil', Icon: UserRound },
];

export default function MembroBottomNav({ active, onChange, pendingCount = 0 }) {
  const index = Math.max(0, ITEMS.findIndex(i => i.key === active));
  return (
    <nav aria-label="Navegação do painel do membro" className="am-dock xl:hidden">
      <div className="am-dock-in" style={{ '--i': index }}>
        <span className="am-dock-ind" aria-hidden="true" />
        {ITEMS.map(({ key, label, Icon }) => (
          <button key={key} type="button" data-am-nav={key} aria-current={active === key ? 'page' : undefined} onClick={() => onChange?.(key)}>
            <Icon className="ic" aria-hidden="true" />
            <span>{label}</span>
            {key === 'pendentes' && pendingCount > 0 ? <em className="am-dock-n" aria-label={`${pendingCount} convites pendentes`}>{pendingCount > 99 ? '99+' : pendingCount}</em> : null}
          </button>
        ))}
      </div>
    </nav>
  );
}
