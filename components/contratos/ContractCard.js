'use client';
import ContractRevisionPanel from '@/components/contracts/ContractRevisionPanel';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AdminPill from '../admin/AdminPill';
import { dia, mes } from '@/components/instrumento/datas';
import { formatDateBR } from '../../lib/contratos/contratos-format';

function truncateToken(token) {
  if (!token) return '-';
  if (token.length <= 18) return token;
  return `${token.slice(0, 8)}...${token.slice(-6)}`;
}

function ContractPreviewModal({ item, open, onClose }) {
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  if (!open) return null;

  const hasToken = !!String(item?.token || '').trim();

  if (!hasToken) {
    return (
      <div className="fixed inset-0 z-[140] bg-black/45 backdrop-blur-[3px]">
        <div className="flex min-h-screen items-center justify-center p-3 md:p-6">
          <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-[30px] border border-[#dbe3ef] bg-white shadow-[0_30px_80px_rgba(15,23,42,0.24)]">
            <div className="border-b border-[#e7edf5] bg-[linear-gradient(180deg,#ffffff_0%,#f8fafc_100%)] px-5 py-4 md:px-6">
              <div className="text-[11px] font-black uppercase tracking-[0.12em] text-violet-700">Preview do contrato</div>
              <div className="mt-2 text-[26px] font-black tracking-[-0.04em] text-[#0f172a]">{item?.clienteNome || 'Contrato'}</div>
              <div className="mt-2 text-[14px] font-semibold text-[#64748b]">Este contrato ainda não possui token público válido.</div>
            </div>

            <div className="px-5 py-6 md:px-6">
              <div className="rounded-[20px] border border-amber-200 bg-amber-50 px-4 py-4 text-[14px] font-semibold text-amber-800">
                Gere ou regenere o link do contrato antes de abrir a prévia.
              </div>

              <div className="mt-5 flex justify-end">
                <button type="button" onClick={onClose} className="rounded-[16px] border border-[#dbe3ef] bg-white px-4 py-3 text-[13px] font-black text-[#0f172a]">
                  Fechar
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const previewHtmlUrl = `/api/contracts/preview-html/${item.token}`;

  return (
    <div className="fixed inset-0 z-[140] bg-black/45 backdrop-blur-[3px]">
      <div className="flex min-h-screen items-center justify-center p-3 md:p-6">
        <div className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[30px] border border-[#dbe3ef] bg-white shadow-[0_30px_80px_rgba(15,23,42,0.24)]">
          <div className="flex flex-col gap-4 border-b border-[#e7edf5] bg-[linear-gradient(180deg,#ffffff_0%,#f8fafc_100%)] px-5 py-4 md:flex-row md:items-start md:justify-between md:px-6">
            <div className="min-w-0">
              <div className="text-[11px] font-black uppercase tracking-[0.12em] text-violet-700">Preview do contrato</div>
              <div className="mt-2 text-[26px] font-black tracking-[-0.04em] text-[#0f172a]">{item.clienteNome}</div>
              <div className="mt-2 text-[14px] font-semibold text-[#64748b]">{item.eventoTitulo}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                <AdminPill tone={item.statusTone}>{item.statusLabel}</AdminPill>
                {item.assinadoEm ? <AdminPill tone="emerald">Assinado em {formatDateBR(item.assinadoEm)}</AdminPill> : null}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              {item.linkContrato ? (
                <Link href={item.linkContrato} target="_blank" className="rounded-[16px] bg-[#0f172a] px-4 py-3 text-[13px] font-black text-white shadow-[0_10px_24px_rgba(15,23,42,0.18)]">
                  Abrir contrato
                </Link>
              ) : (
                <button type="button" disabled className="cursor-not-allowed rounded-[16px] bg-slate-300 px-4 py-3 text-[13px] font-black text-white">Sem link</button>
              )}

              <button type="button" onClick={onClose} className="rounded-[16px] border border-[#dbe3ef] bg-white px-4 py-3 text-[13px] font-black text-[#0f172a]">
                Fechar
              </button>
            </div>
          </div>

          <div className="relative flex-1 bg-[#eef2f7]">
            {loading ? (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="rounded-[18px] border border-[#dbe3ef] bg-white px-5 py-4 text-[14px] font-bold text-[#64748b] shadow-[0_8px_20px_rgba(17,24,39,0.05)]">Carregando preview do contrato...</div>
              </div>
            ) : null}

            <iframe title={`Preview contrato ${item.clienteNome}`} src={previewHtmlUrl} className="h-full w-full bg-white" onLoad={() => setLoading(false)} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ContractCard({ item, onCopyLink, onDeleteContract, selected, onToggleSelect }) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const [openingPdf, setOpeningPdf] = useState(false);

  const assinado = Boolean(item.assinadoEm) || item.statusTone === 'emerald';
  const hasLink = !!String(item?.linkContrato || '').trim();
  const hasToken = !!String(item?.token || '').trim();
  const hasPrecontract = !!String(item?.precontractId || '').trim();
  const hasContractId = !!String(item?.contractId || '').trim();
  const isExternalWithoutContractId = item?.isExternal === true && !hasContractId;
  const editPrecontractHref = hasPrecontract ? `/pre-contratos?edit=${encodeURIComponent(item.precontractId)}&focus=contract` : '';

  function handleOpenPreview() {
    if (!hasToken) return;
    setPreviewOpen(true);
  }

  function handleCopyLink() {
    onCopyLink?.(item.linkContrato);
  }

  async function handleOpenFinalPdf() {
    if (!hasContractId || openingPdf) return;

    try {
      setOpeningPdf(true);
      const response = await fetch(`/api/contracts/${encodeURIComponent(item.contractId)}/signed-url`, {
        cache: 'no-store',
      });
      const payload = await response.json().catch(() => ({}));

      if (!response.ok || !payload?.ok || !payload?.url) {
        throw new Error(payload?.error || 'Não foi possível abrir o PDF final.');
      }

      window.open(payload.url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      console.error('[CONTRACT_CARD][OPEN_SIGNED_PDF_ERROR]', error);
      alert(error?.message || 'Não foi possível abrir o PDF final.');
    } finally {
      setOpeningPdf(false);
    }
  }

  return (
    <>
      <li className="hx-pasta" data-tom={assinado ? 'emerald' : item.visualizado ? 'blue' : 'amber'}>
        {onToggleSelect ? <input type="checkbox" aria-label={`Selecionar contrato de ${item.clienteNome}`} checked={!!selected} onChange={() => onToggleSelect(item.stableId || item.precontractId)} /> : null}
        <details name="contratos">
          <summary>
            <time>{item.dataEvento ? <><b>{dia(item.dataEvento)}</b>{mes(item.dataEvento)}{String(item.dataEvento).slice(0, 4) !== String(new Date().getFullYear()) ? ` ${String(item.dataEvento).slice(2, 4)}` : ''}</> : 'Sem data'}</time>
            <span className="min-w-0"><b>{item.clienteNome}</b><small>{[item.eventoTipo, item.localEvento].filter(Boolean).join(', ') || (item.eventoTitulo === 'Contrato' ? 'Local a definir' : item.eventoTitulo)}</small></span>
            <em>{assinado ? 'Assinado' : item.visualizado ? 'Visto' : 'Não visto'}</em>
          </summary>
          <div className="hx-pasta-corpo">
        <dl className="hx-dados">
          {[['Situação', item.statusLabel], ['Modelo', item.contractModelLabel || 'Docs'], ['Enviado em', formatDateBR(item.enviadoEm)], ['Assinado em', formatDateBR(item.assinadoEm)], ['WhatsApp', item.whatsapp || '-'], ['Token', truncateToken(item.token)]].map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}
        </dl>
        {item.pendingRevision ? <p className="mt-3 rounded-xl bg-amber-100 p-3 text-sm font-bold text-amber-900">Revisão {item.pendingRevision.version} pendente de assinatura. A versão assinada anterior continua vigente.</p> : null}
        {item.financialReviewRequired ? <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Valor alterado por revisão assinada. Conferir parcelas no financeiro; nenhuma cobrança foi criada automaticamente.</p> : null}
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={handleOpenPreview} className="rounded-[16px] bg-violet-600 px-4 py-3 text-[14px] font-black text-white shadow-[0_10px_24px_rgba(124,58,237,0.22)]">Ver contrato</button>

          {item.assinadoEm && hasContractId && item.statusRaw !== 'cancelled' ? <ContractRevisionPanel contractId={item.contractId} /> : null}
          {hasPrecontract && !item.assinadoEm && item.statusRaw !== 'cancelled' ? <Link href={editPrecontractHref} className="rounded-[16px] border border-violet-200 bg-white px-4 py-3 text-[14px] font-black text-violet-700 shadow-[0_10px_24px_rgba(124,58,237,0.08)]">Editar contrato</Link> : null}

          {hasLink ? <Link href={item.linkContrato} className="rounded-[16px] bg-[#0f172a] px-4 py-3 text-[14px] font-black text-white shadow-[0_10px_24px_rgba(15,23,42,0.18)]">Abrir contrato</Link> : <button type="button" disabled className="cursor-not-allowed rounded-[16px] bg-slate-300 px-4 py-3 text-[14px] font-black text-white">Sem link</button>}

          {item.eventoId ? <Link href={`/eventos/${item.eventoId}`} className="rounded-[16px] border border-[#dbe3ef] bg-white px-4 py-3 text-[14px] font-black text-[#0f172a]">Abrir evento</Link> : null}

          <button type="button" onClick={handleCopyLink} className="rounded-[16px] border border-[#dbe3ef] bg-white px-4 py-3 text-[14px] font-black text-[#0f172a]">Copiar link</button>

          <button type="button" onClick={() => onDeleteContract?.(item)} disabled={isExternalWithoutContractId} title={isExternalWithoutContractId ? 'Contrato externo sem ID válido' : ''} className="rounded-[16px] border border-red-200 bg-red-50 px-4 py-3 text-[14px] font-black text-red-700 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-500">
            {isExternalWithoutContractId ? 'Contrato externo sem ID válido' : 'Excluir'}
          </button>

          {item.pdfUrl ? (
            <button
              type="button"
              onClick={handleOpenFinalPdf}
              disabled={!hasContractId || openingPdf}
              title={!hasContractId ? 'Contrato sem ID para gerar URL temporária' : ''}
              className="rounded-[16px] border border-[#dbe3ef] bg-white px-4 py-3 text-[14px] font-black text-[#0f172a] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {openingPdf ? 'Abrindo PDF...' : 'PDF final'}
            </button>
          ) : null}
        </div>
          </div>
        </details>
      </li>

      {previewOpen ? <ContractPreviewModal item={item} open={previewOpen} onClose={() => setPreviewOpen(false)} /> : null}
    </>
  );
}
