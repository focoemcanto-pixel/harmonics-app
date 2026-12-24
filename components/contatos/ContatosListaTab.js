'use client';

import { useId, useState } from 'react';
import SmartEmptyState from '@/components/onboarding/SmartEmptyState';
import { formatPhoneDisplay, getWhatsAppLink } from '@/lib/contatos/contatos-format';
import { getContactTypeLabel } from '@/lib/contatos/contact-type';
import BulkActionBar from '@/components/ui/BulkActionBar';

function EmptyState({ segment, busca }) {
  if (!String(busca || '').trim()) {
    return (
      <SmartEmptyState
        icon="👥"
        eyebrow={segment === 'clients' ? 'Clientes' : 'Equipe'}
        title={segment === 'clients' ? 'Nenhum cliente ainda' : 'Nenhum músico ou membro ainda'}
        description={
          segment === 'clients'
            ? 'Clientes são criados automaticamente quando alguém assina um pré-contrato — ou cadastre manualmente na aba de cadastro.'
            : 'Cadastre seus músicos para montar escalas, enviar convites pelo WhatsApp e dar acesso ao painel do membro.'
        }
        secondaryHref="/settings/onboarding"
        secondaryLabel="Ver primeiros passos"
      />
    );
  }
  return (
    <div className="rounded-[24px] border border-dashed border-[#e4e7ec] bg-[#f8fafc] px-5 py-8 text-center">
      <div className="text-[18px] font-black text-[#0f172a]">Nenhum contato encontrado</div>
      <p className="mt-2 text-[15px] leading-7 text-[#64748b]">
        {segment === 'clients'
          ? 'Nenhum cliente atende aos filtros atuais.'
          : 'Ajuste os filtros para localizar membros e equipe.'}
      </p>
    </div>
  );
}

const semAcento = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const letraDe = (contato) => { const letra = semAcento(contato.name).trim().charAt(0).toUpperCase(); return /[A-Z]/.test(letra) ? letra : '#'; };

function Ficha({ contato, iniciarEdicao, excluirContato, checked, onToggle, grupo }) {
  const ativo = contato.is_active !== false;
  const whatsapp = getWhatsAppLink(contato.phone);
  const nome = contato.name || 'Sem nome';
  return (
    <li className="hx-fichinha">
      {onToggle ? <input type="checkbox" checked={checked} onChange={() => onToggle(contato.id)} aria-label={`Selecionar contato ${nome}`} /> : null}
      <details name={grupo}>
        <summary><b>{nome}</b><small>{[contato.tag || getContactTypeLabel(contato), ativo ? '' : 'inativo'].filter(Boolean).join(', ')}</small></summary>
        <div>
          <p>{[getContactTypeLabel(contato), formatPhoneDisplay(contato.phone || '') || 'sem telefone', contato.email || 'sem e-mail'].join(', ')}</p>
          <div className="hx-acoes">
            {whatsapp ? <a href={whatsapp} target="_blank" rel="noreferrer" className="hx-laca">WhatsApp</a> : null}
            {contato.phone ? <a href={`tel:${contato.phone}`} className="hx-liga">Ligar</a> : null}
            <button type="button" className="hx-liga" onClick={() => iniciarEdicao(contato)}>Editar</button>
            <button type="button" className="hx-liga perigo" onClick={() => excluirContato(contato.id)}>Excluir</button>
          </div>
        </div>
      </details>
    </li>
  );
}

export default function ContatosListaTab({
  contatosFiltrados,
  segment,
  setSegment,
  busca,
  setBusca,
  typeFilter,
  setTypeFilter,
  activeFilter,
  setActiveFilter,
  sortMode,
  setSortMode,
  iniciarEdicao,
  excluirContato,
  selectedIds,
  onToggleSelect,
  onSelectAllFiltered,
  onClearSelection,
  onBulkDelete,
}) {
  const grupo = `contatos${useId().replace(/\W/g, '')}`;
  const [selecionando, setSelecionando] = useState(false);
  const porNome = String(sortMode).startsWith('name');
  const mapa = new Map();
  for (const contato of contatosFiltrados) { const letra = porNome ? letraDe(contato) : 'todos'; if (!mapa.has(letra)) mapa.set(letra, []); mapa.get(letra).push(contato); }
  const grupos = [...mapa];
  const tabs = [
    { key: 'members', label: 'Membros' },
    { key: 'clients', label: 'Clientes' },
    { key: 'all', label: 'Todos' },
  ];

  return (
    <section className="space-y-4" aria-label="Fichário de contatos">
      <div className="hx-chave" role="group" aria-label="Grupo">{tabs.map((tab) => <button key={tab.key} type="button" aria-pressed={segment === tab.key} onClick={() => setSegment(tab.key)}>{tab.label}</button>)}</div>
      <label className="hx-campo">Buscar<input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Nome, e-mail ou telefone" autoComplete="off" /></label>

      {contatosFiltrados.length === 0 ? <EmptyState segment={segment} busca={busca} /> : (
        <div className="hx-fichario">
          {porNome && contatosFiltrados.length > 20 ? (
            <nav aria-label="Ir para a letra">{grupos.map(([letra]) => <a key={letra} href={`#${grupo}-${letra}`}>{letra}</a>)}</nav>
          ) : null}
          <div>
            {grupos.map(([letra, lista]) => (
              <section key={letra} id={`${grupo}-${letra}`} aria-label={porNome ? `Letra ${letra}` : 'Contatos'}>
                {porNome ? <h2 aria-hidden="true">{letra}</h2> : null}
                <ul>{lista.map((contato) => <Ficha key={contato.id} grupo={grupo} contato={contato} iniciarEdicao={iniciarEdicao} excluirContato={excluirContato} checked={selectedIds.has(String(contato.id))} onToggle={selecionando ? onToggleSelect : null} />)}</ul>
              </section>
            ))}
          </div>
        </div>
      )}

      <details className="hx-indice">
        <summary>Filtros, ordem e seleção</summary>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <label className="hx-campo">Tipo<select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}><option value="all">Todos</option><option value="musician">Membro</option><option value="staff">Staff</option><option value="client">Cliente</option></select></label>
          <label className="hx-campo">Status<select value={activeFilter} onChange={(e) => setActiveFilter(e.target.value)}><option value="all">Todos</option><option value="active">Só ativos</option><option value="inactive">Só inativos</option></select></label>
          <label className="hx-campo col-span-2 md:col-span-1">Ordem<select value={sortMode} onChange={(e) => setSortMode(e.target.value)}><option value="name_asc">Nome A-Z</option><option value="name_desc">Nome Z-A</option><option value="created_desc">Mais recentes</option><option value="created_asc">Mais antigos</option></select></label>
        </div>
        <div className="hx-acoes mt-2">
          <button type="button" className="hx-liga" aria-pressed={selecionando} onClick={() => { if (selecionando) onClearSelection?.(); setSelecionando(!selecionando); }}>{selecionando ? 'Concluir seleção' : 'Selecionar para excluir'}</button>
          {selecionando ? <button type="button" className="hx-liga" onClick={onSelectAllFiltered}>Todos os filtrados</button> : null}
        </div>
      </details>
      <BulkActionBar
        selectedCount={selectedIds.size}
        label={segment === 'clients' ? 'Clientes' : segment === 'members' ? 'Membros' : 'Contatos filtrados'}
        onClear={onClearSelection}
        onDelete={onBulkDelete}
      />
    </section>
  );
}
