'use client';
import ContractRevisionPanel from '@/components/contracts/ContractRevisionPanel';
import ServiceSpecsEditor from '@/components/contracts/ServiceSpecsEditor';
import { getServiceSpecs, legacyServiceProjection , anteRoomPrice, anteRoomService } from '@/lib/contracts/service-specs.mjs';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import AdminShell from '@/components/admin/AdminShell';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Badge from '@/components/ui/Badge';
import { useToast } from '@/components/ui/ToastProvider';
import { useConfirm } from '@/components/ui/ConfirmDialogProvider';
import ContractTemplateEditorModal from '@/components/precontratos/ContractTemplateEditorModal';
import { supabase } from '@/lib/supabase';
import { normalizeTimeStrict, isValidTime, sanitizeTimeFields } from '@/lib/time/normalize-time';
import { resolveContractHtmlSource } from '@/lib/contracts/resolveContractHtmlSource';
import { withOrderedListMarkers } from '@/lib/contracts/listMarkers';

const FORMATIONS = [
  'Solo',
  'Duo',
  'Trio',
  'Quarteto',
  'Quinteto',
  'Sexteto',
  'Septeto',
];

const STATUS_OPTIONS = [
  'draft',
  'link_generated',
  'client_filling',
  'signed',
  'cancelled',
];
const ADJUSTMENT_REQUEST_MARKER = '--- SOLICITAÇÃO DE AJUSTE DO CLIENTE ---';
const IS_DEV = process.env.NODE_ENV !== 'production';
const ADMIN_LIST_LIMIT = 120;
const PRECONTRATOS_CACHE_TTL_MS = 60 * 1000;
const PRECONTRACT_SELECT_FIELDS = [
  'id',
  'created_at',
  'client_name',
  'client_email',
  'client_phone',
  'event_type',
  'event_type_id',
  'event_date',
  'event_time',
  'duration_min',
  'location_name',
  'location_address',
  'formation',
  'instruments',
  'reception_formation',
  'reception_instruments',
  'has_sound',
  'reception_hours',
  'reception_formation',
  'reception_instruments',
  'has_transport',
  'base_amount',
  'add_reception',
  'add_sound',
  'add_transport',
  'agreed_amount',
  'signal_amount',
  'remaining_amount',
  'payment_method',
  'signal_due_date',
  'balance_due_date',
  'card_due_date',
  'payment_card',
  'notes',
  'status',
  'public_token',
  'generated_link',
  'service_specs',
  'custom_contract_enabled',
  'custom_contract_content',
  'custom_contract_rich_html',
  'contract_template_id',
  'contract_mode',
].join(', ');
let preContratosCache = {
  workspaceId: null,
  updatedAt: 0,
  items: [],
  eventos: [],
  eventTypes: [],
  contractTemplates: [],
  adjustmentRequestsByPrecontract: new Map(),
};

function toNumber(value) {
  if (value === null || value === undefined || value === '') return 0;
  if (typeof value === 'number') return value;

  const cleaned = String(value)
    .replace(/[R$\s]/g, '')
    .replace(/\./g, '')
    .replace(',', '.');

  const parsed = parseFloat(cleaned);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function formatMoney(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value || 0));
}

function cleanPhone(value) {
  return String(value || '').replace(/\D/g, '');
}

function formatPhoneDisplay(value) {
  const cleaned = cleanPhone(value);
  if (cleaned.length === 11) {
    return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 7)}-${cleaned.slice(7)}`;
  }
  if (cleaned.length === 10) {
    return `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 6)}-${cleaned.slice(6)}`;
  }
  return value || '-';
}

function formatDateBR(value) {
  if (!value) return '-';
  const [y, m, d] = String(value).split('-');
  if (!y || !m || !d) return value;
  return `${d}/${m}/${y}`;
}

function parseDateOnly(value) {
  const raw = String(value || '').trim();
  if (!raw) return null;

  const [year, month, day] = raw.split('-').map(Number);
  if (!year || !month || !day) return null;

  return new Date(year, month - 1, day, 0, 0, 0, 0);
}

function getTodayStart() {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
}

function normalizeFormation(value) {
  const s = String(value || '').trim().toLowerCase();
  if (!s) return '';
  if (s.startsWith('solo')) return 'Solo';
  if (s.startsWith('duo')) return 'Duo';
  if (s.startsWith('trio')) return 'Trio';
  if (s.startsWith('quart')) return 'Quarteto';
  if (s.startsWith('quint')) return 'Quinteto';
  if (s.startsWith('sext')) return 'Sexteto';
  if (s.startsWith('sept')) return 'Septeto';
  return value;
}

function getStatusLabel(status) {
  const value = String(status || '').trim().toLowerCase();

  if (value === 'draft') return 'Rascunho';
  if (value === 'link_generated') return 'Link gerado';
  if (value === 'client_filling') return 'Cliente preenchendo';
  if (value === 'signed') return 'Assinado';
  if (value === 'cancelled') return 'Cancelado';

  return status || 'Rascunho';
}

function getStatusTone(status) {
  const value = String(status || '').trim().toLowerCase();

  if (value === 'signed') return 'emerald';
  if (value === 'client_filling') return 'blue';
  if (value === 'link_generated') return 'purple';
  if (value === 'cancelled') return 'red';

  return 'default';
}

function isInternalContractModel(precontract) {
  return (
    precontract?.custom_contract_enabled === true ||
    String(precontract?.contract_mode || '').toLowerCase() === 'internal'
  );
}

function getInitialForm() {
  return {
    client_name: '',
    client_email: '',
    client_phone: '',

    event_type: '',
    event_type_id: '',
    event_date: '',
    event_time: '',
    duration_min: '60',

    location_name: '',
    location_address: '',

    formation: '',
    instruments: '',
    reception_formation: '',
    reception_instruments: '',

    has_sound: false,
    reception_hours: '0',
    reception_formation: '',
    reception_instruments: '',
    has_transport: false,

    base_amount: '',
    add_reception: '',
    add_sound: '',
    add_transport: '',
    agreed_amount: '',
    signal_amount: '',
    remaining_amount: '',
    payment_method: '',
    signal_due_date: '',
    balance_due_date: '',
    card_due_date: '',
    payment_card: false,

    notes: '',
    status: 'draft',
    service_specs: null,
    custom_contract_enabled: false,
    custom_contract_content: '',
    custom_contract_rich_html: '',
    contract_template_id: '',
    contract_mode: '',
  };
}

function extractLatestAdjustmentRequest(notes) {
  const rawNotes = String(notes || '');
  if (!rawNotes.trim()) return '';

  const upperNotes = rawNotes.toUpperCase();
  const markerIndex = upperNotes.lastIndexOf(ADJUSTMENT_REQUEST_MARKER.toUpperCase());
  if (markerIndex === -1) return '';

  const afterMarker = rawNotes.slice(markerIndex + ADJUSTMENT_REQUEST_MARKER.length);
  return afterMarker
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
    .trim();
}

function AlertCard({ tone = 'default', title, children }) {
  const tones = {
    default: 'border-slate-200 bg-slate-50 text-slate-700',
    amber: 'border-amber-200 bg-amber-50 text-amber-800',
    red: 'border-red-200 bg-red-50 text-red-800',
    emerald: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  };

  return (
    <div className={`rounded-2xl border px-4 py-3 ${tones[tone] || tones.default}`}>
      <p className="text-sm font-semibold">{title}</p>
      <div className="mt-1 text-sm">{children}</div>
    </div>
  );
}

function generateToken() {
  const timestampPart = Date.now().toString(36);

  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${timestampPart}${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
  }

  return `${timestampPart}${Math.random().toString(36).slice(2, 14)}`;
}

function buildContractLink(token) {
  if (typeof window === 'undefined') return `/contrato/${token}`;
  return `${window.location.origin}/contrato/${token}`;
}

function buildClientPanelLink(token) {
  if (typeof window === 'undefined') return `/cliente/${token}`;
  return `${window.location.origin}/cliente/${token}`;
}

function buildWhatsAppMessage({ clientName, contractLink }) {
  const saudacao = clientName?.trim()
    ? `Olá, ${clientName.trim()}!`
    : 'Olá!';

  return `${saudacao}

Segue o link do seu contrato:
${contractLink}

Peço que você preencha os dados com atenção, leia tudo no preview antes de assinar e finalize a assinatura com calma.

Depois de assinar, você poderá:
• baixar o PDF do contrato assinado
• acessar o painel do cliente
• acompanhar sua experiência completa conosco

Qualquer dúvida, me chama por aqui.`;
}

function buildWhatsAppUrl(phone, message) {
  const text = encodeURIComponent(message || '');
  const digits = cleanPhone(phone);

  if (digits) {
    return `https://api.whatsapp.com/send?phone=${digits}&text=${text}`;
  }

  return `https://api.whatsapp.com/send?text=${text}`;
}

function devLog(message, payload) {
  if (!IS_DEV) return;
  if (payload === undefined) {
    console.info(message);
    return;
  }
  console.info(message, payload);
}

