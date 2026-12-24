'use client';

import Link from 'next/link';
import { useState } from 'react';
import { dia, hora, mes, semana } from '@/components/instrumento/datas';
import { formatPhoneDisplay } from '@/lib/eventos/eventos-format';
import { nomeFuncao } from '@/lib/escalas/painel.mjs';

const iniciais = (nome) => String(nome || '?').trim().split(/\s+/).filter(Boolean).map((parte) => parte[0]).filter((_, i, lista) => i === 0 || i === lista.length - 1).join('').toUpperCase();
const data = (valor) => (valor ? new Date(valor).toLocaleDateString('pt-BR') : '');
const PESO = { recusado: 0, pendente: 1, confirmado: 2 };
const TOM = { recusado: 'red', pendente: 'amber', confirmado: 'emerald' };
const MARCA = { recusado: '×', pendente: '?', confirmado: '✓' };
const RESPOSTA = { recusado: 'Recusou', pendente: 'Sem resposta', confirmado: 'Confirmou' };

function frase(grupo) {
  const nomes = (chave) => grupo.invites.filter((item) => item.statusKey === chave).map((item) => String(item.contact?.name || 'Músico').trim().split(/\s+/)[0]);
  const lista = (itens) => (itens.length > 2 ? `${itens.slice(0, 2).join(', ')} e mais ${itens.length - 2}` : itens.join(' e '));
  if (grupo.recusados) return [`${lista(nomes('recusado'))} ${grupo.recusados === 1 ? 'recusou' : 'recusaram'}${grupo.pendentes ? `, ${grupo.pendentes} sem resposta` : ''}`, 'red'];
  if (grupo.pendentes) return [`${lista(nomes('pendente'))} sem resposta`, 'amber'];
  return ['Completo', 'emerald'];
}

function Convite({ convite, grupo, selecionando, selecionado, enviando, onSelecionar, onReenviar, onRemover }) {
  const sincronizado = Boolean(String(convite.invite_id || '').trim());
  const nome = convite.contact?.name || 'Músico não identificado';
  const detalhes = [
    convite.contact?.email,
    formatPhoneDisplay(convite.contact?.phone || ''),
    data(convite.invite_whatsapp_sent_at || convite.created_at) && `enviado em ${data(convite.invite_whatsapp_sent_at || convite.created_at)}`,
    convite.confirmed_at && `confirmado em ${data(convite.confirmed_at)}`,
  ].filter(Boolean).join(', ');
  return (
    <li>
      <div className="hx-convite">
        {selecionando ? <input type="checkbox" aria-label={`Selecionar convite de ${nome}`} checked={selecionado} onChange={() => onSelecionar(convite.id)} /> : null}
        <div className="min-w-0 flex-1"><b>{nome}</b><small>{nomeFuncao(convite.role) || 'Função não informada'}, <span className="hx-sit" data-tom={TOM[convite.statusKey]}>{RESPOSTA[convite.statusKey].toLowerCase()}</span></small></div>
        {convite.statusKey === 'recusado'
          ? <Link href={`/escalas?event=${grupo.eventId}`} className="hx-liga" aria-label={`Trocar ${nome}`}>Trocar</Link>
          : convite.statusKey === 'pendente'
            ? <button type="button" className="hx-liga disabled:opacity-60" disabled={enviando || !sincronizado} onClick={() => onReenviar(convite)} aria-label={`Reenviar convite para ${nome}`}>{enviando ? 'Enviando…' : sincronizado ? 'Reenviar' : 'Não sincronizado'}</button>
            : null}
      </div>
      <details className="hx-mais">
        <summary aria-label={`Mais sobre ${nome}`}>Contato e opções</summary>
        <p>{detalhes || 'Sem contato cadastrado'}</p>
        <div className="hx-acoes">
          {convite.contact?.phone ? <a href={`tel:${convite.contact.phone}`} className="hx-liga">Ligar</a> : null}
          {convite.statusKey !== 'pendente' ? <button type="button" className="hx-liga disabled:opacity-60" disabled={enviando || !sincronizado} onClick={() => onReenviar(convite)}>{enviando ? 'Enviando…' : sincronizado ? 'Reenviar' : 'Não sincronizado'}</button> : null}
          {convite.statusKey !== 'recusado' ? <Link href={`/escalas?event=${grupo.eventId}`} className="hx-liga">Trocar músico</Link> : null}
          <button type="button" className="hx-liga perigo" onClick={() => onRemover(convite.id)}>Remover convite</button>
        </div>
      </details>
    </li>
  );
}

