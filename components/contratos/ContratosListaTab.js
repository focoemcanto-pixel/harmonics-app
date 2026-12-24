'use client';

import { useState } from 'react';
import SmartEmptyState from '@/components/onboarding/SmartEmptyState';
import ContractCard from './ContractCard';

const grupoDe = (item) => (item.assinadoEm || item.statusTone === 'emerald' ? 'Assinados' : item.statusKey === 'CANCELADO' ? 'Cancelados' : 'Aguardando');

export default function ContratosListaTab({
  contratosFiltrados,
  busca,
  setBusca,
  statusFiltro,
  setStatusFiltro,
  carregando,
  erro,
  onCopyLink,
  onDeleteContract,
  selectedSet,
  onToggleSelect,
  onToggleAll,
}) {
  const [limite, setLimite] = useState(20);
  const [selecionando, setSelecionando] = useState(false);

  return (
    <section aria-label="Contratos" className="space-y-4">
      <div className="grid grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] gap-3">
        <label className="hx-campo">Buscar<input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Cliente ou local" autoComplete="off" /></label>
        <label className="hx-campo">Mostrar
          <select value={statusFiltro} onChange={(e) => setStatusFiltro(e.target.value)}>
            <option value="todos">Todos</option>
            <option value="LINK_GERADO">Link gerado</option>
            <option value="PREENCHENDO">Preenchendo</option>
            <option value="ASSINADO">Assinado</option>
          </select>
        </label>
      </div>

      {erro ? (
        <div className="rounded-[20px] bg-red-50 px-4 py-5 text-[14px] font-semibold text-red-700">
          {erro}
        </div>
      ) : null}

      <div className="space-y-4">
        {!carregando && contratosFiltrados.length === 0 && !String(busca || '').trim() && (!statusFiltro || statusFiltro === 'todos') ? (
          <SmartEmptyState
            icon="📄"
            eyebrow="Contratos"
            title="Nenhum contrato ainda"
            description="Os contratos nascem de um pré-contrato: você envia o link, o cliente revisa e assina online, e o PDF assinado fica guardado aqui."
            primaryHref="/pre-contratos"
            primaryLabel="Enviar primeiro pré-contrato"
            secondaryHref="/contratos/templates"
            secondaryLabel="Revisar modelo de contrato"
          />
        ) : !carregando && contratosFiltrados.length === 0 ? (
          <div className="rounded-[20px] bg-[#f8fafc] px-4 py-5 text-[14px] font-semibold text-[#64748b]">
            Nenhum contrato encontrado.
          </div>
        ) : null}

        {!carregando && contratosFiltrados.length ? (
          ['Aguardando', 'Assinados', 'Cancelados'].map((titulo) => {
            const lista = contratosFiltrados.slice(0, limite).filter((item) => grupoDe(item) === titulo);
            if (!lista.length) return null;
            return (
          <details key={titulo} className="hx-gaveteiro" open={titulo === 'Aguardando' || selecionando || Boolean(String(busca || '').trim()) || (statusFiltro && statusFiltro !== 'todos') || !contratosFiltrados.some((item) => grupoDe(item) === 'Aguardando') || undefined}>
          <summary className="hx-quadro-titulo">{titulo} <span>{contratosFiltrados.filter((item) => grupoDe(item) === titulo).length}</span></summary>
          <ul className="hx-arquivo">
            {lista.map((item) => {
              const stableId = item.precontractId || item.contractId || item.id;
              return (
                <ContractCard
                  key={stableId || item.token}
                  item={{ ...item, stableId }}
                  onCopyLink={onCopyLink}
                  onDeleteContract={onDeleteContract}
                  selected={selectedSet?.has(String(stableId))}
                  onToggleSelect={selecionando ? onToggleSelect : null}
                />
              );
            })}
          </ul>
          </details>
            );
          })
        ) : null}
        {contratosFiltrados.length > limite ? <button type="button" className="hx-tecla hx-bt w-full" onClick={() => setLimite(limite + 20)}>Mostrar mais {Math.min(20, contratosFiltrados.length - limite)}</button> : null}
        {contratosFiltrados.length > 0 ? (
          <div className="hx-acoes">
            <button type="button" className="hx-liga" aria-pressed={selecionando} onClick={() => setSelecionando(!selecionando)}>{selecionando ? 'Concluir seleção' : 'Selecionar para excluir'}</button>
            {selecionando ? <button type="button" className="hx-liga" onClick={onToggleAll}>Todos os contratos filtrados</button> : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
