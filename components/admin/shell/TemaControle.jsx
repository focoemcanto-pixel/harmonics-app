'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { assinarTema, aplicarTema, gravarTema, lerTema } from '@/lib/admin/tema';

const OPCOES = [['auto', 'Automático'], ['dia', 'Dia'], ['noite', 'Noite']];

export default function TemaControle() {
  const tema = useSyncExternalStore(assinarTema, lerTema, () => 'auto');
  useEffect(() => { aplicarTema(tema); }, [tema]);
  return (
    <div className="hx-abas" role="group" aria-label="Aparência do painel">
      {OPCOES.map(([valor, nome]) => (
        <button key={valor} type="button" aria-pressed={tema === valor} onClick={() => gravarTema(valor)}>{nome}</button>
      ))}
    </div>
  );
}