// Quadro de chaves: cada show é um ripado, cada músico uma plaqueta pendurada.
export default function QuadroConvites({ grupos, vazio, selecionando, selecionados, enviandoConvites, enviandoEventos, onSelecionar, onReenviar, onReenviarPendentes, onRemover }) {
  const [aberto, setAberto] = useState(null);
  if (!grupos.length) return vazio ? <p className="hx-vazio">{vazio}</p> : null;
  return (
    <ul className="hx-quadro">
      {grupos.map((grupo) => {
        const expandido = selecionando || aberto === grupo.eventId;
        const [texto, tom] = frase(grupo);
        const convites = [...grupo.invites].sort((a, b) => PESO[a.statusKey] - PESO[b.statusKey]);
        const enviando = enviandoEventos.includes(String(grupo.eventId));
        return (
          <li key={grupo.eventId}>
            <button type="button" className="hx-ripa" aria-expanded={expandido} onClick={() => setAberto(expandido ? null : grupo.eventId)}>
              <time><b>{dia(grupo.event.event_date)}</b>{semana(grupo.event.event_date)}, {mes(grupo.event.event_date)}</time>
              <span className="min-w-0"><b>{grupo.event.client_name || 'Evento sem cliente'}</b><small className="hx-sit" data-tom={tom}>{texto}</small></span>
              <span className="hx-plaquetas" aria-hidden="true">
                {convites.slice(0, 6).map((convite) => <i key={convite.id} data-estado={convite.statusKey}>{iniciais(convite.contact?.name)}<u>{MARCA[convite.statusKey]}</u></i>)}
                {convites.length > 6 ? <em>+{convites.length - 6}</em> : null}
              </span>
            </button>
            {!expandido && grupo.recusados
              ? <Link className="hx-ripa-acao" href={`/escalas?event=${grupo.eventId}`} aria-label={`Trocar músico em ${grupo.event.client_name || 'evento'}`}>Trocar</Link>
              : !expandido && grupo.pendentes
                ? <button type="button" className="hx-ripa-acao" disabled={enviando} onClick={() => onReenviarPendentes(grupo)} aria-label={`Reenviar convites pendentes de ${grupo.event.client_name || 'evento'}`}>{enviando ? 'Enviando' : 'Reenviar'}</button>
                : null}
            {expandido ? (
              <div className="hx-gaveta">
                <p>{[grupo.event.event_type || 'Evento', hora(grupo.event.event_time), grupo.event.location_name, grupo.event.formation].filter(Boolean).join(', ')}. {grupo.confirmados} de {grupo.total} confirmados.</p>
                <ul>{convites.map((convite) => <Convite key={convite.id} convite={convite} grupo={grupo} selecionando={selecionando} selecionado={selecionados.has(String(convite.id))} enviando={enviandoConvites.includes(String(convite.invite_id || '').trim())} onSelecionar={onSelecionar} onReenviar={onReenviar} onRemover={onRemover} />)}</ul>
                <div className="hx-acoes">
                  {grupo.pendentes ? <button type="button" className="hx-laca disabled:opacity-60" disabled={enviando} onClick={() => onReenviarPendentes(grupo)}>{enviando ? 'Reenviando…' : `Reenviar ${grupo.pendentes === 1 ? 'o pendente' : `os ${grupo.pendentes} pendentes`}`}</button> : null}
                  <Link href={`/escalas?event=${grupo.eventId}`} className="hx-liga">Abrir na mesa</Link>
                  <Link href={`/eventos/${grupo.eventId}`} className="hx-liga">Ver evento</Link>
                </div>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
