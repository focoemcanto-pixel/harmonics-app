'use client';

import { useState } from 'react';
import { decideChange, executeApprovedChange } from '@/lib/ai/commercial/contract-change-approval.mjs';
import {
  exampleContract, exampleRequest, newExampleChange, previewChange, simulateApprovedChange,
} from '@/lib/ai/commercial/contract-change-simulation.mjs';

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const money = (cents) => brl.format(cents / 100);
const actor = { id: 'proprietario-ficticio', role: 'owner', verified: true };
const statusLabel = {
  pending: 'Aguardando aprovação', approved: 'Aprovada', rejected: 'Recusada',
  executing: 'Em execução', completed: 'Entrega simulada', review_required: 'Requer conferência',
};
const historyLabel = {
  submitted: 'Solicitação recebida', edited: 'Proposta editada e reenviada para aprovação',
  approved: 'Proprietário aprovou', rejected: 'Proprietário recusou',
  execution_claimed: 'Execução reservada', document_verified: 'Revisão fictícia verificada',
  delivered: 'Link entregue ao destinatário fictício', execution_failed: 'Execução interrompida',
};
const button = 'rounded-lg border border-violet-400 px-3 py-2 font-semibold disabled:opacity-50';

export default function NaraContractChangePreview() {
  const [request, setRequest] = useState(exampleRequest);
  const [row, setRow] = useState(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const proposal = row?.proposal;

  function decide(action, editedRequest) {
    setError('');
    try {
      const proposal = editedRequest ? previewChange(editedRequest) : undefined;
      setRow(decideChange(row, { action, owner: actor, revision: row.revision, now: Date.now(), proposal }));
      setEditing(false);
    } catch {
      setError('Revise a duração, os músicos e o motivo. A proposta anterior continua vigente no teste.');
    }
  }

  async function run() {
    setBusy(true);
    setError('');
    const simulator = simulateApprovedChange(row);
    try {
      await executeApprovedChange(simulator);
    } catch {
      setError('Execução bloqueada ou interrompida. Veja o status da solicitação.');
    } finally {
      setRow(simulator.row);
      setBusy(false);
    }
  }

  return (
    <section aria-label="Alterações contratuais" className="mb-4 rounded-2xl border border-violet-300/60 p-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Alterações contratuais</h2>
          <p className="text-sm">Homologação com cliente, documentos e entrega fictícios.</p>
        </div>
        <button className={button} disabled={busy} onClick={() => {
          setRequest(exampleRequest);
          setRow(newExampleChange(exampleRequest));
          setEditing(false);
          setError('');
        }}>{row ? 'Reiniciar teste' : 'Abrir solicitação fictícia'}</button>
      </header>
      {proposal && (
        <>
          <p className="mt-4 font-semibold" role="status">{statusLabel[row.status]} · Proposta {row.revision}</p>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div><dt>Cliente e evento</dt><dd className="font-semibold">{exampleContract.clientName} · {exampleContract.eventLabel}</dd></div>
            <div><dt>Contrato original</dt><dd>{exampleContract.id} · Versão {proposal.contractVersion} assinada</dd></div>
            <div><dt>Motivo</dt><dd>{proposal.reason}</dd></div>
            <div><dt>Valor anterior</dt><dd>{money(proposal.previousTotalCents)}</dd></div>
            <div><dt>Valor atualizado</dt><dd>{money(proposal.updatedTotalCents)}</dd></div>
            <div><dt>Diferença</dt><dd>+ {money(proposal.differenceCents)}</dd></div>
            <div><dt>Pagamentos confirmados</dt><dd>{money(proposal.confirmedPaidCents)}</dd></div>
            <div><dt>Antes</dt><dd>Trio na cerimônia · Sem receptivo ou sonorização</dd></div>
            <div><dt>Alteração solicitada</dt><dd>{[
              proposal.reception && `Receptivo ${proposal.reception.hours}h — ${proposal.reception.lineup.map((member) => member.role).join(', ')}`,
              proposal.includeSound && 'Sonorização',
            ].filter(Boolean).join(' · ')}</dd></div>
          </dl>
          <ul className="mt-3 text-sm">{proposal.items.map(({ label, cents }) => (
            <li key={label}>{label} · {money(cents)}</li>
          ))}</ul>
          {editing && (
            <form className="mt-4 grid gap-2" onSubmit={(event) => { event.preventDefault(); decide('edit', request); }}>
              <label className="grid gap-1 text-sm">Motivo
                <textarea required maxLength={1200} className="rounded border p-2" value={request.reason}
                  onChange={(event) => setRequest({ ...request, reason: event.target.value })} />
              </label>
              <label className="flex items-center gap-2 text-sm">Duração do receptivo
                <select className="rounded border p-2" value={request.reception.hours}
                  onChange={(event) => setRequest({ ...request, reception: { ...request.reception, hours: Number(event.target.value) } })}>
                  <option value={1}>1 hora</option><option value={2}>2 horas</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm">Personalização de exemplo
                <select className="rounded border p-2" value={request.reception.substitutions.length ? 'replace' : request.reception.inclusions.length ? 'add' : 'keep'}
                  onChange={(event) => {
                    const value = event.target.value;
                    setRequest({ ...request, reception: { ...request.reception,
                      substitutions: value === 'replace' ? [{ slot: '3', musician: 'Músico D', role: 'Saxofone' }] : [],
                      inclusions: value === 'add' ? exampleRequest.reception.inclusions : [],
                    } });
                  }}>
                  <option value="keep">Manter trio</option><option value="replace">Trocar violino por sax</option>
                  <option value="add">Incluir sax</option>
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={request.includeSound}
                  onChange={(event) => setRequest({ ...request, includeSound: event.target.checked })} />
                Incluir sonorização
              </label>
              <div className="flex flex-wrap gap-2">
                <button className={button} type="submit">Salvar nova proposta</button>
                <button className={button} type="button" onClick={() => setEditing(false)}>Cancelar edição</button>
              </div>
            </form>
          )}
          {!editing && (
            <div className="mt-4 flex flex-wrap gap-2">
              {row.status === 'pending' && <button className={button} onClick={() => decide('approve')}>Aprovar</button>}
              {['pending', 'approved'].includes(row.status) && (
                <>
                  <button className={button} disabled={busy} onClick={() => {
                    setRequest({ reason: proposal.reason, includeSound: proposal.includeSound, reception: {
                      hours: proposal.reception.hours, substitutions: proposal.reception.substitutions, inclusions: proposal.reception.inclusions,
                    } });
                    setEditing(true);
                  }}>Editar</button>
                  <button className={button} disabled={busy} onClick={() => decide('reject')}>Recusar</button>
                </>
              )}
              {['pending', 'approved', 'rejected'].includes(row.status) && (
                <button className={button} disabled={busy} onClick={run}>{busy ? 'Processando…' : 'Simular execução'}</button>
              )}
            </div>
          )}
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer font-medium">Histórico</summary>
            <ol className="mt-1 list-inside list-decimal">
              {row.history.map((entry, index) => <li key={index}>{historyLabel[entry.type]}</li>)}
            </ol>
          </details>
        </>
      )}
      {error && <p role="alert" className="mt-3 text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>}
    </section>
  );
}