function ShareLinkModal({
  open,
  onClose,
  onBeforeOpenClientPanel,
  data,
  onToast,
}) {
  const [editableMessage, setEditableMessage] = useState(data?.message || '');

  useEffect(() => {
    if (open && data?.message) {
      const frameId = window.requestAnimationFrame(() => {
        setEditableMessage(data.message);
      });
      return () => window.cancelAnimationFrame(frameId);
    }
    return undefined;
  }, [open, data?.message]);

  if (!open || !data) return null;
  const currentMessage = editableMessage || data.message || '';
  const currentWhatsAppUrl = buildWhatsAppUrl(data.clientPhone, currentMessage);

  function handleBackdropClick(e) {
    if (e.target === e.currentTarget) onClose?.();
  }

  return (
    <div
      data-precontract-share-modal="true"
      data-contract-url={data.contractLink || ''}
      className="fixed inset-0 z-[180] bg-black/70 backdrop-blur-[4px]"
      onClick={handleBackdropClick}
    >
      <div className="flex h-[100dvh] items-end justify-center overflow-hidden px-0 md:items-center md:px-6">
        <div
          className="flex h-[86dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] border border-white/10 bg-white text-slate-900 shadow-[0_24px_80px_rgba(0,0,0,0.45)] md:h-auto md:max-h-[88vh] md:rounded-[24px]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="shrink-0 border-b border-slate-200 px-5 py-4">
            <div className="mx-auto mb-3 h-1.5 w-14 rounded-full bg-slate-200 md:hidden" />
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#8b93a3]/80">
                  Link pronto para envio
                </div>
                <div className="mt-1 text-[22px] font-black tracking-[-0.03em]">
                  Pré-contrato salvo com sucesso
                </div>
                <div className="mt-1 text-sm text-slate-500">
                  Agora você já pode enviar tudo ao cliente sem sair desse fluxo.
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="rounded-[14px] border border-slate-200 bg-white px-4 py-2 text-[13px] font-extrabold text-slate-700"
              >
                Fechar
              </button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
            <div className="space-y-5">
              <div className="rounded-[24px] border border-violet-200 bg-violet-50 p-4">
                <div className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8b93a3]/70">
                  Resumo do envio
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-[18px] border border-violet-200 bg-white px-4 py-3">
                    <div className="text-[11px] font-black uppercase tracking-[0.1em] text-slate-400">
                      Cliente
                    </div>
                    <div className="mt-1 text-[15px] font-bold text-slate-900">
                      {data.clientName || 'Cliente a confirmar'}
                    </div>
                  </div>

                  <div className="rounded-[18px] border border-violet-200 bg-white px-4 py-3">
                    <div className="text-[11px] font-black uppercase tracking-[0.1em] text-slate-400">
                      WhatsApp
                    </div>
                    <div className="mt-1 text-[15px] font-bold text-slate-900">
                      {formatPhoneDisplay(data.clientPhone)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-[24px] border border-slate-200 bg-slate-50 p-4">
                <div className="text-[11px] font-black uppercase tracking-[0.1em] text-slate-500">
                  Link do contrato
                </div>
                <div
                  data-guide="contract_link"
                  data-contract-url={data.contractLink || ''}
                  className="mt-2 break-all rounded-[18px] border border-slate-200 bg-white px-4 py-3 text-[14px] font-semibold text-slate-800"
                >
                  {data.contractLink}
                </div>
              </div>

              <div className="rounded-[24px] border border-slate-200 bg-slate-50 p-4">
                <div className="text-[11px] font-black uppercase tracking-[0.1em] text-slate-500">
                  Painel do cliente
                </div>
                <div className="mt-2 break-all rounded-[18px] border border-slate-200 bg-white px-4 py-3 text-[14px] font-semibold text-slate-800">
                  {data.clientPanelLink}
                </div>
              </div>

              <div className="rounded-[24px] border border-slate-200 bg-slate-50 p-4">
                <div className="text-[11px] font-black uppercase tracking-[0.1em] text-slate-500">
                  Mensagem pronta
                </div>
                <textarea
                  value={editableMessage}
                  onChange={(event) => setEditableMessage(event.target.value)}
                  className="mt-2 min-h-[280px] w-full resize-y rounded-[18px] border border-slate-200 bg-white px-4 py-4 text-[14px] leading-6 text-slate-700 outline-none transition focus:border-violet-400 focus:ring-4 focus:ring-violet-100"
                  placeholder="Digite a mensagem que será enviada ao cliente..."
                />
                <button
                  type="button"
                  onClick={() => setEditableMessage(data.message || '')}
                  className="mt-3 rounded-[12px] border border-slate-200 bg-white px-3 py-2 text-[12px] font-black text-slate-600"
                >
                  Restaurar mensagem padrão
                </button>
              </div>
            </div>
          </div>

          <div className="shrink-0 border-t border-slate-200 px-5 py-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <a
                href={currentWhatsAppUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex"
              >
                <Button className="w-full">Abrir WhatsApp</Button>
              </a>

              <Button
                variant="secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(editableMessage || data.message || '');
                    onToast?.('Mensagem copiada com sucesso.', 'success');
                  } catch (error) {
                    console.error(error);
                    onToast?.('Não foi possível copiar a mensagem.', 'error');
                  }
                }}
              >
                Copiar mensagem
              </Button>

              <Button
                variant="soft"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(data.contractLink);
                    onToast?.('Link copiado com sucesso.', 'success');
                  } catch (error) {
                    console.error(error);
                    onToast?.('Não foi possível copiar o link.', 'error');
                  }
                }}
              >
                Copiar link
              </Button>

              <a
                href={data.clientPanelLink}
                target="_blank"
                rel="noreferrer"
                className="inline-flex"
                onClick={() => {
                  onBeforeOpenClientPanel?.();
                  onClose?.();
                }}
              >
                <Button variant="soft" className="w-full">
                  Abrir painel do cliente
                </Button>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="animate-pulse rounded-3xl border border-slate-200 bg-white p-5">
          <div className="h-4 w-40 rounded bg-slate-200" />
          <div className="mt-3 h-3 w-64 rounded bg-slate-100" />
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="h-16 rounded-2xl bg-slate-100" />
            <div className="h-16 rounded-2xl bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

