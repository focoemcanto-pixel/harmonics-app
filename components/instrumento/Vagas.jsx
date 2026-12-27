'use client';

import { familiaDe, nomeFuncao } from '@/lib/escalas/painel.mjs';

const TEXTO = { confirmado: 'confirmado', aguardando: 'aguarda resposta', vaga: 'vaga' };
// Em toda tela, o que falta vem antes do que já está resolvido.
const ORDEM = { vaga: 0, aguardando: 1, confirmado: 2 };

// Tomadas da equipe: uma por função esperada, com quem ocupa.
export default function Vagas({ vagas, onEscolher, ativa }) {
  if (!vagas.length) return null;
  return (
    <ul className="hx-vagas">
      {[...vagas].sort((a, b) => ORDEM[a.estado] - ORDEM[b.estado]).map(({ funcao, estado, item, grupo }, i) => {
        const nome = item?.musician?.name || item?.musician_name || '';
        const miolo = (
          <>
            <i style={{ '--cabo': familiaDe(funcao)[2] }} aria-hidden="true" />
            <span><b>{nomeFuncao(funcao)}</b>{grupo ? <em className="hx-vaga-grupo">{grupo}</em> : null}<small>{estado === 'vaga' ? 'Vaga' : `${nome.split(' ').slice(0, 2).join(' ') || 'Músico'}`}</small></span>
          </>
        );
        return (
          <li key={`${grupo || ''}-${funcao}-${i}`} data-estado={estado}>
            {onEscolher
              ? <button type="button" aria-pressed={ativa === funcao} aria-label={`${nomeFuncao(funcao)}${grupo ? ` (${grupo})` : ''}: ${nome} ${TEXTO[estado]}. Buscar músicos para esta função`} onClick={() => onEscolher(funcao)}>{miolo}</button>
              : <div>{miolo}</div>}
          </li>
        );
      })}
    </ul>
  );
}