function PreviewContractModal({ open, item, onClose }) {
  if (!open || !item) return null;

  const adjustmentMessage = extractLatestAdjustmentRequest(item.notes);
  const resolvedContractHtml = resolveContractHtmlSource({
    custom_contract_rich_html: item.custom_contract_rich_html,
    custom_contract_content: item.custom_contract_content,
  }).html;
  const contractHtml = String(resolvedContractHtml || '').trim();
  const fallbackNotes = String(item.notes || '').trim();

  return (
    <div className="fixed inset-0 z-[190] bg-slate-950/70 px-4 py-6 backdrop-blur-[3px]" onClick={onClose}>
      <div
        className="mx-auto max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-[24px] border border-white/15 bg-white p-6 shadow-[0_30px_90px_rgba(0,0,0,0.45)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#8b93a3]">Visualização premium</p>
            <h3 className="mt-1 text-2xl font-black text-slate-900">Contrato de {item.client_name || 'Cliente'}</h3>
          </div>
          <Button variant="soft" onClick={onClose}>Fechar</Button>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card title="Dados do cliente">
            <p><strong>Nome:</strong> {item.client_name || '-'}</p>
            <p className="mt-1"><strong>WhatsApp:</strong> {formatPhoneDisplay(item.client_phone)}</p>
            <p className="mt-1"><strong>Email:</strong> {item.client_email || '-'}</p>
          </Card>
          <Card title="Dados do evento">
            <p><strong>Data:</strong> {formatDateBR(item.event_date)}</p>
            <p className="mt-1"><strong>Hora:</strong> {item.event_time ? String(item.event_time).slice(0, 5) : '--:--'}</p>
            <p className="mt-1"><strong>Local:</strong> {item.location_name || '-'}</p>
            <p className="mt-1"><strong>Formação:</strong> {item.formation || '-'}</p>
            <p className="mt-1"><strong>Valor acertado:</strong> {formatMoney(item.agreed_amount)}</p>
          </Card>
        </div>

        <Card title="Preview do contrato" className="mt-4">
          {contractHtml ? (
            <div
              className="hx-doc"
              dangerouslySetInnerHTML={{ __html: withOrderedListMarkers(contractHtml) }}
            />
          ) : fallbackNotes ? (
            <p className="whitespace-pre-wrap text-sm text-slate-700">{fallbackNotes}</p>
          ) : (
            <div className="space-y-1 text-sm text-slate-700">
              <p><strong>Cliente:</strong> {item.client_name || '-'}</p>
              <p><strong>Evento:</strong> {item.event_type || '-'}</p>
              <p><strong>Data:</strong> {formatDateBR(item.event_date)}</p>
              <p><strong>Horário:</strong> {item.event_time ? String(item.event_time).slice(0, 5) : '--:--'}</p>
              <p><strong>Local:</strong> {item.location_name || '-'}</p>
              <p><strong>Valor acertado:</strong> {formatMoney(item.agreed_amount)}</p>
            </div>
          )}
        </Card>

        {adjustmentMessage ? (
          <Card title="Solicitação de ajuste" className="mt-4">
            <p className="whitespace-pre-wrap text-sm text-amber-800">{adjustmentMessage}</p>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

export default function PreContratosClient() {
  const searchParams = useSearchParams();
  const { showToast } = useToast() || {};
  const { confirm } = useConfirm() || {};
  const [items, setItems] = useState([]);
  const [eventos, setEventos] = useState([]);
  const [eventTypes, setEventTypes] = useState([]);
  const [contractTemplates, setContractTemplates] = useState([]);
  const [eventTypesLoading, setEventTypesLoading] = useState(true);
  const [eventTypesLoaded, setEventTypesLoaded] = useState(false);
  const [eventTypesError, setEventTypesError] = useState(null);
  const [, setContractTemplatesLoading] = useState(false);
  const [contractTemplatesLoaded, setContractTemplatesLoaded] = useState(false);
  const contractTemplatesRequestRef = useRef(null);
  const [appliedTemplateName, setAppliedTemplateName] = useState('');

  const [editandoId, setEditandoId] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [busca, setBusca] = useState('');
  const [copiadoId, setCopiadoId] = useState(null);
  const [gerandoLinkId, setGerandoLinkId] = useState(null);
  const [ultimoAutoEditId, setUltimoAutoEditId] = useState(null);
  const [adjustmentHighlight, setAdjustmentHighlight] = useState({
    active: false,
    message: '',
  });
  const [adjustmentRequestsByPrecontract, setAdjustmentRequestsByPrecontract] = useState(new Map());

  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [shareData, setShareData] = useState(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewItem, setPreviewItem] = useState(null);
  const [contractEditorOpen, setContractEditorOpen] = useState(false);
  const [contractEditorReadOnly, setContractEditorReadOnly] = useState(false);
  const [showTemplateSelector, setShowTemplateSelector] = useState(false);
  const [contractEditorSeed, setContractEditorSeed] = useState(0);
  const todayISO = useMemo(() => new Date().toISOString().split('T')[0], []);

  const [form, setForm] = useState(getInitialForm());

  useEffect(() => () => {
    document.body.style.overflow = '';
  }, []);

  const handleBeforeOpenClientPanel = () => {
    try {
      const url = new URL(window.location.href);
      const guide = url.searchParams.get('guide');
      const onboarding = url.searchParams.get('onboarding');
      if (guide === 'precontract') url.searchParams.delete('guide');
      if (onboarding === 'precontract') url.searchParams.delete('onboarding');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } catch (error) {
      console.warn('[PRECONTRATOS] Não foi possível limpar query de guia.', error);
    }
  };

  async function carregarWorkspaceAtual() {
    const response = await fetch('/api/workspace/me', { credentials: 'include', cache: 'no-store' });
    const json = await response.json();
    if (!json?.ok || !json?.workspace?.id) {
      throw new Error(json?.message || 'Não foi possível identificar o workspace atual.');
    }
    return String(json.workspace.id);
  }

  async function carregarPreContratos() {
  const response = await fetch(`/api/precontracts?limit=${ADMIN_LIST_LIMIT}`);
  const json = await response.json();

  if (!json?.ok) {
    throw new Error(json?.message || 'Erro ao carregar pré-contratos');
  }

  const sanitizedItems = (json.data || []).map((item) => sanitizeTimeFields(item));

  setItems(sanitizedItems);
  preContratosCache.items = sanitizedItems;
  preContratosCache.updatedAt = Date.now();

  return sanitizedItems;
}

  async function carregarAdjustmentRequests(precontracts = []) {
    const precontractIds = (precontracts || [])
      .map((item) => item?.id)
      .filter((id) => id !== null && id !== undefined);

    if (precontractIds.length === 0) {
      setAdjustmentRequestsByPrecontract(new Map());
      return;
    }

    const { data, error } = await supabase
  .from('contract_adjustment_requests')
  .select('id, precontract_id, status, request_message, created_at, resolved_at')
  .in('precontract_id', precontractIds)
  .order('created_at', { ascending: false });

    if (error) {
      console.warn('[PRECONTRATOS] contract_adjustment_requests indisponível:', error);
      setAdjustmentRequestsByPrecontract(new Map());
      return;
    }

    const nextMap = new Map();
    for (const row of data || []) {
      const key = String(row?.precontract_id || '');
      if (!key || nextMap.has(key)) continue;
      nextMap.set(key, row);
    }
    setAdjustmentRequestsByPrecontract(nextMap);
    preContratosCache.adjustmentRequestsByPrecontract = nextMap;
    preContratosCache.updatedAt = Date.now();
  }

  async function carregarEventos() {
    const response = await fetch('/api/events?scope=events&limit=300', { credentials: 'include', cache: 'no-store' });
    const json = await response.json();
    if (!json?.ok) throw new Error(json?.message || 'Erro ao carregar eventos.');
    const sanitizedEvents = (json.events || []).map((item) => sanitizeTimeFields(item));
    setEventos(sanitizedEvents);
    preContratosCache.eventos = sanitizedEvents;
    preContratosCache.updatedAt = Date.now();
  }

  async function carregarTiposEvento() {
    setEventTypesLoading(true);
    const response = await fetch('/api/admin/event-types', { credentials: 'include', cache: 'no-store' });
    const json = await response.json();
    const data = json?.eventTypes || [];
    const error = json?.ok ? null : new Error(json?.error || 'Erro ao carregar tipos de evento.');

    if (IS_DEV) {
      console.log('[PRECONTRATOS][event_types] resposta bruta:', data);
      console.log('[PRECONTRATOS][event_types] erro Supabase:', error);
    }

    if (error) {
      setEventTypes([]);
      setEventTypesError(error);
      setEventTypesLoaded(true);
      setEventTypesLoading(false);
      throw error;
    }

    const types = data || [];
    if (IS_DEV) {
      console.log('[PRECONTRATOS][event_types] quantidade carregada:', types.length);
    }
    setEventTypes(types);
    setEventTypesError(null);
    setEventTypesLoaded(true);
    setEventTypesLoading(false);
    preContratosCache.eventTypes = types;
    preContratosCache.updatedAt = Date.now();
  }

async function carregarModelosContrato({ force = false } = {}) {
    // Requisição em andamento é reaproveitada: quem chama recebe os templates de verdade,
    // não a lista ainda vazia.
    if (contractTemplatesRequestRef.current) return contractTemplatesRequestRef.current;
    if (!force && contractTemplatesLoaded && contractTemplates.length > 0) return contractTemplates;

    const request = (async () => {
      setContractTemplatesLoading(true);
      try {
        const response = await fetch('/api/admin/contract-templates', { credentials: 'include', cache: 'no-store' });
        const json = await response.json();
        if (!json?.ok) throw new Error(json?.error || 'Erro ao carregar templates.');

        const templates = json.templates || [];
        setContractTemplates(templates);
        setContractTemplatesLoaded(true);
        preContratosCache.contractTemplates = templates;
        preContratosCache.updatedAt = Date.now();
        return templates;
      } finally {
        setContractTemplatesLoading(false);
        contractTemplatesRequestRef.current = null;
      }
    })();
    contractTemplatesRequestRef.current = request;
    return request;
  }


  async function fetchContractTemplateFresh(templateId) {
    if (!templateId) return null;

    const response = await fetch(`/api/admin/contract-templates?id=${encodeURIComponent(templateId)}`, { credentials: 'include', cache: 'no-store' });
    const json = await response.json();
    if (!json?.ok) {
      throw new Error(json?.error || 'Erro ao buscar template.');
    }
    return json.template || null;
  }

  useEffect(() => {
    async function carregar() {
      try {
        const workspaceId = await carregarWorkspaceAtual();
        if (preContratosCache.workspaceId && preContratosCache.workspaceId !== workspaceId) {
          preContratosCache = { workspaceId, updatedAt: 0, items: [], eventos: [], eventTypes: [], contractTemplates: [], adjustmentRequestsByPrecontract: new Map() };
        } else {
          preContratosCache.workspaceId = workspaceId;
        }
        const hasFreshCache =
          (preContratosCache.items || []).length > 0 &&
          Date.now() - Number(preContratosCache.updatedAt || 0) < PRECONTRATOS_CACHE_TTL_MS;

        if (!hasFreshCache) {
          setCarregando(true);
          const [loadedPrecontracts] = await Promise.all([
            carregarPreContratos(),
            carregarEventos(),
            carregarTiposEvento(),
          ]);
          await carregarAdjustmentRequests(loadedPrecontracts);
        } else {
          await carregarTiposEvento();
        }
      } catch (error) {
        console.error('Erro ao carregar pré-contratos:', error);
        showToast?.(`Erro ao carregar pré-contratos: ${error?.message || 'erro desconhecido'}`, 'error');
      } finally {
        setCarregando(false);
      }
    }

    if ((preContratosCache.items || []).length > 0 && preContratosCache.workspaceId) {
      setItems(preContratosCache.items || []);
      setEventos(preContratosCache.eventos || []);
      setEventTypes(preContratosCache.eventTypes || []);
      setEventTypesLoaded((preContratosCache.eventTypes || []).length > 0);
      setEventTypesLoading(false);
      setContractTemplates(preContratosCache.contractTemplates || []);
      setContractTemplatesLoaded((preContratosCache.contractTemplates || []).length > 0);
      setAdjustmentRequestsByPrecontract(
        preContratosCache.adjustmentRequestsByPrecontract || new Map()
      );
      setCarregando(false);
    }

    carregar();
  }, [showToast]);

  async function applyDefaultTemplateByEventType(eventTypeId, nextFormState) {
    if (!eventTypeId) return;
    setAppliedTemplateName('');

    const currentContent = String(nextFormState?.custom_contract_content || '').trim();
    if (currentContent) return;

    const hasExistingSnapshot =
      String(nextFormState?.custom_contract_rich_html || '').trim().length > 0 ||
      String(nextFormState?.custom_contract_content || '').trim().length > 0;
    if (editandoId && hasExistingSnapshot) return;

    const selectedEventType = eventTypes.find((item) => String(item?.id) === String(eventTypeId));
    const defaultTemplateId = selectedEventType?.default_contract_template_id;
    if (!defaultTemplateId) return;

    let template = null;
    try {
      template = await fetchContractTemplateFresh(defaultTemplateId);
    } catch (templateError) {
      if (String(templateError?.message || '').toLowerCase().includes('source_rich_html')) {
        showToast?.('Coluna source_rich_html não existe. Rode a migration.', 'error');
      }
      return;
    }

    if (!template) {
      showToast?.('Template não pertence ao workspace atual ou não existe.', 'error');
      return;
    }

    const resolvedTemplate = resolveContractHtmlSource(template);
    if (!resolvedTemplate.html) return;

    setForm((prev) => ({
      ...prev,
      custom_contract_enabled: false,
      custom_contract_content: '',
      custom_contract_rich_html: '',
      contract_template_id: template.id,
      contract_mode: 'internal',
    }));

    setAppliedTemplateName(
      template.name || `Template #${template.id}`
    );
  }

  function getTemplateDisplayName(template) {
    return template?.name || `Template #${template?.id || ''}`;
  }

  async function applyContractTemplate(templateId) {
    if (!templateId) return;

    let template = null;
    try {
      template = await fetchContractTemplateFresh(templateId);
    } catch (templateError) {
      if (String(templateError?.message || '').toLowerCase().includes('source_rich_html')) {
        showToast?.('Coluna source_rich_html não existe. Rode a migration.', 'error');
      }
      return;
    }

    if (!template?.id) {
      showToast?.('Template não pertence ao workspace atual ou não existe.', 'error');
      return;
    }

    const hasManualContent = String(form.custom_contract_content || '').trim().length > 0;
    if (hasManualContent && String(form.contract_template_id || '') !== String(template.id)) {
      const shouldOverwrite = await confirm?.({
        title: 'Substituir conteúdo personalizado?',
        description: 'Ao trocar o template, o conteúdo atual será substituído pelo novo modelo selecionado.',
        confirmText: 'Substituir conteúdo',
        cancelText: 'Manter conteúdo atual',
      });
      if (!shouldOverwrite) return;
    }

    setForm((prev) => ({
      ...prev,
      contract_template_id: template.id,
      custom_contract_enabled: false,
      custom_contract_content: '',
      custom_contract_rich_html: '',
      contract_mode: 'internal',
    }));

    setContractTemplates((prev) => {
      const others = prev.filter((item) => String(item?.id) !== String(template.id));
      return [...others, template].sort((a, b) => String(a?.name || '').localeCompare(String(b?.name || '')));
    });

    setAppliedTemplateName(getTemplateDisplayName(template));
  }

  function handleFormChange(field, value) {
    const normalizedValue = field === 'event_time' ? normalizeTimeStrict(value) : value;

    if (field === 'event_type_id') {
      const selectedEventType = eventTypes.find((item) => String(item?.id) === String(normalizedValue));
      const selectedLabel =
        selectedEventType?.name ||
        selectedEventType?.label ||
        selectedEventType?.title ||
        '';

      const nextFormState = {
        ...form,
        event_type_id: normalizedValue,
        event_type: selectedLabel,
      };

      setForm((prev) => ({
        ...prev,
        event_type_id: normalizedValue,
        event_type: selectedLabel,
      }));
      void applyDefaultTemplateByEventType(normalizedValue, nextFormState);
      return;
    }

    if (field === 'contract_template_id') {
      void applyContractTemplate(normalizedValue);
      return;
    }

    if (field === 'custom_contract_enabled' && normalizedValue === true) {
      void carregarModelosContrato();
    }

    setForm((prev) => ({
      ...prev,
      [field]: normalizedValue,
    }));
  }

  function resetForm() {
    setEditandoId(null);
    setAdjustmentHighlight({ active: false, message: '' });
    setAppliedTemplateName('');
    setForm(getInitialForm());
  }

  function iniciarEdicao(item, options = {}) {
    setEditandoId(item.id);
    const adjustmentMessage = extractLatestAdjustmentRequest(item.notes);
    setAdjustmentHighlight({
      active: Boolean(options?.highlight),
      message: adjustmentMessage,
    });

    setForm({
      client_name: item.client_name || '',
      client_email: item.client_email || '',
      client_phone: item.client_phone || '',

      event_type: item.event_type || '',
      event_type_id: item.event_type_id || '',
      event_date: item.event_date || '',
      event_time: normalizeTimeStrict(item.event_time || ''),
      duration_min: String(item.duration_min ?? 60),

      location_name: item.location_name || '',
      location_address: item.location_address || '',

      formation: item.formation || '',
      instruments: item.instruments || '',
      reception_formation: item.reception_formation || '',
      reception_instruments: item.reception_instruments || '',

      has_sound: !!item.has_sound,
      reception_hours: String(item.reception_hours ?? 0),
      reception_formation: item.reception_formation || '',
      reception_instruments: item.reception_instruments || '',
      has_transport: !!item.has_transport,

      base_amount: String(item.base_amount ?? ''),
      add_reception: String(item.add_reception ?? ''),
      add_sound: String(item.add_sound ?? ''),
      add_transport: String(item.add_transport ?? ''),
      agreed_amount: String(item.agreed_amount ?? ''),
      signal_amount: String(item.signal_amount ?? ''),
      remaining_amount: String(item.remaining_amount ?? ''),
      payment_method: item.payment_method || '',
      signal_due_date: item.signal_due_date || '',
      balance_due_date: item.balance_due_date || '',
      card_due_date: item.card_due_date || '',
      payment_card: item.payment_card === true,

      notes: item.notes || '',
      status: item.status || 'draft',
      service_specs: item.service_specs ?? null,
      custom_contract_enabled: item.custom_contract_enabled === true,
      custom_contract_content: resolveContractHtmlSource(item).html || '',
      custom_contract_rich_html: item.custom_contract_rich_html || '',
      contract_template_id: item.contract_template_id || '',
      contract_mode: item.contract_mode || '',
    });
    setAppliedTemplateName('');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  useEffect(() => {
    const editParam = searchParams.get('edit') || searchParams.get('id');
    if (!editParam || !items.length) return;

    if (ultimoAutoEditId === editParam) return;

    const item = items.find((entry) => String(entry.id) === String(editParam));
    if (!item) return;

    const shouldHighlight = searchParams.get('highlightAdjustment') === '1';
    iniciarEdicao(item, { highlight: shouldHighlight });
    setUltimoAutoEditId(String(editParam));
  }, [searchParams, items, ultimoAutoEditId]);

  useEffect(() => {
    preContratosCache.items = items;
  }, [items]);

  useEffect(() => {
    preContratosCache.eventos = eventos;
  }, [eventos]);

  useEffect(() => {
    preContratosCache.eventTypes = eventTypes;
  }, [eventTypes]);

  useEffect(() => {
    preContratosCache.contractTemplates = contractTemplates;
  }, [contractTemplates]);

  useEffect(() => {
    if (!form.event_type || form.event_type_id || eventTypes.length === 0) return;

    const matched = eventTypes.find((item) => {
      const label = item?.name || item?.label || item?.title || '';
      return String(label).trim().toLowerCase() === String(form.event_type).trim().toLowerCase();
    });

    if (!matched?.id) return;

    setForm((prev) => ({
      ...prev,
      event_type_id: matched.id,
    }));
  }, [eventTypes, form.event_type, form.event_type_id]);

  useEffect(() => {
    if (!form.contract_template_id) {
      setAppliedTemplateName('');
      return;
    }

    const selectedTemplate = contractTemplates.find(
      (template) => String(template?.id) === String(form.contract_template_id)
    );

    if (!selectedTemplate) return;
    setAppliedTemplateName(getTemplateDisplayName(selectedTemplate));
  }, [form.contract_template_id, contractTemplates]);

  const eventTypeOptions = useMemo(() => {
    const source = Array.isArray(eventTypes) ? eventTypes : [];
    const normalized = source
      .filter((item) => item?.id !== null && item?.id !== undefined)
      .map((item) => ({
        id: String(item.id),
        name: String(item.name || '').trim(),
      }))
      .filter((item) => Boolean(item.name));
    return normalized;
  }, [eventTypes]);

  const selectedTemplate = useMemo(
    () => contractTemplates.find((template) => String(template?.id) === String(form.contract_template_id || '')) || null,
    [contractTemplates, form.contract_template_id]
  );

  const hasCustomContractContent = useMemo(
    () => Boolean(String(form.custom_contract_rich_html || form.custom_contract_content || '').trim()),
    [form.custom_contract_rich_html, form.custom_contract_content]
  );

  function getContractEditableContent() {
    if (hasCustomContractContent) {
      return resolveContractHtmlSource({
        custom_contract_rich_html: form.custom_contract_rich_html,
        custom_contract_content: form.custom_contract_content,
      }).html;
    }

    return resolveContractHtmlSource(selectedTemplate || {}).html;
  }

  async function openContractEditor({ readOnly = false } = {}) {
    // Templates são carregados sob demanda: ao abrir um pré-contrato existente a lista ainda pode
    // estar vazia, e o editor nasceria sem o texto do template aplicado.
    if (!hasCustomContractContent && form.contract_template_id && !selectedTemplate) {
      try {
        await carregarModelosContrato({ force: true });
      } catch (error) {
        showToast?.(error?.message || 'Não foi possível carregar o template do contrato.', 'error');
        return;
      }
    }
    setContractEditorReadOnly(readOnly);
    setContractEditorSeed((prev) => prev + 1);
    setContractEditorOpen(true);
  }

  async function persistContractCustomization(changes, restore = false) {
    if (salvando) return false;
    try {
      setSalvando(true);
      if (editandoId) {
        const response = await fetch('/api/precontracts', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: editandoId, action: 'customize_contract',
            restore_default: restore, payload: changes }),
        });
        const result = await response.json();
        if (!response.ok || !result.ok) throw new Error(result.message || 'Não foi possível salvar a personalização.');
        setItems((prev) => prev.map((item) => String(item.id) === String(editandoId) ? result.data : item));
      }
      setForm((prev) => ({ ...prev, ...changes }));
      setContractEditorOpen(false);
      showToast?.(editandoId
        ? (restore ? 'Modelo padrão restaurado para este pré-contrato.' : 'Personalização salva e validade renovada no mesmo link.')
        : 'Personalização aplicada ao rascunho. Salve o pré-contrato para gerar o link.', 'success');
      return true;
    } catch (error) {
      showToast?.(error.message || 'Não foi possível salvar a personalização.', 'error');
      return false;
    } finally { setSalvando(false); }
  }

  async function handleSaveContractCustomization(payload) {
    const richHtml = String(payload?.rawText || '').trim();
    if (!richHtml) {
      showToast?.('Adicione conteúdo antes de salvar a personalização.', 'warning');
      return false;
    }
    return persistContractCustomization({ custom_contract_enabled: true,
      custom_contract_content: richHtml, custom_contract_rich_html: richHtml, contract_mode: 'internal' });
  }

  async function handleRestoreDefaultTemplate() {
    return persistContractCustomization({ custom_contract_enabled: false,
      custom_contract_content: '', custom_contract_rich_html: '', contract_mode: 'internal' }, true);
  }

  const financeiro = useMemo(() => {
    const base = toNumber(form.base_amount);
    const addReception = toNumber(form.add_reception);
    const addSound = toNumber(form.add_sound);
    const addTransport = toNumber(form.add_transport);

    const addAntesala=anteRoomPrice(form.service_specs);
    const calculado = base + addReception + addSound + addTransport + addAntesala;
    const agreed = form.agreed_amount === '' ? calculado : toNumber(form.agreed_amount);

    const signalAmount = toNumber(form.signal_amount);
    const remainingAmount = Math.max(agreed - signalAmount, 0);

    return {
      base,
      addReception,
      addAntesala,
      addSound,
      addTransport,
      calculado,
      agreed,
      signalAmount,
      remainingAmount,
    };
  }, [form]);

  const conflitos = useMemo(() => {
    if (!form.event_date) return [];

    const dataSelecionada = form.event_date;
    const horaSelecionada = normalizeTimeStrict(form.event_time) || null;

    return eventos.filter((ev) => {
      if (!ev.event_date) return false;
      if (ev.event_date !== dataSelecionada) return false;

      if (!horaSelecionada || !ev.event_time) return true;

      const [h1, m1] = String(horaSelecionada).slice(0, 5).split(':').map(Number);
      const [h2, m2] = normalizeTimeStrict(ev.event_time).split(':').map(Number);

      const minutos1 = h1 * 60 + m1;
      const minutos2 = h2 * 60 + m2;

      return Math.abs(minutos1 - minutos2) <= 180;
    });
  }, [form.event_date, form.event_time, eventos]);

  const eventDateError = useMemo(() => {
    if (!form.event_date) return '';

    const selectedDate = parseDateOnly(form.event_date);
    if (!selectedDate) return 'Selecione uma data futura para o evento';

    const todayStart = getTodayStart();
    if (selectedDate >= todayStart) return '';

    if (editandoId) {
      const existingItem = items.find((entry) => String(entry.id) === String(editandoId));
      const originalDate = parseDateOnly(existingItem?.event_date);
      if (originalDate && originalDate < todayStart && existingItem?.event_date === form.event_date) {
        return '';
      }
    }

    return 'Selecione uma data futura para o evento';
  }, [editandoId, form.event_date, items]);

  function openShareModalFromItem(item) {
    const token = item.public_token;
    if (!token) return;

    const contractLink = item.generated_link || buildContractLink(token);
    const clientPanelLink = buildClientPanelLink(token);
    const message = buildWhatsAppMessage({
      clientName: item.client_name,
      contractLink,
      clientPanelLink,
    });

    setShareData({
      clientName: item.client_name || '',
      clientPhone: item.client_phone || '',
      contractLink,
      clientPanelLink,
      message,
      whatsAppUrl: buildWhatsAppUrl(item.client_phone, message),
    });
    setShareModalOpen(true);
  }

  async function renovarValidade(item) {
    try {
      setSalvando(true);
      const response = await fetch('/api/precontracts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: item.id, action: 'renew_validity' }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.message || 'Não foi possível renovar a validade.');
      setItems(prev => prev.map(row => row.id === item.id ? result.data : row));
      showToast?.('Validade renovada. O cliente já pode usar o mesmo link.', 'success');
    } catch (error) { showToast?.(error.message, 'error'); }
    finally { setSalvando(false); }
  }

  async function salvarPreContrato() {
    if (salvando) return;

    if (!form.event_date) {
      showToast?.('Informe a data do evento.', 'warning');
      return;
    }

    if (form.event_time && !isValidTime(form.event_time)) {
      showToast?.('Informe um horário válido no formato HH:mm.', 'warning');
      return;
    }

    if (eventDateError) {
      showToast?.('Não é possível criar eventos em datas passadas.', 'error');
      return;
    }

    let savedItemForShare = null;

    try {
      setSalvando(true);

      const token = editandoId ? null : generateToken();
      const finalToken = token || undefined;

      const statusBase = form.status || 'draft';
      const statusToSave =
        statusBase === 'signed' || statusBase === 'cancelled'
          ? statusBase
          : 'link_generated';

      const generatedLink = editandoId
        ? null
        : buildContractLink(finalToken);

      devLog('[TIME AUDIT]', {
        flow: 'pre-contrato',
        original: form.event_time,
        normalized: normalizeTimeStrict(form.event_time),
      });

      const payload = {
        client_name: String(form.client_name ?? '').trim() || null,
        client_email: String(form.client_email ?? '').trim() || null,
        client_phone: cleanPhone(form.client_phone) || null,

        event_type: form.event_type || null,
        event_type_id: form.event_type_id || null,
        event_date: form.event_date || null,
        event_time: normalizeTimeStrict(form.event_time) || null,
        duration_min: parseInt(form.duration_min, 10) || 60,

        location_name: String(form.location_name ?? '').trim() || null,
        location_address: String(form.location_address ?? '').trim() || null,

        formation: normalizeFormation(form.formation),
        instruments: String(form.instruments ?? '').trim() || null,

        has_sound: !!form.has_sound,
        reception_hours: parseInt(form.reception_hours, 10) || 0,
        has_transport: !!form.has_transport,
        reception_formation: (parseInt(form.reception_hours, 10) || 0) > 0 ? (String(form.reception_formation ?? '').trim() || '') : '',
        reception_instruments: (parseInt(form.reception_hours, 10) || 0) > 0 ? (String(form.reception_instruments ?? '').trim() || '') : '',

        base_amount: financeiro.base,
        add_reception: financeiro.addReception,
        add_sound: financeiro.addSound,
        add_transport: financeiro.addTransport,
        agreed_amount: financeiro.agreed,
        signal_amount: financeiro.signalAmount,
        remaining_amount: financeiro.remainingAmount,
        payment_method: form.payment_method || null,
        signal_due_date: form.signal_due_date || null,
        balance_due_date: form.balance_due_date || null,
        card_due_date: form.card_due_date || null,
        payment_card: form.payment_card === true,

        notes: String(form.notes ?? '').trim() || null,
        status: statusToSave,
        service_specs: form.service_specs,
        custom_contract_enabled: form.custom_contract_enabled === true,
        custom_contract_content:
          form.custom_contract_enabled && String(form.custom_contract_content || '').trim()
            ? String(form.custom_contract_content).trim()
            : null,
        custom_contract_rich_html:
          form.custom_contract_enabled && String(form.custom_contract_rich_html || '').trim()
            ? String(form.custom_contract_rich_html).trim()
            : null,
        contract_template_id: form.contract_template_id || null,
        contract_mode: form.custom_contract_enabled ? 'internal' : (form.contract_mode || null),
        ...(searchParams.get('guide') === 'precontract' || searchParams.get('onboarding') === 'precontract'
          ? {
              source: 'onboarding_demo',
              is_demo: true,
              metadata: {
                is_onboarding_demo: true,
                onboarding_step: 'precontract',
                location_name: String(form.location_name ?? '').trim() || null,
                location_address: String(form.location_address ?? '').trim() || null,
              },
            }
          : {}),
      };

      let savedItem = null;
      const existingItem = editandoId
        ? items.find((entry) => String(entry.id) === String(editandoId))
        : null;
      const tokenFinal = existingItem?.public_token || finalToken || generateToken();
      const linkFinal = existingItem?.generated_link || generatedLink || buildContractLink(tokenFinal);

      const response = await fetch('/api/precontracts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editandoId || null,
          payload,
          public_token: tokenFinal,
          generated_link: linkFinal,
        }),
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result?.ok) {
        throw new Error(result?.message || 'Não foi possível salvar o pré-contrato.');
      }

      savedItem = sanitizeTimeFields(result?.data || null);
      if (!savedItem?.id) {
        throw new Error('Pré-contrato salvo sem retorno válido do servidor.');
      }

      setItems((prev) => {
        const next = [savedItem, ...prev.filter((entry) => entry.id !== savedItem.id)];
        return next.sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime());
      });
      devLog('[PRECONTRATOS] salvo com sucesso', {
        id: savedItem?.id,
        mode: editandoId ? 'update' : 'insert',
        public_token: savedItem?.public_token || '(vazio)',
      });
      showToast?.('Pré-contrato salvo com sucesso.', 'success');
      savedItemForShare = savedItem;
      resetForm();
    } catch (error) {
      console.error('Erro ao salvar pré-contrato:', error);
      showToast?.(`Erro ao salvar pré-contrato: ${error?.message || 'erro desconhecido'}`, 'error');
    } finally {
      setSalvando(false);
    }

    if (savedItemForShare?.public_token) {
      setTimeout(() => {
        openShareModalFromItem(savedItemForShare);
      }, 0);
    }
  }

  async function confirmarAjusteRealizado() {
    if (!editandoId) return;

    const pending = adjustmentRequestsByPrecontract.get(String(editandoId));
    if (!pending || String(pending.status || '').toLowerCase() !== 'pending') {
      showToast?.('Nenhuma solicitação pendente para este pré-contrato.', 'warning');
      return;
    }

    try {
      setSalvando(true);

      const { error: resolveError } = await supabase
        .from('contract_adjustment_requests')
        .update({
          status: 'resolved',
          resolved_at: new Date().toISOString(),
          resolved_note: 'Ajuste aplicado no pré-contrato pelo admin.',
          updated_at: new Date().toISOString(),
        })
        .eq('id', pending.id);

      if (resolveError) throw resolveError;

      const { error: precontractStatusError } = await supabase
        .from('precontracts')
        .update({
          status: 'link_generated',
        })
        .eq('id', editandoId);

      if (precontractStatusError) throw precontractStatusError;

      setItems((prev) =>
        prev.map((entry) =>
          String(entry.id) === String(editandoId) ? { ...entry, status: 'link_generated' } : entry
        )
      );
      const nextRequestsMap = new Map(adjustmentRequestsByPrecontract);
      nextRequestsMap.set(String(editandoId), {
        ...pending,
        status: 'resolved',
        resolved_at: new Date().toISOString(),
      });
      setAdjustmentRequestsByPrecontract(nextRequestsMap);
      preContratosCache.adjustmentRequestsByPrecontract = nextRequestsMap;

      const shouldCreateNew = await confirm?.({
        title: 'Registrar novo ajuste?',
        description: 'Ajuste confirmado com sucesso. Deseja registrar um novo ajuste agora?',
        confirmText: 'Sim, registrar',
        cancelText: 'Agora não',
      });
      if (shouldCreateNew) {
        handleFormChange('adjustment_request', '');
      }

      console.log('[AUTOMATION][CONTRACT_REVIEW_RELEASED]', {
        precontractId: editandoId,
        adjustmentRequestId: pending.id,
      });
      fetch('/api/automation/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          eventType: 'contract_review_released_client',
          entityId: editandoId,
          // Cada ajuste liberado é uma etapa: notifica 1 vez por liberação (retry/duplo
          // clique não duplicam; uma nova liberação notifica de novo).
          stageKey: `adjustment:${pending.id}`,
        }),
      }).catch((automationError) => {
        console.error('[AUTOMATION][CONTRACT_REVIEW_RELEASED] Falha no disparo automático', {
          precontractId: editandoId,
          error: automationError?.message || 'erro desconhecido',
        });
      });

      showToast?.('Ajuste marcado como resolvido. A assinatura foi liberada novamente.', 'success');
    } catch (error) {
      console.error('Erro ao confirmar ajuste:', error);
      showToast?.(`Não foi possível confirmar o ajuste: ${error?.message || 'erro desconhecido'}`, 'error');
    } finally {
      setSalvando(false);
    }
  }

  async function excluirPreContrato(id) {
    const confirmed = await confirm?.({ title: 'Excluir pré-contrato?', description: 'Esta ação removerá o pré-contrato e não poderá ser desfeita.', confirmText: 'Excluir pré-contrato', cancelText: 'Cancelar', tone: 'destructive' });
    if (!confirmed) return;

    try {
      const { error } = await supabase
        .from('precontracts')
        .delete()
        .eq('id', id);

      if (error) throw error;

      if (editandoId === id) {
        resetForm();
      }

      setItems((prev) => prev.filter((entry) => String(entry.id) !== String(id)));
      showToast?.('Pré-contrato excluído com sucesso.', 'success');
    } catch (error) {
      console.error('Erro ao excluir pré-contrato:', error);
      showToast?.('Erro ao excluir pré-contrato.', 'error');
    }
  }

  async function copiarLink(link, id) {
    try {
      await navigator.clipboard.writeText(link);
      setCopiadoId(id);
      setTimeout(() => setCopiadoId(null), 1800);
    } catch (error) {
      console.error('Erro ao copiar link:', error);
      showToast?.('Não foi possível copiar o link.', 'error');
    }
  }

  async function gerarLinkContrato(item) {
    if (item.status === 'cancelled' || item.signed_contract_status === 'cancelled') {
      showToast?.('Este contrato está cancelado. O envio não pode reativá-lo.', 'error');
      return;
    }
    if (item.public_token) {
      openShareModalFromItem(item);
      return;
    }
    try {
      setGerandoLinkId(item.id);

      const token = item.public_token || generateToken();
      const link = buildContractLink(token);
      devLog('[CONTRACT_TOKEN_FLOW] token gerado para link', {
        precontractId: item.id,
        token_gerado: token,
      });

      const { data, error } = await supabase
        .from('precontracts')
        .update({
          public_token: token,
          generated_link: link,
          status: item.signed_contract_id || item.status === 'signed' ? 'signed' : 'link_generated',
        })
        .eq('id', item.id)
        .select(PRECONTRACT_SELECT_FIELDS)
        .single();

      if (error) throw error;

      setItems((prev) => {
        const current = sanitizeTimeFields({ ...item, ...data });
        return [current, ...prev.filter((entry) => entry.id !== current.id)];
      });
      devLog('[CONTRACT_TOKEN_FLOW] token salvo após gerar link', {
        precontractId: item.id,
        public_token: data?.public_token || token,
        generated_link: data?.generated_link || link,
      });
      showToast?.('Link do contrato gerado com sucesso.', 'success');
      await copiarLink(link, item.id);

      if (data) {
        openShareModalFromItem(data);
      }
    } catch (error) {
      console.error('Erro ao gerar link do contrato:', error);
      showToast?.(`Erro ao gerar link: ${error?.message || 'erro desconhecido'}`, 'error');
    } finally {
      setGerandoLinkId(null);
    }
  }

  const listaFiltrada = useMemo(() => {
    const termo = busca.trim().toLowerCase();

    if (!termo) return items;

    return items.filter((item) =>
      [
        item.client_name,
        item.client_email,
        item.client_phone,
        item.location_name,
        item.formation,
        item.event_type,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(termo))
    );
  }, [items, busca]);

  const editingSigned = items.find((item) => String(item.id) === String(editandoId) && item.signed_contract_id);

  const pendingAdjustment = editandoId
    ? adjustmentRequestsByPrecontract.get(String(editandoId)) || null
    : null;

  if (carregando) {
    return (
      <AdminShell pageTitle="Pré-contratos" activeItem="contratos">
        <Card>
          <LoadingSkeleton />
        </Card>
      </AdminShell>
    );
  }

  return (
    <AdminShell pageTitle="Pré-contratos" activeItem="contratos">
      <div className="space-y-6">
        <Card
          title={editandoId ? 'Editar pré-contrato' : 'Novo pré-contrato'}
          subtitle="Etapa comercial inicial antes do contrato e da criação operacional do evento."
        >
          {editandoId && adjustmentHighlight.message ? (
            <div className="mb-5">
              <AlertCard tone={adjustmentHighlight.active ? 'amber' : 'default'} title="Solicitação de ajuste do cliente">
                {adjustmentHighlight.message}
              </AlertCard>
            </div>
          ) : null}
          {editandoId && pendingAdjustment && String(pendingAdjustment.status || '').toLowerCase() === 'pending' ? (
            <div className="mb-5">
              <AlertCard tone="amber" title="Ajuste pendente (bloqueia assinatura)">
                <p>{pendingAdjustment.request_message}</p>
                <p className="mt-1 text-xs opacity-80">
                  Solicitado em {new Date(pendingAdjustment.created_at).toLocaleString('pt-BR')}
                </p>
              </AlertCard>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="space-y-6 xl:col-span-2">
              <Card title="Cliente">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Input
                    label="Nome de referência (opcional)"
                    value={form.client_name}
                    onChange={(e) => handleFormChange('client_name', e.target.value)}
                    data-guide="client_name"
                    placeholder="Pode deixar em branco e deixar o cliente preencher depois"
                  />

                  <Input
                    label="WhatsApp de referência"
                    value={form.client_phone}
                    onChange={(e) => handleFormChange('client_phone', e.target.value)}
                    data-guide="client_phone"
                  />

                  <Input
                    label="Email de referência"
                    value={form.client_email}
                    onChange={(e) => handleFormChange('client_email', e.target.value)}
                    data-guide="client_email"
                    className="md:col-span-2"
                  />
                </div>
              </Card>

              <Card title="Evento">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <Select
                    label="Tipo de evento"
                    value={form.event_type_id}
                    onChange={(e) => handleFormChange('event_type_id', e.target.value)}
                    data-guide="event_type_id"
                  >
                    <option value="">
                      {eventTypesLoading
                        ? 'Carregando tipos...'
                        : eventTypeOptions.length
                          ? 'Selecione'
                          : 'Sem tipos ativos'}
                    </option>
                    {eventTypeOptions.map((type) => (
                      <option key={type.id} value={type.id}>
                        {type.name}
                      </option>
                    ))}
                  </Select>
                  {!eventTypesLoading && (eventTypesError || (eventTypesLoaded && !eventTypeOptions.length)) ? (
                    <p className="md:col-span-2 -mt-2 text-xs text-amber-700">
                      Não foi possível carregar <code>event_types</code>. Use o campo legado abaixo para não interromper o fluxo.
                    </p>
                  ) : null}
                  {!eventTypesLoading && (eventTypesError || (eventTypesLoaded && !eventTypeOptions.length)) ? (
                    <Input
                      label="Tipo de evento (legado/fallback)"
                      value={form.event_type}
                      onChange={(e) => handleFormChange('event_type', e.target.value)}
                      data-guide="event_type"
                      className="md:col-span-2"
                    />
                  ) : null}
                  {appliedTemplateName ? (
                    <div className="md:col-span-2 -mt-2 flex flex-wrap items-center gap-2">
                      <Badge tone="violet">
                        Template aplicado automaticamente: {appliedTemplateName}
                      </Badge>
                    </div>
                  ) : null}

                  {!Array.isArray(form.service_specs) ? (<Select
                    label="Formação"
                    value={form.formation}
                    onChange={(e) => handleFormChange('formation', e.target.value)}
                    data-guide="formation"
                  >
                    <option value="">Selecione</option>
                    {FORMATIONS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </Select>) : null}

                  <Input
                    label="Data"
                    type="date"
                    value={form.event_date}
                    onChange={(e) => handleFormChange('event_date', e.target.value)}
                    data-guide="event_date"
                    min={todayISO}
                    className={eventDateError ? 'rounded-2xl border border-red-300 p-2' : ''}
                  />
                  {eventDateError ? (
                    <p className="-mt-2 text-xs font-medium text-red-600">
                      Selecione uma data futura para o evento
                    </p>
                  ) : null}

                  <Input
                    label="Hora"
                    type="time"
                    step="60"
                    value={form.event_time}
                    onChange={(e) => handleFormChange('event_time', e.target.value)}
                    data-guide="event_time"
                  />

                  {!Array.isArray(form.service_specs) ? (<Input
                    label="Duração (min)"
                    type="number"
                    min="1"
                    value={form.duration_min}
                    onChange={(e) => handleFormChange('duration_min', e.target.value)}
                    data-guide="duration_min"
                  />) : null}

                  {!Array.isArray(form.service_specs) ? (<Input
                    label="Instrumentos"
                    value={form.instruments}
                    onChange={(e) => handleFormChange('instruments', e.target.value)}
                    data-guide="instruments"
                  />) : null}

                  <Input
                    label="Local"
                    value={form.location_name}
                    onChange={(e) => handleFormChange('location_name', e.target.value)}
                    data-guide="location_name"
                  />

                  <Input
                    label="Endereço"
                    value={form.location_address}
                    onChange={(e) => handleFormChange('location_address', e.target.value)}
                    data-guide="location_address"
                  />
                </div>
              </Card>

              <Card title="Serviços do evento">
                {Array.isArray(form.service_specs) ? <ServiceSpecsEditor value={form.service_specs} onChange={(specs) => setForm(prev => ({ ...prev, service_specs: specs, ...legacyServiceProjection(specs) }))} />
                  : <div className="space-y-3"><p>Defina formação, instrumentos e duração por serviço. Os dados antigos serão aproveitados.</p><button type="button" onClick={() => setForm(prev => ({ ...prev, service_specs: getServiceSpecs(prev) }))} className="rounded-xl border border-violet-300 px-4 py-3 font-semibold text-violet-800">Detalhar serviços contratados</button><button type="button" onClick={()=>setForm(prev=>({...prev,service_specs:[...getServiceSpecs(prev),{id:crypto.randomUUID(),kind:'antesala',label:'Antessala — recepção musical dos convidados',formation:prev.formation||'',roles:String(prev.instruments||'').split(',').map(s=>s.trim()).filter(Boolean),duration_minutes:30,price_amount:null,notes:''}]}))} className="ml-2 rounded-xl border border-violet-300 px-4 py-3 font-semibold text-violet-800">Incluir antessala</button></div>}
              </Card>
              <Card title="Operação">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <label className="flex items-center justify-between rounded-2xl border border-slate-200 p-4">
                    <span className="font-medium text-slate-700">Tem som</span>
                    <input
                      type="checkbox"
                      checked={form.has_sound}
                      onChange={(e) => handleFormChange('has_sound', e.target.checked)}
                      data-guide="add_sound"
                      className="h-5 w-5"
                    />
                  </label>

                  {!Array.isArray(form.service_specs) ? (<Input
                    label="Receptivo (h)"
                    type="number"
                    min="0"
                    max="6"
                    value={form.reception_hours}
                    onChange={(e) => handleFormChange('reception_hours', e.target.value)}
                    data-guide="reception_hours"
                  />) : null}
                  {!Array.isArray(form.service_specs) && Number(form.reception_hours || 0) > 0 ? (
                    <>
                      <Select
                        label="Formação do receptivo"
                        value={form.reception_formation}
                        onChange={(e) => handleFormChange('reception_formation', e.target.value)}
                        data-guide="reception_formation"
                      >
                        <option value="">Selecione</option>
                        {FORMATIONS.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </Select>
                      <Input
                        label="Instrumentos do receptivo"
                        value={form.reception_instruments}
                        onChange={(e) => handleFormChange('reception_instruments', e.target.value)}
                        data-guide="reception_instruments"
                      />
                    </>
                  ) : null}

                  <label className="flex items-center justify-between rounded-2xl border border-slate-200 p-4">
                    <span className="font-medium text-slate-700">Tem transporte</span>
                    <input
                      type="checkbox"
                      checked={form.has_transport}
                      onChange={(e) => handleFormChange('has_transport', e.target.checked)}
                      data-guide="add_transport"
                      className="h-5 w-5"
                    />
                  </label>
                </div>

                {!Array.isArray(form.service_specs) && (parseInt(form.reception_hours, 10) || 0) > 0 ? (
                  <div className="mt-4 rounded-2xl border border-slate-200 p-4">
                    <p className="mb-3 text-sm font-semibold text-slate-700">Detalhes do receptivo</p>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      {!Array.isArray(form.service_specs) ? (<Input
                        label="Receptivo (h)"
                        type="number"
                        min="0"
                        max="6"
                        value={form.reception_hours}
                        onChange={(e) => handleFormChange('reception_hours', e.target.value)}
                        data-guide="reception_hours"
                      />) : null}
                      <Input
                        label="Formação do receptivo"
                        value={form.reception_formation}
                        onChange={(e) => handleFormChange('reception_formation', e.target.value)}
                        data-guide="reception_formation"
                      />
                      <Input
                        label="Instrumentos do receptivo"
                        value={form.reception_instruments}
                        onChange={(e) => handleFormChange('reception_instruments', e.target.value)}
                        data-guide="reception_instruments"
                      />
                    </div>
                  </div>
                ) : null}
              </Card>

              <Card title="Financeiro">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <Input
                    label="Valor base"
                    value={form.base_amount}
                    onChange={(e) => handleFormChange('base_amount', e.target.value)}
                    data-guide="base_amount"
                  />

                  <Input
                    label="Adicional receptivo"
                    value={form.add_reception}
                    onChange={(e) => handleFormChange('add_reception', e.target.value)}
                  />

                  <Input
                    label="Adicional som"
                    value={form.add_sound}
                    onChange={(e) => handleFormChange('add_sound', e.target.value)}
                  />

                  <Input
                    label="Adicional transporte"
                    value={form.add_transport}
                    onChange={(e) => handleFormChange('add_transport', e.target.value)}
                  />

                  {anteRoomService(form.service_specs)&&<div className="rounded-xl bg-violet-50 p-3 text-sm text-violet-900">Adicional antessala: <b>{formatMoney(financeiro.addAntesala)}</b><p className="mt-1 text-xs">O total calculado inclui este valor. Se informar um valor acertado manualmente, confirme que ele já inclui a antessala.</p></div>}
                  <Input
                    label="Valor acertado"
                    value={form.agreed_amount}
                    onChange={(e) => handleFormChange('agreed_amount', e.target.value)}
                    data-guide="agreed_amount"
                    className="xl:col-span-2"
                  />

                  <Select
                    label="Status"
                    value={form.status}
                    onChange={(e) => handleFormChange('status', e.target.value)}
                    className="xl:col-span-2"
                  >
                    {STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>
                        {getStatusLabel(status)}
                      </option>
                    ))}
                  </Select>
                </div>

                <label className="mt-4 block">
                  <span className="mb-2 block text-sm font-medium text-slate-600">
                    Observações
                  </span>
                  <textarea
                    value={form.notes}
                    onChange={(e) => handleFormChange('notes', e.target.value)}
                    className="min-h-[100px] w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-slate-900 outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100"
                  />
                </label>
              </Card>

              <Card
                title="Modelo deste contrato"
                subtitle="Use o template padrão sem atrito e personalize apenas quando necessário."
              >
                <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4 md:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-black uppercase tracking-[0.1em] text-slate-500">Template aplicado</p>
                      <p className="mt-1 text-base font-bold text-slate-900">
                        {appliedTemplateName || selectedTemplate?.name || 'Sem template selecionado'}
                      </p>
                    </div>
                    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
                      hasCustomContractContent
                        ? 'bg-violet-100 text-violet-700'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      {hasCustomContractContent ? 'Modelo personalizado' : 'Usando modelo padrão'}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      variant="soft"
                      onClick={() => {
                        setPreviewItem({
                          id: editandoId || null,
                          ...form,
                        });
                        setPreviewOpen(true);
                      }}
                    >
                      Ver preview
                    </Button>
                    {editingSigned ? (
                      editingSigned.signed_contract_status === 'cancelled'
                        ? <p className="text-sm text-slate-600">Contrato cancelado. A assinatura anterior está preservada.</p>
                        : <ContractRevisionPanel contractId={editingSigned.signed_contract_id} />
                    ) : <Button onClick={() => openContractEditor({ readOnly: false })}>
                      Editar contrato
                    </Button>}
                    <Button
                      variant="ghost"
                      onClick={() => {
                        void carregarModelosContrato();
                        setShowTemplateSelector((prev) => !prev);
                      }}
                    >
                      Trocar template
                    </Button>
                  </div>

                  {showTemplateSelector ? (
                    <Select
                      label="Template de contrato"
                      value={form.contract_template_id || ''}
                      onChange={(e) => handleFormChange('contract_template_id', e.target.value)}
                      className="mt-4"
                    >
                      <option value="">Selecione um template</option>
                      {contractTemplates.map((template) => (
                        <option key={template.id} value={template.id}>
                          {getTemplateDisplayName(template)}
                        </option>
                      ))}
                    </Select>
                  ) : null}
                </div>
              </Card>
            </div>

            <div className="space-y-6">
              <Card title="Resumo financeiro">
                <div className="space-y-3">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Base
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                      {formatMoney(financeiro.base)}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Adicionais
                    </p>
                    <p className="mt-1 text-lg font-bold text-slate-900">
                      {formatMoney(
                        financeiro.addReception + financeiro.addAntesala +
                          financeiro.addSound +
                          financeiro.addTransport
                      )}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-violet-600">
                      Total calculado
                    </p>
                    <p className="mt-1 text-2xl font-bold text-violet-700">
                      {formatMoney(financeiro.calculado)}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600">
                      Valor acertado
                    </p>
                    <p className="mt-1 text-2xl font-bold text-emerald-700">
                      {formatMoney(financeiro.agreed)}
                    </p>
                  </div>
                </div>
              </Card>

              <Card title="Validação de agenda">
                {!form.event_date ? (
                  <AlertCard title="Aguardando data">
                    Informe a data do evento para verificar conflitos.
                  </AlertCard>
                ) : conflitos.length === 0 ? (
                  <AlertCard tone="emerald" title="Agenda livre">
                    Nenhum evento próximo encontrado para a data selecionada.
                  </AlertCard>
                ) : (
                  <div className="space-y-3">
                    <AlertCard tone="amber" title="Atenção">
                      Foram encontrados eventos no mesmo dia ou próximos do horário informado.
                    </AlertCard>

                    {conflitos.map((ev) => (
                      <div
                        key={ev.id}
                        className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3"
                      >
                        <p className="text-sm font-semibold text-amber-900">
                          {ev.client_name || 'Evento sem cliente'}
                        </p>
                        <p className="mt-1 text-sm text-amber-800">
                          {formatDateBR(ev.event_date)} • {ev.event_time ? String(ev.event_time).slice(0, 5) : '--:--'}
                        </p>
                        <p className="mt-1 text-sm text-amber-700">
                          {ev.location_name || 'Local não informado'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </Card>

              <Card title="Ações">
                <div className="flex flex-col gap-3">
                  <Button onClick={salvarPreContrato} disabled={salvando}>
                    {salvando
                      ? 'Salvando...'
                      : editandoId
                      ? 'Atualizar e abrir envio'
                      : 'Salvar e abrir envio'}
                  </Button>

                  {editandoId && (
                    <Button variant="soft" onClick={resetForm}>
                      Cancelar edição
                    </Button>
                  )}

                  {editandoId && pendingAdjustment && String(pendingAdjustment.status || '').toLowerCase() === 'pending' ? (
                    <Button variant="secondary" onClick={confirmarAjusteRealizado} disabled={salvando}>
                      Confirmar ajuste realizado
                    </Button>
                  ) : null}

                  <Button variant="secondary" disabled>
                    O link será aberto automaticamente após salvar
                  </Button>
                </div>
              </Card>
            </div>
          </div>
        </Card>

        <Card title="Pré-contratos cadastrados">
          <Input
            placeholder="Buscar por cliente, email, telefone, local..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="mb-4"
          />

          {listaFiltrada.length === 0 ? (
            <p className="text-slate-500">Nenhum pré-contrato encontrado.</p>
          ) : (
            <div className="space-y-4">
              {listaFiltrada.map((item) => {
                const adjustment = adjustmentRequestsByPrecontract.get(String(item.id)) || null;
                const pending = String(adjustment?.status || '').toLowerCase() === 'pending';
                const usesInternalModel = isInternalContractModel(item);
                const isCancelled = item.status === 'cancelled' || item.signed_contract_status === 'cancelled';
                return (
                <Card
                  key={item.id}
                  title={item.client_name || 'Cliente a confirmar'}
                  subtitle={`${formatDateBR(item.event_date)} • ${item.location_name || 'Local não informado'}`}
                  actions={
                    <div className="flex max-w-full flex-wrap items-center gap-2 overflow-hidden">
                      <div className="min-w-0 max-w-full">
                        <Badge
                          tone={usesInternalModel ? 'violet' : 'default'}
                          className="max-w-full whitespace-normal break-words text-center"
                        >
                          {usesInternalModel ? 'Modelo personalizado' : 'Modelo padrão'}
                        </Badge>
                      </div>
                      <div className="min-w-0 max-w-full">
                        <Badge
                          tone={getStatusTone(item.status)}
                          className="max-w-full whitespace-normal break-words text-center"
                        >
                          {getStatusLabel(item.status)}
                        </Badge>
                      </div>
                    </div>
                  }
                >
                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                    <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Data</p>
                      <p className="mt-1 text-sm font-bold text-slate-800">{formatDateBR(item.event_date)}</p>
                    </div>
                    <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Local</p>
                      <p className="mt-1 text-sm font-bold text-slate-800">{item.location_name || '-'}</p>
                    </div>
                    <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Formação</p>
                      <p className="mt-1 text-sm font-bold text-slate-800">{item.formation || '-'}</p>
                    </div>
                    <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-4 xl:col-span-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Valor acertado</p>
                      <p className="mt-1 text-lg font-black text-emerald-700">{formatMoney(item.agreed_amount)}</p>
                    </div>
                    <div className="rounded-3xl border border-violet-200 bg-violet-50 p-4">
                      <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">Extras</p>
                      <p className="mt-1 text-sm font-semibold text-violet-800">
                        Receptivo: {item.reception_hours ? `${item.reception_hours}h` : 'Não'} • Antesala: {item.has_ante_room ? 'Sim' : 'Não'}
                      </p>
                    </div>

                    {pending ? (
                      <div className="xl:col-span-3">
                        <AlertCard tone="amber" title="Ajuste pendente">
                          {adjustment.request_message}
                        </AlertCard>
                      </div>
                    ) : null}
                  </div>

                  <div className="mt-5 flex flex-wrap gap-3">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setPreviewItem(item);
                        setPreviewOpen(true);
                      }}
                    >
                      Visualizar contrato
                    </Button>
                    {!isCancelled && (item.signed_contract_id ? (
                      <ContractRevisionPanel contractId={item.signed_contract_id} />
                    ) : (
                      <Button variant="soft" onClick={() => iniciarEdicao(item)}>
                        Editar
                      </Button>
                    ))}
                    {isCancelled ? <p className="text-sm text-slate-600">Cancelado. Edição e envio indisponíveis; documentos anteriores preservados.</p> : null}

                    {!isCancelled && !item.signed_contract_id && item.status !== 'signed' && !['archived', 'arquivado', 'canceled'].includes(item.status) && (
                      <Button variant="soft" onClick={() => renovarValidade(item)} disabled={salvando}>
                        Renovar validade
                      </Button>
                    )}
                    {item.expires_at && !item.signed_contract_id && item.status !== 'signed' && (
                      <p className="self-center text-sm text-slate-600">Validade: {new Date(item.expires_at).toLocaleString('pt-BR', { timeZone: 'America/Bahia' })}</p>
                    )}
                    {!isCancelled && <Button
                      variant="secondary"
                      onClick={() => gerarLinkContrato(item)}
                      disabled={gerandoLinkId === item.id}
                    >
                      {gerandoLinkId === item.id ? 'Gerando...' : 'Abrir envio'}
                    </Button>}

                    {!isCancelled && item.generated_link && (
                      <Button
                        variant="soft"
                        onClick={() => copiarLink(item.generated_link, item.id)}
                      >
                        {copiadoId === item.id ? 'Copiado!' : 'Copiar link'}
                      </Button>
                    )}

                    <Button
                      variant="danger"
                      onClick={() => excluirPreContrato(item.id)}
                    >
                      Excluir
                    </Button>
                  </div>
                </Card>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <ShareLinkModal
        open={shareModalOpen}
        onBeforeOpenClientPanel={handleBeforeOpenClientPanel}
        onClose={() => {
          setShareModalOpen(false);
          setShareData(null);
        }}
        data={shareData}
        onToast={(message, type) => showToast?.(message, type)}
      />
      <PreviewContractModal
        open={previewOpen}
        item={previewItem}
        onClose={() => {
          setPreviewOpen(false);
          setPreviewItem(null);
        }}
      />
      <ContractTemplateEditorModal
        key={contractEditorSeed}
        open={contractEditorOpen}
        readOnly={contractEditorReadOnly}
        initialText={getContractEditableContent()}
        templateName={appliedTemplateName || selectedTemplate?.name || ''}
        eventTypeName={form.event_type || ''}
        hasCustomContent={hasCustomContractContent}
        onClose={() => setContractEditorOpen(false)}
        onSave={handleSaveContractCustomization}
        onRestoreDefault={handleRestoreDefaultTemplate}
      />
    </AdminShell>
  );
}
