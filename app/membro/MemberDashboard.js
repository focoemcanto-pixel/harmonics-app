'use client';

import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import dynamic from 'next/dynamic';
import { memberPerfStart, memberPerfEnd, memberPerfMark, shouldShowMemberStartup } from '@/lib/membro/startup-performance.mjs';
import { createRefreshQueue } from '@/lib/membro/realtime-sync.mjs';
import { clearHomeSnapshot, getHomeStorage, isHomeSnapshotAuthorized, makeHomeSnapshot, readHomeSnapshot, writeHomeSnapshot } from '@/lib/membro/home-snapshot.mjs';
import { MEMBER_EVENT_FIELDS } from '@/lib/membro/dashboard-fields.mjs';
import { useMemberRealtime } from '@/lib/membro/use-member-realtime';
import { supabase } from '../../lib/supabase';
import CortejoHome from '../../components/membro/cortejo/CortejoHome';
import CortejoSolicitacoes from '../../components/membro/cortejo/CortejoSolicitacoes';
import CortejoAgenda from '../../components/membro/cortejo/CortejoAgenda';
import CortejoRepertorios from '../../components/membro/cortejo/CortejoRepertorios';
import MembroBottomNav from '../../components/membro/MembroBottomNav';
import MiniPlayerBar from '../../components/membro/MiniPlayerBar';
import MembroPlayerModal from '../../components/membro/MembroPlayerModal';
import MemberStartupShell, { MemberAnimatedStartup } from '../../components/membro/MemberStartupShell';
import { canImportRepertoire } from '@/lib/repertorio/import-permissions.mjs';
import { buildMemberDashboardData } from '../../lib/membro/membro-invites';
import { useAppToast } from '../../components/ui/ToastProvider';
import { useGlobalPlayerControls, motorAtual } from '../../components/player/GlobalPlayerProvider';
import { faixaDoPlayer } from '@/lib/membro/referencia.mjs';


// Load core tabs before revealing the portal; defer only optional overlays.
import MembroPerfilTab from '../../components/membro/MembroPerfilTab';
import AmethystPortal from '../../components/membro/amethyst/AmethystPortal';
import { useAmethystFoto } from '../../components/membro/amethyst/useAmethystFoto';
import AvatarCropEditor from '../../components/membro/AvatarCropEditor';
import { buildWhatsAppUrl, resolveSupportWhatsAppConfig } from '@/lib/whatsapp/support-config';
import { MemberNavigation } from '../../components/membro/MemberLink';
import { nextLiveCandidate, prefetchLive } from '@/lib/membro/live-prefetch.mjs';
import { offlineCandidates, syncOffline, callLive, liveOffline } from '@/lib/membro/live-offline.mjs';
import { estudoDoLive, validaMaterial, KINDS } from '@/lib/membro/estudo.mjs';
import MemberAvailability from '../../components/membro/MemberAvailability';
import { memberAvailabilityEnabled } from '@/lib/contacts/availability-config.mjs';
import { signOutHere } from '@/lib/membro/local-session.mjs';
const MembroEscalaModal = dynamic(() => import('../../components/membro/MembroEscalaModal'), { loading: MemberModalLoading });
const MembroRepertorioResumoModal = dynamic(() => import('../../components/membro/MembroRepertorioResumoModal'), { loading: MemberModalLoading });
const OnboardingTourOverlay = dynamic(() => import('../../components/onboarding/OnboardingTourOverlay'), { loading: () => null });
function MemberModalLoading() {
  return <div role="status" className="fixed inset-x-4 bottom-24 z-[185] mx-auto max-w-sm rounded-xl border border-violet-200/20 bg-[#211831] p-3 text-center text-sm font-semibold text-white shadow-xl">Abrindo…</div>;
}

const DESKTOP_TABS = [
  { key: 'home', label: 'Início', icon: '🏠' },
  { key: 'pendentes', label: 'Solicitações', icon: '📨' },
  { key: 'escalas', label: 'Escalas', icon: '🎼' },
  { key: 'repertorios', label: 'Repertórios', icon: '🎧' },
  { key: 'perfil', label: 'Perfil', icon: '👤' },
];
const REPERTOIRE_CONFIG_SELECT = [
  'id',
  'event_id',
  'status',
  'is_locked',
  'submitted_at',
  'repertoire_pdf_url',
  'has_ante_room',
  'ante_room_style',
  'ante_room_notes',
  'has_reception',
  'reception_duration',
  'reception_genres',
  'reception_artists',
  'reception_notes',
].join(', ');
const REPERTOIRE_ITEMS_SELECT = [
  'id',
  'event_id',
  'item_order',
  'song_name',
  'moment',
  'who_enters',
  'reference_link',
  'reference_video_id',
  'notes',
  'type',
  'label',
  'section',
  'genres',
  'artists',
  'musical_key',
].join(', ');

const MEMBER_PANEL_DEMO_STEPS = [
  {
    key: 'intro',
    selector: '[data-onboarding-tour="member-panel-demo-intro"]',
    title: 'Agora você verá como o músico recebe as informações do evento.',
    description:
      'Este modo guia usa o painel real do membro em preview administrativo, sem disparar convite, WhatsApp ou login real de músico.',
    placement: 'bottom',
  },
  {
    key: 'upcoming-events',
    selector: '[data-onboarding-tour="member-upcoming-events"]',
    title: 'Próximos eventos',
    description:
      'O músico visualiza os eventos em que está escalado e consegue acessar rapidamente os dados operacionais.',
    placement: 'bottom',
  },
  {
    key: 'event-details',
    selector: '[data-onboarding-tour="member-event-details"]',
    title: 'Detalhes do evento',
    description:
      'Data, horário, local e informações de chegada ficam disponíveis para consulta no dia do evento.',
    placement: 'bottom',
  },
  {
    key: 'assigned-role',
    selector: '[data-onboarding-tour="member-assigned-role"]',
    title: 'Escala e função atribuída',
    description:
      'A formação inteligente aparece para o membro com a função prevista na escala demo.',
    placement: 'bottom',
  },
  {
    key: 'attendance-confirmation',
    selector: '[data-onboarding-tour="member-attendance-confirmation"]',
    title: 'Confirmação de presença',
    description:
      'Aqui o músico entende o status de participação. No modo demo nenhum convite real é enviado ou respondido.',
    placement: 'bottom',
  },
  {
    key: 'client-repertoire',
    selector: '[data-onboarding-tour="member-client-repertoire"]',
    title: 'Repertório enviado pelo cliente',
    description:
      'O repertório que o cliente enviou já aparece para os membros escalados.',
    placement: 'bottom',
  },
  {
    key: 'references',
    selector: '[data-onboarding-tour="member-reference-links"]',
    title: 'Referências e links',
    description:
      'Links de YouTube, PDFs e observações ficam agrupados para estudo antes do evento.',
    placement: 'bottom',
  },
];

const CONTRACTS_SELECT = [
  'id',
  'precontract_id',
  'event_id',
  'status',
  'pdf_url',
  'doc_url',
  'signed_at',
].join(', ');

function normalizeStatus(value) {
  return String(value || '').trim().toLowerCase();
}

function isValidEventDate(value) {
  if (!value) return false;
  const parsed = new Date(`${value}T12:00:00`);
  return !Number.isNaN(parsed.getTime());
}

function isActiveSystemEvent(event = {}) {
  const status = normalizeStatus(event?.status);
  if (!status) return true;
  return !['deleted', 'cancelled', 'canceled', 'arquivado', 'archived'].includes(status);
}

function isSignedContract(contract = {}) {
  if (contract?.signed_at) return true;
  const status = normalizeStatus(contract?.status);
  return status === 'signed';
}

function hasRepertoireMaterial(config = {}) {
  const status = String(config?.status || '').trim().toUpperCase();
  const hasPdf = Boolean(String(config?.repertoire_pdf_url || '').trim());
  const hasSubmitMark = Boolean(config?.submitted_at);
  const isLocked = Boolean(config?.is_locked);
  const statusSignalsActive = [
    'ENVIADO',
    'ENVIADO_TRANCADO',
    'FINALIZADO',
    'CONCLUIDO',
    'AGUARDANDO_REVISAO',
    'REABERTO',
    'LIBERADO_PARA_EDICAO',
    'REVISAO_SOLICITADA',
    'REVIEW_REQUESTED',
  ].includes(status);

  return hasPdf || hasSubmitMark || isLocked || statusSignalsActive;
}

function resolveTrackUrl(row) {
  const referenceLink = String(row?.referencia || row?.reference_link || '').trim();
  if (referenceLink) return referenceLink;

  const referenceVideoId = String(row?.reference_video_id || '').trim();
  if (!referenceVideoId) return '';

  return `https://www.youtube.com/watch?v=${referenceVideoId}`;
}

function normalizeBucketKey(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const SECTION_ORDER = {
  antesala: 1,
  cortejo: 2,
  cerimonia: 3,
  saida_dos_noivos: 4,
  receptivo: 5,
  referencia: 6,
};

const MOMENT_ORDER = {
  // Cortejo
  pais_noivo: 10,
  pais_noiva: 20,
  padrinhos: 30,
  daminhas: 40,
  noivo: 50,
  noiva: 60,
  florista: 70,
  celebrante: 80,
  // Cerimônia
  aliancas: 110,
  assinaturas: 120,
  comunhao: 130,
  louvor: 140,
  homilia: 150,
  // Saída
  cumprimento: 210,
  saida: 220,
  // Receptivo
  recepcao: 310,
  jantar: 320,
  festa: 330,
};

function resolveSectionFromItem(row = {}) {
  const section = normalizeBucketKey(row?.section || row?.tipo || row?.type || '');
  const moment = normalizeBucketKey(row?.momento || row?.moment || '');
  const whoEnters = normalizeBucketKey(row?.quemEntra || row?.who_enters || '');
  const label = normalizeBucketKey(row?.label || '');

  const probe = [section, moment, whoEnters, label].filter(Boolean).join(' ');

  if (probe.includes('antesala') || probe.includes('antessala') || probe.includes('ante room')) {
    return 'antesala';
  }

  if (probe.includes('cortejo') || probe.includes('entrada')) {
    return 'cortejo';
  }

  if (probe.includes('cerimonia')) {
    return 'cerimonia';
  }

  if (
    probe.includes('saida dos noivos') ||
    probe.includes('saida') ||
    probe.includes('recessional')
  ) {
    return 'saida_dos_noivos';
  }

  if (probe.includes('receptivo') || probe.includes('recepcao') || probe.includes('coquetel')) {
    return 'receptivo';
  }

  return 'referencia';
}

function toMomentKey(value) {
  const normalized = normalizeBucketKey(value).replace(/[^a-z0-9]+/g, '_');
  return normalized.replace(/^_+|_+$/g, '');
}

function getMomentOrder(row = {}) {
  const candidates = [
    row?.momento,
    row?.moment,
    row?.quemEntra,
    row?.who_enters,
    row?.label,
  ];

  for (const value of candidates) {
    const key = toMomentKey(value);
    if (key && MOMENT_ORDER[key] != null) {
      return MOMENT_ORDER[key];
    }
  }

  return 999;
}

function getDisplayLabel(row = {}, sectionKey) {
  if (sectionKey === 'antesala') return 'ANTESALA';

  const whoEnters = String(row?.quemEntra || row?.who_enters || '').trim();
  const moment = String(row?.momento || row?.moment || '').trim();
  const label = String(row?.label || '').trim();

  if (whoEnters) return whoEnters.toUpperCase();
  if (moment) return moment.toUpperCase();

  if (label) {
    const normalized = normalizeBucketKey(label);
    if (!normalized.startsWith('referencia')) {
      return label.toUpperCase();
    }
  }

  if (sectionKey === 'cortejo') return 'CORTEJO';
  if (sectionKey === 'cerimonia') return 'CERIMÔNIA';
  if (sectionKey === 'saida_dos_noivos') return 'SAÍDA DOS NOIVOS';
  if (sectionKey === 'receptivo') return 'RECEPTIVO';
  return 'REFERÊNCIAS';
}

function getDesktopTabMeta(activeTab) {
  if (activeTab === 'home') {
    return {
      eyebrow: 'Painel do membro',
      title: 'Visão geral',
      subtitle: 'Acompanhe suas confirmações, próximos eventos e repertórios em um só lugar.',
    };
  }

  if (activeTab === 'pendentes') {
    return {
      eyebrow: 'Convites e respostas',
      title: 'Solicitações pendentes',
      subtitle: 'Responda convites rapidamente e mantenha sua agenda atualizada.',
    };
  }

  if (activeTab === 'escalas') {
    return {
      eyebrow: 'Agenda operacional',
      title: 'Minhas escalas',
      subtitle: 'Veja detalhes dos eventos confirmados, mapas, escala e conclusão.',
    };
  }

  if (activeTab === 'repertorios') {
    return {
      eyebrow: 'Conteúdo de estudo',
      title: 'Repertórios',
      subtitle: 'Acesse PDFs, listas e player de apoio para cada evento.',
    };
  }

  return {
    eyebrow: 'Conta e acesso',
    title: 'Perfil',
    subtitle: 'Veja seus dados, métricas rápidas e encerre sua sessão com segurança.',
  };
}

function DesktopNavButton({
  item,
  active,
  badge,
  onClick,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex w-full items-center justify-between rounded-[20px] border px-4 py-3 text-left transition-all ${
        active
          ? 'border-violet-400/30 bg-violet-500/15 text-white shadow-[0_16px_36px_rgba(139,92,246,0.18)]'
          : 'border-white/8 bg-white/[0.03] text-white/72 hover:border-white/12 hover:bg-white/[0.05] hover:text-white'
      }`}
    >
      <div className="flex items-center gap-3">
        <div
          className={`flex h-10 w-10 items-center justify-center rounded-2xl text-[16px] ${
            active
              ? 'bg-white/10'
              : 'bg-black/20 group-hover:bg-white/10'
          }`}
        >
          <span>{item.icon}</span>
        </div>

        <div>
          <div className="text-[14px] font-black tracking-[-0.02em]">
            {item.label}
          </div>
          <div className="mt-0.5 text-[11px] font-semibold text-white/45">
            {item.key === 'home'
              ? 'Resumo do painel'
              : item.key === 'pendentes'
              ? 'Convites aguardando'
              : item.key === 'escalas'
              ? 'Eventos confirmados'
              : item.key === 'repertorios'
              ? 'Materiais e player'
              : 'Conta e métricas'}
          </div>
        </div>
      </div>

      {badge ? (
        <div className="rounded-full border border-violet-300/20 bg-violet-400/10 px-2.5 py-1 text-[11px] font-black text-violet-200">
          {badge}
        </div>
      ) : null}
    </button>
  );
}

function MemberBootScreen({ memberName = '' }) {
  return <MemberAnimatedStartup memberName={memberName} />;
}

// Toda etapa assíncrona do portal termina: sucesso ou erro explícito, nunca carregamento infinito.
const MEMBER_AUTH_TIMEOUT_MS = 20000;
const MEMBER_DATA_TIMEOUT_MS = 25000;

function withTimeout(promise, ms, label) {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`${label}: tempo esgotado`);
      error.code = 'MEMBER_TIMEOUT';
      reject(error);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function MemberBootError({ message, onRetry, onLogout }) {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-[#050814] px-6 text-white">
      <div className="w-full max-w-[420px] rounded-[28px] border border-white/10 bg-white/[0.05] p-6 text-center">
        <p className="text-[11px] font-black uppercase tracking-[0.18em] text-violet-200">Harmonics Member</p>
        <h1 className="mt-4 text-[24px] font-black tracking-[-0.04em]">Não conseguimos abrir seu painel</h1>
        <p className="mt-3 text-[14px] font-semibold leading-6 text-white/60">{message}</p>
        <button type="button" onClick={onRetry} className="mt-6 w-full rounded-2xl bg-violet-600 px-5 py-3.5 text-[14px] font-black text-white">
          Tentar novamente
        </button>
        <button type="button" onClick={onLogout} className="mt-3 w-full rounded-2xl border border-white/15 px-5 py-3 text-[14px] font-bold text-white/80">
          Sair e entrar com outra conta
        </button>
      </div>
    </div>
  );
}

function LoginScreen({ onGoogleLogin, loggingIn, error }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#050814] px-5 py-8 text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(139,92,246,0.45),_transparent_40%),radial-gradient(circle_at_bottom,_rgba(59,130,246,0.18),_transparent_35%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,11,24,0.2)_0%,rgba(5,8,20,0.95)_70%)]" />

      <div className="relative z-10 w-full max-w-md rounded-[36px] border border-white/10 bg-[linear-gradient(180deg,rgba(29,20,58,0.98),rgba(10,14,30,0.98))] p-7 shadow-[0_40px_120px_rgba(0,0,0,0.65)]">
        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border border-violet-300/20 bg-black shadow-[0_0_60px_rgba(139,92,246,0.35)]">
          <span className="font-serif text-[30px] italic tracking-[-0.02em] text-white">
            H
          </span>
        </div>

        <div className="mt-7 text-center">
          <div className="inline-flex rounded-full border border-violet-300/15 bg-violet-400/10 px-3 py-1 text-[11px] font-black uppercase tracking-[0.16em] text-violet-200">
            Harmonics Member
          </div>

          <h1 className="mt-4 text-[36px] font-black tracking-[-0.05em]">
            Acesse seu painel
          </h1>

          <p className="mt-3 text-[15px] leading-7 text-white/60">
            Suas escalas, repertórios e solicitações em um só lugar.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoogleLogin}
          disabled={loggingIn}
          className="mt-8 flex w-full items-center justify-center gap-3 rounded-[22px] bg-white px-5 py-4 text-[16px] font-black text-[#111827] shadow-[0_18px_40px_rgba(255,255,255,0.18)] transition hover:scale-[1.01] active:scale-[0.99] disabled:opacity-60"
        >
          <span className="text-[20px]">G</span>
          {loggingIn ? 'Entrando...' : 'Continuar com Google'}
        </button>

        {loggingIn && (
          <div className="mt-5 text-center text-[13px] text-white/50 animate-pulse">
            Validando acesso...
          </div>
        )}

        {error && (
          <div className="mt-5 rounded-[18px] border border-red-300/15 bg-red-400/10 px-4 py-3 text-[14px] font-semibold text-red-100">
            {error}
          </div>
        )}

        <div className="mt-8 text-center text-[12px] text-white/40">
          Acesso liberado apenas para membros autorizados.
        </div>
      </div>
    </div>
  );
}

function MemberPanelDemoIntro({ demoEventId, demoItem, demoScale }) {
  const repertoireCount = Array.isArray(demoItem?.repertorioItems) ? demoItem.repertorioItems.length : 0;
  const referencesCount = Array.isArray(demoItem?.youtubeUrls) ? demoItem.youtubeUrls.length : 0;

  return (
    <section
      data-onboarding-tour="member-panel-demo-intro"
      className="rounded-[28px] border border-violet-300/20 bg-[linear-gradient(135deg,rgba(124,58,237,0.22),rgba(14,20,39,0.95))] p-5 text-white shadow-[0_22px_70px_rgba(0,0,0,0.28)]"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="max-w-3xl">
          <div className="inline-flex rounded-full border border-violet-200/20 bg-violet-400/10 px-3 py-1 text-[11px] font-black uppercase tracking-[0.16em] text-violet-100">
            Tour do painel do membro
          </div>
          <h2 className="mt-3 text-[28px] font-black tracking-[-0.05em] md:text-[34px]">
            Agora você verá como o músico recebe as informações do evento.
          </h2>
          <p className="mt-3 text-[14px] font-semibold leading-7 text-white/68">
            Esta é uma prévia administrativa do painel real do membro para o evento demo. Ela preserva o evento e não dispara convites, WhatsApp ou respostas reais.
          </p>
        </div>

        <div className="grid min-w-[240px] gap-2 text-[12px] font-black uppercase tracking-[0.1em] text-white/70">
          <div className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
            Evento demo: <span className="text-white">{demoEventId ? 'carregado' : 'não informado'}</span>
          </div>
          <div className="rounded-2xl border border-white/10 bg-black/20 px-4 py-3">
            Função: <span className="text-white">{demoScale?.role || demoItem?.suggestedRoleName || demoItem?.formation || 'escala demo'}</span>
          </div>
        </div>
      </div>

      <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <div data-onboarding-tour="member-upcoming-events" className="rounded-[20px] border border-white/10 bg-white/[0.06] p-4">
          <div className="text-[11px] font-black uppercase tracking-[0.14em] text-violet-100/75">Próximos eventos</div>
          <div className="mt-2 text-[20px] font-black">{demoItem?.clientName || 'Evento demo'}</div>
          <p className="mt-1 text-[13px] leading-6 text-white/60">O evento escalado aparece na agenda do músico.</p>
        </div>

        <div data-onboarding-tour="member-event-details" className="rounded-[20px] border border-white/10 bg-white/[0.06] p-4">
          <div className="text-[11px] font-black uppercase tracking-[0.14em] text-violet-100/75">Detalhes do evento</div>
          <div className="mt-2 text-[15px] font-black">{demoItem?.eventDate || 'Data'} • {demoItem?.eventTime || 'Horário'}</div>
          <p className="mt-1 text-[13px] leading-6 text-white/60">{demoItem?.locationName || 'Local informado no evento demo.'}</p>
        </div>

        <div data-onboarding-tour="member-assigned-role" className="rounded-[20px] border border-white/10 bg-white/[0.06] p-4">
          <div className="text-[11px] font-black uppercase tracking-[0.14em] text-violet-100/75">Escala/função</div>
          <div className="mt-2 text-[20px] font-black">{demoScale?.role || demoItem?.suggestedRoleName || demoItem?.formation || 'Membro escalado'}</div>
          <p className="mt-1 text-[13px] leading-6 text-white/60">Função atribuída pela formação inteligente.</p>
        </div>

        <div data-onboarding-tour="member-attendance-confirmation" className="rounded-[20px] border border-white/10 bg-white/[0.06] p-4">
          <div className="text-[11px] font-black uppercase tracking-[0.14em] text-violet-100/75">Confirmação de presença</div>
          <div className="mt-2 text-[20px] font-black">Confirmado</div>
          <p className="mt-1 text-[13px] leading-6 text-white/60">Preview sem envio de convite real.</p>
        </div>

        <div data-onboarding-tour="member-client-repertoire" className="rounded-[20px] border border-white/10 bg-white/[0.06] p-4">
          <div className="text-[11px] font-black uppercase tracking-[0.14em] text-violet-100/75">Repertório do cliente</div>
          <div className="mt-2 text-[20px] font-black">{repertoireCount} itens</div>
          <p className="mt-1 text-[13px] leading-6 text-white/60">O repertório enviado pelo cliente já aparece para os membros escalados.</p>
        </div>

        <div data-onboarding-tour="member-reference-links" className="rounded-[20px] border border-white/10 bg-white/[0.06] p-4">
          <div className="text-[11px] font-black uppercase tracking-[0.14em] text-violet-100/75">Referências/links</div>
          <div className="mt-2 text-[20px] font-black">{referencesCount} links</div>
          <p className="mt-1 text-[13px] leading-6 text-white/60">Referências musicais e materiais ficam agrupados para estudo.</p>
        </div>
      </div>
    </section>
  );
}

export default function MemberDashboard({ routeActive = true } = {}) {
  const authBootstrappedRef = useRef(false);
  const router = useRouter();
  const navigateMember = useContext(MemberNavigation);
  const searchParams = useSearchParams();
  const guide = String(searchParams?.get('guide') || '').trim().toLowerCase();
  const demoEventId = String(searchParams?.get('eventId') || '').trim();
  const isMemberPanelDemoGuide = guide === 'member-panel-demo';

  const [sessionChecked, setSessionChecked] = useState(false);
  const [member, setMember] = useState(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [error, setError] = useState('');

  const toast = useAppToast();

  const [invites, setInvites] = useState([]);
  const [precontracts, setPrecontracts] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [bootError, setBootError] = useState('');
  // Usuário cuja ficha de membro já foi resolvida nesta aba (evita reprocessar a cada renovação de token).
  const resolvedUserIdRef = useRef(null);
  const authAttemptRef = useRef(0);
  const authInFlightRef = useRef(null);
  const dashboardAbortRef = useRef(null);
  const syncQueueRef = useRef(null);
  if (!syncQueueRef.current) syncQueueRef.current = createRefreshQueue();
  const snapshotIdentityRef = useRef(null);
  const datasetSignatures = useRef(new Map());
  const [homeSnapshot, setHomeSnapshot] = useState(null);
  const pendingHomeDetail = useRef(null);
  const [syncError, setSyncError] = useState('');
  const [globalAgendaLoaded, setGlobalAgendaLoaded] = useState(false);
  const [syncRevision, setSyncRevision] = useState(0);
  function invalidateDashboardSync({ clearPersisted = true } = {}) {
    dashboardAbortRef.current?.abort();
    syncQueueRef.current.invalidate();
    syncQueueRef.current = createRefreshQueue();
    snapshotIdentityRef.current = null;
    datasetSignatures.current.clear();
    pendingHomeDetail.current = null;
    setHomeSnapshot(null);
    if (clearPersisted) {
      clearHomeSnapshot(getHomeStorage());
      try {
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const key = localStorage.key(i);
          if (key?.startsWith('harmonics:member-tab:')) localStorage.removeItem(key);
        }
      } catch {}
    }
    setGlobalAgendaLoaded(false);
    setDashboardWorkspaceId(null);
    setSyncError('');
  }

  const [activeTab, selectTab] = useState('home');
  const [visitedTabs, setVisitedTabs] = useState(() => new Set(['home']));
  const previousTab = useRef('home');
  const restoreTabScroll = useRef(null);
  const tabScroll = useRef(new Map());
  const tabIdentity = useRef(null);
  const setActiveTab = useCallback(tab => {
    if (tab === activeTab) return;
    if (routeActive) tabScroll.current.set(activeTab, window.scrollY);
    selectTab(tab);
    setVisitedTabs(previous => previous.has(tab) ? previous : new Set([...previous, tab]));
  }, [activeTab, routeActive]);
  const [loadingKey, setLoadingKey] = useState('');
  const [agendaFocus, setAgendaFocus] = useState(null);

  const [isPlayerModalOpen, setIsPlayerModalOpen] = useState(false);
  const [isMiniPlayerVisible, setIsMiniPlayerVisible] = useState(false);
  const [playerEventTitle, setPlayerEventTitle] = useState('');

  const {
    state: {
      hasUserUnlockedPlayback,
      isPlaying,
      currentTrackIndex: playerIndex,
      playlist: playerPlaylist,
      currentTrack,
    },
    actions: {
      play,
      pause,
      next,
      prev,
      setTrack,
      replacePlaylist,
      closeSession,
      seek,
    },
  } = useGlobalPlayerControls();
  // relógio do motor real para a barra de progresso do player único (lido só com a tela aberta)
  const amRelogio = useCallback(() => { const r = motorAtual.ref; return { t: r?.getCurrentTime?.() || 0, d: r?.getDuration?.() || 0 }; }, []);

  const [scaleModalOpen, setScaleModalOpen] = useState(false);
  const [scaleModalMounted, setScaleModalMounted] = useState(false);
  const [scaleModalEvent, setScaleModalEvent] = useState(null);
  const [scaleModalMusicians, setScaleModalMusicians] = useState([]);
  const [demoScaleRows, setDemoScaleRows] = useState([]);
  const [dashboardWorkspaceId, setDashboardWorkspaceId] = useState(null);
  const tabKey = !isMemberPanelDemoGuide && resolvedUserIdRef.current && dashboardWorkspaceId
    ? 'harmonics:member-tab:' + resolvedUserIdRef.current + ':' + dashboardWorkspaceId
    : null;
  useLayoutEffect(() => {
    if (tabKey === tabIdentity.current) return;
    tabIdentity.current = tabKey;
    tabScroll.current.clear();
    let tab = 'home';
    try {
      const saved = tabKey && JSON.parse(localStorage.getItem(tabKey));
      if (DESKTOP_TABS.some(item => item.key === saved?.tab)) {
        tab = saved.tab;
        if (Number.isFinite(saved.scroll)) tabScroll.current.set(tab, saved.scroll);
      }
    } catch {}
    restoreTabScroll.current = tab;
    selectTab(tab);
    setVisitedTabs(new Set(['home', tab]));
  }, [tabKey]);

  useLayoutEffect(() => {
    if (!routeActive || loadingData || !tabKey) return;
    if (previousTab.current !== activeTab || restoreTabScroll.current === activeTab) {
      window.scrollTo({ top: tabScroll.current.get(activeTab) || 0, behavior: 'instant' });
      restoreTabScroll.current = null;
    }
    previousTab.current = activeTab;
  }, [activeTab, loadingData, routeActive, tabKey]);

  useEffect(() => {
    if (!routeActive || loadingData || !tabKey) return;
    const save = () => {
      try { localStorage.setItem(tabKey, JSON.stringify({ tab: activeTab, scroll: window.scrollY })); } catch {}
    };
    save();
    document.addEventListener('visibilitychange', save);
    window.addEventListener('pagehide', save);
    return () => {
      document.removeEventListener('visibilitychange', save);
      window.removeEventListener('pagehide', save);
    };
  }, [activeTab, loadingData, routeActive, tabKey]);


  const [repertorioResumoOpen, setRepertorioResumoOpen] = useState(false);
  const [repertoireModalMounted, setRepertoireModalMounted] = useState(false);
  useEffect(() => { if (scaleModalOpen) setScaleModalMounted(true); }, [scaleModalOpen]);
  useEffect(() => { if (repertorioResumoOpen) setRepertoireModalMounted(true); }, [repertorioResumoOpen]);
  const [repertorioResumoItem, setRepertorioResumoItem] = useState(null);
  const [repertoireConfigs, setRepertoireConfigs] = useState([]);
  const [repertoireItems, setRepertoireItems] = useState([]);
 async function resolveMemberFromSession(knownSession = null) {
  const perf = memberPerfStart('auth');
  const attempt = ++authAttemptRef.current;
  const active = () => authAttemptRef.current === attempt;
  try {
    await withTimeout(resolveMemberCore(knownSession, active), MEMBER_AUTH_TIMEOUT_MS, 'Validação do acesso');
  } catch (e) {
    if (!active()) return;
    authAttemptRef.current++;
    authInFlightRef.current = null;
    console.error('Erro ao resolver membro:', e);
    resolvedUserIdRef.current = null;
    setMember(null);
    setError(
      e?.code === 'MEMBER_TIMEOUT'
        ? 'A validação do seu acesso demorou mais que o esperado. Verifique a conexão e tente entrar novamente.'
        : 'Não foi possível validar seu acesso.'
    );
    setSessionChecked(true);
    setLoggingIn(false);
  } finally {
    memberPerfEnd(perf);
  }
 }

 async function resolveMemberCore(knownSession, active) {
  try {
    setError('');

    const {
      data: { session },
      error: sessionError,
    } = knownSession ? { data: { session: knownSession }, error: null } : await supabase.auth.getSession();

    if (!active()) return;
    authInFlightRef.current = session?.user?.id || null;
    if (sessionError) {
      throw sessionError;
    }

    const sessionEmail = String(session?.user?.email || '')
      .trim()
      .toLowerCase();

    if (!sessionEmail) {
      clearHomeSnapshot(getHomeStorage());
      setMember(null);
      return;
    }

    // Independent RLS-protected lookups overlap. Admin precedence is unchanged;
    // the contact result never confers admin rights, and admin need not await it.
    const contactPromise = Promise.resolve(supabase
      .from('contacts')
      .select('id, workspace_id, name, email, phone, tag, is_active, can_view_all_events, can_manage_schedules')
      .eq('email', sessionEmail)
      .maybeSingle()).catch(error => ({ data: null, error }));
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role, id, name')
      .eq('id', session.user.id)
      .maybeSingle();

    if (!active()) return;
    // Se for admin, permitir acesso direto
    if (!profileError && profile?.role === 'admin') {
      setMember({
        id: profile.id,
        name: profile.name || session.user.user_metadata?.name || session.user.email?.split('@')[0] || 'Admin',
        email: sessionEmail,
        phone: '',
        tag: 'admin',
        is_active: true,
        isAdmin: true, // ✅ FLAG para controlar comportamento
      });
      resolvedUserIdRef.current = session.user.id;
      return;
    }

    // ✅ Se não é admin, continuar com validação normal em contacts
    const { data, error: memberError } = await contactPromise;
    if (!active()) return;

    if (memberError) {
      setMember(null);
      setError('Não foi possível validar seu acesso.');
      return;
    }

    if (!data) {
      clearHomeSnapshot(getHomeStorage());
      setMember(null);
      setError('Este e-mail não está autorizado no painel do membro.');
      return;
    }

    if (data.is_active === false) {
      clearHomeSnapshot(getHomeStorage());
      setMember(null);
      setError('Seu acesso está inativo no momento.');
      return;
    }

    let resolvedMember = {
      ...data,
      isAdmin: false,
      canAddCuratedSongs: session.user.id === 'c7f38b9d-60d4-494e-9019-2a416e1442a0' && data.id === '8bb955e4-6f67-487c-9beb-f124ab264d80' && data.workspace_id === 'f36dcd9b-22a9-487a-bf2e-691d17bd6294',
      canViewAllEvents: data.can_view_all_events === true || data.can_manage_schedules === true,
      canManageSchedules: data.can_manage_schedules === true,
      canImportRepertoire: canImportRepertoire({ok:true,userId:session.user.id,email:sessionEmail,workspaceId:data.workspace_id,contact:data,delegatedScheduleManager:data.can_manage_schedules===true && data.can_view_all_events===true}),
    };

    // Server-authoritative delegated agenda probe. This intentionally works for
    // staff and musician/member contacts alike and uses the authenticated session.
    if (!resolvedMember.canViewAllEvents) {
      try {
        const agendaProbe = await fetch('/api/membro/global-dashboard?accessOnly=1', {
          method: 'GET',
          cache: 'no-store',
          headers: resolvedMember.workspace_id
            ? { 'x-workspace-id': String(resolvedMember.workspace_id) }
            : undefined,
        });
        if (agendaProbe.ok) {
          const access = await agendaProbe.json().catch(() => null);
          if (access?.ok && access.userId === session.user.id) resolvedMember = {
            ...resolvedMember,
            canViewAllEvents: true,
          };
        }
      } catch (agendaProbeError) {
        console.warn('[MEMBRO][AGENDA_PERMISSION_PROBE]', agendaProbeError);
      }
    }

    if (!active()) return;
    setMember(resolvedMember);
    resolvedUserIdRef.current = session.user.id;
  } catch (e) {
    if (!active()) return;
    console.error('Erro ao resolver membro:', e);
    setMember(null);
    setError('Não foi possível validar seu acesso.');
  } finally {
    if (active()) {
      authInFlightRef.current = null;
      setSessionChecked(true);
      setLoggingIn(false);
    }
  }
}

  async function loadDashboardData(currentMember, section = 'all') {
    if (!currentMember?.id || !resolvedUserIdRef.current) return;
    const authId = resolvedUserIdRef.current;
    const identity = authId + ':' + currentMember.id + ':' + (currentMember.workspace_id || '') + ':' + (isMemberPanelDemoGuide ? demoEventId : '');
    return syncQueueRef.current.request(async(valid) => {
      let requestFinished = false;
      const active = () => !requestFinished && valid() && resolvedUserIdRef.current === authId;
      if (!active()) return;
      const controller = new AbortController();
      dashboardAbortRef.current = controller;
      const background = snapshotIdentityRef.current === identity;
      if (!background) { setLoadingData(true); setBootError(''); setError(''); }
      const perf = memberPerfStart(background ? 'refresh' : 'dashboard');
      let changed = false;
      const commit = (key, value, setter) => {
        const rows = Array.isArray(value) ? value : [];
        const signature = JSON.stringify(rows);
        if (signature === datasetSignatures.current.get(key)) return;
        datasetSignatures.current.set(key, signature);
        setter(rows);
        changed = true;
      };
      let accessDowngraded = false;
      let restoredHome = null;
      let restorePersonalHome;
      const discardHome = () => {
        restoredHome = null;
        pendingHomeDetail.current = null;
        setHomeSnapshot(null);
        clearHomeSnapshot(getHomeStorage());
      };
      const onAccessDowngrade = () => {
        accessDowngraded = true;
        if (!active()) return;
        discardHome();
        datasetSignatures.current.clear();
        snapshotIdentityRef.current = null;
        setGlobalAgendaLoaded(false); setLoadingData(true);
        setDemoScaleRows([]); setInvites([]); setPrecontracts([]); setContracts([]);
        setRepertoireConfigs([]); setRepertoireItems([]);
        setScaleModalOpen(false); setRepertorioResumoOpen(false);
      };
      try {
        if (!background && !isMemberPanelDemoGuide) {
          const globalAgenda = Boolean(currentMember.isAdmin || currentMember.canViewAllEvents);
          const scope = { userId: authId, memberId: currentMember.id, globalAgenda };
          const cached = readHomeSnapshot(getHomeStorage(), scope);
          const restore = (workspaceId, eventIds) => {
            if (!active() || accessDowngraded) return;
            if (workspaceId !== cached.workspaceId || !isHomeSnapshotAuthorized(cached, eventIds)) {
              discardHome();
              return;
            }
            restoredHome = cached;
            setHomeSnapshot(cached);
          };
          if (cached && !globalAgenda) {
            restorePersonalHome = invites => {
              const eventIds = invites.filter(invite => {
                const event = Array.isArray(invite.events) ? invite.events[0] : invite.events;
                return invite.status === 'confirmed' && event?.workspace_id === currentMember.workspace_id;
              }).map(invite => invite.event_id);
              restore(currentMember.workspace_id, eventIds);
            };
          } else if (cached) {
            void fetch('/api/membro/global-dashboard?section=home-access', {
              cache: 'no-store',
              signal: controller.signal,
              headers: currentMember.workspace_id ? { 'x-workspace-id': currentMember.workspace_id } : undefined,
            }).then(async response => {
              if (!response.ok) {
                if (active() && [401, 403].includes(response.status)) discardHome();
                return;
              }
              const access = await response.json();
              if (access.ok && access.userId === authId) restore(access.workspaceId, access.eventIds);
            }).catch(() => {});
          }
        }
        if (background && section === 'repertoire' && globalAgendaLoaded) {
          const params = new URLSearchParams({ section });
          const response = await withTimeout(fetch('/api/membro/global-dashboard?' + params, {
            cache: 'no-store', signal: controller.signal,
            headers: { 'x-workspace-id': dashboardWorkspaceId },
          }), MEMBER_DATA_TIMEOUT_MS, 'Atualização do repertório');
          if (!active()) return;
          if (response.ok) {
            const payload = await withTimeout(response.json(), MEMBER_DATA_TIMEOUT_MS, 'Leitura do repertório');
            if (!active()) return;
            if (payload.ok && payload.userId === authId && payload.workspaceId === dashboardWorkspaceId) {
              commit('repertoireConfigs', payload.repertoireConfigs, setRepertoireConfigs);
              commit('repertoireItems', payload.repertoireItems, setRepertoireItems);
              if (changed) setSyncRevision(value => value + 1);
              setSyncError('');
              return;
            }
            onAccessDowngrade();
          } else if ([401, 403].includes(response.status)) {
            onAccessDowngrade();
          } else {
            throw Error('Repertórios temporariamente indisponíveis.');
          }
        }
        const payload = await withTimeout(
          loadDashboardDataCore(currentMember, onAccessDowngrade, () => background || Boolean(restoredHome), { authId, background, signal: controller.signal, restorePersonalHome }),
          MEMBER_DATA_TIMEOUT_MS,
          'Carregamento do painel',
        );
        if (!active()) return;
        if (restoredHome && restoredHome.workspaceId !== payload.workspaceId) discardHome();
        restoredHome = null;
        setHomeSnapshot(null);
        // Commit all datasets together only after the original authorized read succeeds.
        setDashboardWorkspaceId(payload.workspaceId || null);
        setGlobalAgendaLoaded(payload.globalAgenda === true);
        commit('scales', payload.scales, setDemoScaleRows);
        commit('invites', payload.invites, setInvites);
        commit('precontracts', payload.precontracts, setPrecontracts);
        commit('contracts', payload.contracts, setContracts);
        commit('repertoireConfigs', payload.repertoireConfigs, setRepertoireConfigs);
        commit('repertoireItems', payload.repertoireItems, setRepertoireItems);
        snapshotIdentityRef.current = identity;
        setSyncError('');
        if (changed) setSyncRevision(value => value + 1);
      } catch (e) {
        if (!active()) return;
        const message = e?.code === 'MEMBER_TIMEOUT' ? 'A sincronização demorou mais que o esperado.' : e?.message || 'Não foi possível atualizar o painel.';
        pendingHomeDetail.current = null;
        if ((background || restoredHome) && !e.authorization && !accessDowngraded) {
          setSyncError('Não foi possível atualizar os dados agora.');
        } else {
          // Explicit access denial must not retain privileged data.
          discardHome();
          datasetSignatures.current.clear();
          snapshotIdentityRef.current = null;
          setGlobalAgendaLoaded(false);
          setDemoScaleRows([]); setInvites([]); setPrecontracts([]); setContracts([]);
          setRepertoireConfigs([]); setRepertoireItems([]);
          setScaleModalOpen(false); setRepertorioResumoOpen(false);
          if (e.authorization) {
            closeSession();
            setPlayerEventTitle('');
            setIsPlayerModalOpen(false);
            setIsMiniPlayerVisible(false);
          }
          setBootError(message);
        }
      } finally {
        if (active()) setLoadingData(Boolean(restoredHome));
        requestFinished = true;
        controller.abort();
        if (dashboardAbortRef.current === controller) dashboardAbortRef.current = null;
        memberPerfEnd(perf);
      }
    }, section);
  }

  async function loadDashboardDataCore(currentMember, onAccessDowngrade, hasVisibleAgenda, { authId, background, signal, restorePersonalHome }) {
      let accessDowngraded = false;

      // Agenda global: admin e membros explicitamente autorizados usam endpoint server-side.
      // Isso mantém a leitura isolada por workspace sem conceder papel de administrador ao contato.
      if (currentMember.isAdmin || currentMember.canViewAllEvents) {
        const params = new URLSearchParams({ compact: '1' });
        if (isMemberPanelDemoGuide && demoEventId) params.set('eventId', demoEventId);
        const suffix = params.toString() ? '?' + params.toString() : '';
        const response = await fetch('/api/membro/global-dashboard' + suffix, {
          method: 'GET',
          cache: 'no-store',
          signal,
          headers: currentMember.workspace_id
            ? { 'x-workspace-id': String(currentMember.workspace_id) }
            : undefined,
        });
        const payload = await response.json().catch(() => ({}));

        if (response.ok && payload?.ok) {
          if (payload.userId !== authId) {
            const error = Error('Sua sessão mudou. Entre novamente.');
            error.authorization = true;
            throw error;
          }
          if (background && dashboardWorkspaceId !== payload.workspaceId) onAccessDowngrade();
          console.info('[MEMBER_PANEL][GLOBAL_AGENDA_API]', {
            memberId: currentMember.id,
            isAdmin: Boolean(currentMember.isAdmin),
            delegated: Boolean(currentMember.canViewAllEvents && !currentMember.isAdmin),
            workspaceId: payload.workspaceId || null,
            events: Array.isArray(payload.invites) ? payload.invites.length : 0,
          });

          return { ...payload, globalAgenda: true };
        }

        console.warn('[MEMBER_PANEL][GLOBAL_AGENDA_FALLBACK]', {
          memberId: currentMember.id,
          workspaceId: currentMember.workspace_id || null,
          status: response.status,
          error: payload?.error || 'Agenda global indisponível',
        });
        if (response.status === 401) {
          const e = Error('Sua sessão expirou. Entre novamente.'); e.authorization = true; throw e;
        }
        if (hasVisibleAgenda() && response.status !== 403) throw Error('Agenda global temporariamente indisponível.');
        accessDowngraded = response.status === 403;
        if (accessDowngraded) onAccessDowngrade?.();
      }
      const contactCheck = background && !currentMember.isAdmin
        ? supabase.from('contacts').select('id, is_active')
          .eq('id', currentMember.id).eq('workspace_id', currentMember.workspace_id)
          .eq('email', currentMember.email).abortSignal(signal).maybeSingle()
        : null;
      // ✅ SE NÃO FOR ADMIN: Código original do membro (com filtro .eq('contact_id', currentMember.id))
     const [
  invitesResp,
  precontractsResp,
  contractsResp,
  repertoireConfigsResp,
  repertoireItemsResp,
  contact,
] = await Promise.all([
  supabase
    .from('invites')
    .select(`
      id,
      event_id,
      contact_id,
      suggested_role_name,
      message,
      status,
      sent_at,
      responded_at,
      created_at,
      events (${MEMBER_EVENT_FIELDS})
    `)
    .eq('contact_id', currentMember.id)
    .neq('status', 'removed')
    .order('created_at', { ascending: false }).abortSignal(signal)
    .then(response => {
      if (!response.error && Array.isArray(response.data)) restorePersonalHome?.(response.data);
      return response;
    }),

        supabase
          .from('precontracts')
          .select('id, event_id, public_token, service_specs, formation, instruments, duration_min, reception_formation, reception_instruments, reception_hours, has_sound, has_transport').abortSignal(signal),

        supabase
        .from('contracts')
        .select(CONTRACTS_SELECT).abortSignal(signal),

        supabase
          .from('repertoire_config')
          .select(REPERTOIRE_CONFIG_SELECT).abortSignal(signal),

        supabase
          .from('repertoire_items')
          .select(REPERTOIRE_ITEMS_SELECT)
          .order('item_order', { ascending: true }).abortSignal(signal),
        contactCheck,
      ]);

      if (contact) {
        if (contact.error && !['401', '403', '42501', 'PGRST301'].includes(String(contact.error.code || contact.status))) {
          throw contact.error;
        }
        if (!contact.data || contact.data.is_active === false) {
          const error = Error('Seu acesso está inativo no momento.');
          error.authorization = true;
          throw error;
        }
      }

      if (invitesResp.error) { const e = Error(invitesResp.error.message || 'Falha de sincronização.'); e.authorization = accessDowngraded || ['401','403','42501','PGRST301'].includes(String(invitesResp.error.code || invitesResp.status)); throw e; }
      if (precontractsResp.error) { const e = Error(precontractsResp.error.message || 'Falha de sincronização.'); e.authorization = accessDowngraded || ['401','403','42501','PGRST301'].includes(String(precontractsResp.error.code || precontractsResp.status)); throw e; }
      if (contractsResp.error) { const e = Error(contractsResp.error.message || 'Falha de sincronização.'); e.authorization = accessDowngraded || ['401','403','42501','PGRST301'].includes(String(contractsResp.error.code || contractsResp.status)); throw e; }
      if (repertoireConfigsResp.error) { const e = Error(repertoireConfigsResp.error.message || 'Falha de sincronização.'); e.authorization = accessDowngraded || ['401','403','42501','PGRST301'].includes(String(repertoireConfigsResp.error.code || repertoireConfigsResp.status)); throw e; }
      if (repertoireItemsResp.error) { const e = Error(repertoireItemsResp.error.message || 'Falha de sincronização.'); e.authorization = accessDowngraded || ['401','403','42501','PGRST301'].includes(String(repertoireItemsResp.error.code || repertoireItemsResp.status)); throw e; }

      console.log('[MEMBRO_PANEL][RAW_QUERY_RESULT]', {
        mode: 'member',
        invites: invitesResp.data?.length || 0,
        precontracts: precontractsResp.data?.length || 0,
        contracts: contractsResp.data?.length || 0,
        repertoireConfigs: repertoireConfigsResp.data?.length || 0,
        repertoireItems: repertoireItemsResp.data?.length || 0,
      });

      return {
        workspaceId: currentMember.workspace_id || null, globalAgenda: false,
        scales: [], invites: invitesResp.data, precontracts: precontractsResp.data,
        contracts: contractsResp.data, repertoireConfigs: repertoireConfigsResp.data,
        repertoireItems: repertoireItemsResp.data,
      };
  }

  useEffect(() => {
    let mounted = true;

    async function bootstrapAuth() {
      const attempt = authAttemptRef.current;
      try {
        setError('');

        // Retorno do Google com erro (consentimento negado, callback interrompido etc.).
        const oauthError = searchParams?.get('error_description') || searchParams?.get('error');
        if (oauthError) {
          setError(`Não foi possível concluir o login com Google (${String(oauthError).slice(0, 120)}). Tente novamente.`);
        }

        const {
          data: { session },
          error: sessionError,
        } = await withTimeout(supabase.auth.getSession(), MEMBER_AUTH_TIMEOUT_MS, 'Sessão');

        if (sessionError) {
          throw sessionError;
        }

        if (!mounted || attempt !== authAttemptRef.current) return;

        if (session?.user?.email) {
          await resolveMemberFromSession(session);
        } else {
          clearHomeSnapshot(getHomeStorage());
          setSessionChecked(true);
          setLoggingIn(false);
        }
      } catch (e) {
        console.error('Erro no bootstrap de auth:', e);
        if (mounted && attempt === authAttemptRef.current) {
          setError('Não foi possível concluir o login. Tente entrar novamente.');
          setSessionChecked(true);
          setLoggingIn(false);
        }
      } finally {
        authBootstrappedRef.current = true;
      }
    }

    memberPerfMark('bootstrap');
    bootstrapAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted || (_event === 'INITIAL_SESSION' && !authBootstrappedRef.current)) return;

      if (session?.user?.email) {
        // Renovação de token / foco na aba do mesmo usuário: nada a refazer.
        if (resolvedUserIdRef.current === session.user.id || authInFlightRef.current === session.user.id) return;
        const previousUserId = resolvedUserIdRef.current || authInFlightRef.current;
        authAttemptRef.current++;
        authInFlightRef.current = session.user.id;
        const attempt = authAttemptRef.current;
        invalidateDashboardSync({ clearPersisted: Boolean(previousUserId) });
        closeSession();
        setPlayerEventTitle('');
        setIsPlayerModalOpen(false);
        setIsMiniPlayerVisible(false);
        resolvedUserIdRef.current = null;
        setMember(null); setLoadingData(true);
        setInvites([]); setPrecontracts([]); setContracts([]);
        setRepertoireConfigs([]); setRepertoireItems([]);
        setRepertorioResumoOpen(false); setRepertorioResumoItem(null);
        setDemoScaleRows([]);
        setScaleModalOpen(false);
        setScaleModalEvent(null);
        setScaleModalMusicians([]);
        // Nunca aguardar chamadas do Supabase dentro deste callback: o lock de auth ainda está
        // preso e getSession()/consultas ficariam esperando para sempre (painel carregando sem fim).
        setTimeout(() => {
          if (mounted && attempt === authAttemptRef.current) resolveMemberFromSession(session);
        }, 0);
        return;
      }

      authAttemptRef.current++;
      authInFlightRef.current = null;
      invalidateDashboardSync();
      closeSession();
      setPlayerEventTitle('');
      setIsPlayerModalOpen(false);
      setIsMiniPlayerVisible(false);
      resolvedUserIdRef.current = null;
      setMember(null);
      setDemoScaleRows([]);
      setScaleModalOpen(false);
      setScaleModalEvent(null);
      setScaleModalMusicians([]);
      setInvites([]);
      setPrecontracts([]);
      setContracts([]);
      setRepertoireConfigs([]);
      setRepertoireItems([]);
      setSessionChecked(true);
      setLoggingIn(false);
    });

    return () => {
      mounted = false;
      authAttemptRef.current++;
      authInFlightRef.current = null;
      dashboardAbortRef.current?.abort();
      syncQueueRef.current.invalidate();
      subscription?.unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    if (!member?.id) return;
    loadDashboardData(member);
  }, [member]);

  const realtimeStatus = useMemberRealtime({
    supabase,
    workspaceId: dashboardWorkspaceId,
    contactId: member?.isAdmin ? null : member?.id,
    globalAgenda: globalAgendaLoaded,
    realtime: process.env.NEXT_PUBLIC_MEMBER_REALTIME_ENABLED === '1',
    enabled: Boolean(sessionChecked && member?.id && !loadingData && !bootError && !isMemberPanelDemoGuide),
    userId: resolvedUserIdRef.current,
    onRefresh: section => loadDashboardData(member, section),
  });

  useEffect(() => {
    if (!homeSnapshot && loadingData) return;
    if (!member?.id || bootError || isMemberPanelDemoGuide) return;
    memberPerfMark('content');
  }, [homeSnapshot, member?.id, loadingData, bootError, isMemberPanelDemoGuide]);

  useEffect(() => {
    if (sessionChecked && member?.id) memberPerfMark('shell');
  }, [sessionChecked, member?.id]);
  useEffect(() => {
    if (sessionChecked && member?.id && !loadingData && !bootError && !error) memberPerfMark('ready');
  }, [sessionChecked, member?.id, loadingData, bootError, error]);

  const dashboard = useMemo(() => {
    return buildMemberDashboardData({
      invites,
      contracts,
      precontracts,
      repertoireConfigs,
      repertoireItems,
    });
  }, [invites, contracts, precontracts, repertoireConfigs, repertoireItems]);

  const { confirmados, pendentes, recusados, proximosConfirmados, resumo } = useMemo(() => ({
    confirmados: Array.isArray(dashboard?.confirmados) ? dashboard.confirmados : [],
    pendentes: Array.isArray(dashboard?.pendentes) ? dashboard.pendentes : [],
    recusados: Array.isArray(dashboard?.recusados) ? dashboard.recusados : [],
    proximosConfirmados: Array.isArray(dashboard?.proximosConfirmados)
      ? dashboard.proximosConfirmados
      : [],
    resumo: dashboard?.resumo || {
      pendentes: 0,
      confirmados: 0,
      repertorios: 0,
    },
  }), [dashboard]);

  const agendaItems = useMemo(() => {
    if (!(member?.isAdmin || member?.canViewAllEvents)) return confirmados;

    const byEventId = new Map();
    [...confirmados, ...pendentes, ...recusados].forEach((item) => {
      const key = String(item?.eventId || item?.id || '').trim();
      if (!key) return;
      const previous = byEventId.get(key);
      if (!previous || item?.isPersonalInvite === true) byEventId.set(key, item);
    });

    return Array.from(byEventId.values());
  }, [member?.isAdmin, member?.canViewAllEvents, confirmados, pendentes, recusados]);

  const repertorios = useMemo(() => {
    return confirmados.filter(
      (row) =>
        row?.repertorioPdfUrl ||
        row?.repertoireConfig?.submitted_at ||
        row?.repertoireConfig?.is_locked ||
        ['ENVIADO', 'ENVIADO_TRANCADO', 'FINALIZADO', 'CONCLUIDO', 'AGUARDANDO_REVISAO', 'REABERTO', 'LIBERADO_PARA_EDICAO', 'REVISAO_SOLICITADA', 'REVIEW_REQUESTED'].includes(
          String(row?.repertoireConfig?.status || '').trim().toUpperCase()
        ) ||
        (Array.isArray(row?.youtubeUrls) && row.youtubeUrls.length > 0) ||
        (Array.isArray(row?.repertorioItems) && row.repertorioItems.length > 0)
    );
  }, [confirmados]);

  useEffect(() => {
    if (!sessionChecked || !member?.id || loadingData || bootError || isMemberPanelDemoGuide ||
        !snapshotIdentityRef.current || !dashboardWorkspaceId) return;
    if (Boolean(member.isAdmin || member.canViewAllEvents) !== globalAgendaLoaded) return;
    writeHomeSnapshot(getHomeStorage(), {
      userId: resolvedUserIdRef.current,
      memberId: member.id,
      workspaceId: dashboardWorkspaceId,
      globalAgenda: globalAgendaLoaded,
      home: makeHomeSnapshot({ agendaItems, repertorios, scaleRows: demoScaleRows, member, resumo }),
    });
  }, [sessionChecked, member, loadingData, bootError, isMemberPanelDemoGuide, dashboardWorkspaceId,
    globalAgendaLoaded, agendaItems, repertorios, demoScaleRows, resumo]);

  const handleOpenScale = useCallback(item => {
    const eventId = String(item?.eventId || '');
    if (!eventId) return;
    setScaleModalEvent(item);
    // Agenda global already contains hydrated, workspace-scoped rows.
    setScaleModalMusicians(demoScaleRows.filter(row => String(row.event_id) === eventId));
    setScaleModalOpen(true);
  }, [demoScaleRows]);

  // ---- Portal do Membro 2.0 · Cortejo Amethyst: dados reais (já autorizados pelo servidor) e ações reais
  const [amBloqueios, setAmBloqueios] = useState([]);
  // tom salvo pela central de estudo (mesma rota do repertório): vale na tela até a próxima leitura do servidor
  const [amTons, setAmTons] = useState({});
  // Quem monta escala: a montagem (código e estilos do Admin 2.0) é baixada no tempo ocioso, e a primeira abertura já é instantânea.
  const podeMontar = Boolean(member?.isAdmin || member?.canManageSchedules || member?.can_manage_schedules);
  useEffect(() => {
    if (!podeMontar || typeof window === 'undefined') return undefined;
    const pre = () => { void import('../../components/membro/amethyst/MontagemEscalaMembro').catch(() => {}); };
    const id = 'requestIdleCallback' in window ? window.requestIdleCallback(pre, { timeout: 8000 }) : window.setTimeout(pre, 4000);
    return () => { if ('cancelIdleCallback' in window) window.cancelIdleCallback(id); else window.clearTimeout(id); };
  }, [podeMontar]);
  const [amDisponibilidade, setAmDisponibilidade] = useState(false);
  const amWorkspaceId = member?.workspace_id || member?.workspaceId || dashboardWorkspaceId || '';
  const loadAmBloqueios = useCallback(async () => {
    if (!memberAvailabilityEnabled() || !amWorkspaceId || isMemberPanelDemoGuide) return;
    try {
      const { data } = await supabase.auth.getSession(); const token = data?.session?.access_token; if (!token) return;
      const res = await fetch('/api/membro/availability?workspace=' + encodeURIComponent(amWorkspaceId), { cache: 'no-store', headers: { Authorization: 'Bearer ' + token } });
      if (!res.ok) return; const result = await res.json().catch(() => ({}));
      setAmBloqueios((result.blocks || []).map((b) => [b.start_date, b.end_date !== b.start_date ? b.end_date : '']));
    } catch { /* sem rede: mantém a última lista */ }
  }, [amWorkspaceId, isMemberPanelDemoGuide]);
  useEffect(() => { void loadAmBloqueios(); }, [loadAmBloqueios]);
  // trajes dos eventos que o membro pode ver; renova a cada 45 min porque o endereço das imagens vale 1 h
  const [amTrajes, setAmTrajes] = useState([]);
  useEffect(() => {
    if (!member?.id || !amWorkspaceId || isMemberPanelDemoGuide || !supabase) return undefined;
    let vivo = true, lidoEm = 0;
    const ler = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - lidoEm < 5 * 60 * 1000) return; lidoEm = Date.now();
      try {
        const { data } = await supabase.auth.getSession(); const token = data?.session?.access_token; if (!token) { lidoEm = 0; return; }
        const res = await fetch('/api/membro/outfits?workspace=' + encodeURIComponent(amWorkspaceId), { cache: 'no-store', headers: { Authorization: 'Bearer ' + token } });
        const r = res.ok ? await res.json() : null; if (vivo && Array.isArray(r?.outfits)) setAmTrajes((antes) => (JSON.stringify(antes) === JSON.stringify(r.outfits) ? antes : r.outfits)); else if (!r) lidoEm = 0;
      } catch { lidoEm = 0; /* sem rede: mantém os últimos */ }
    };
    // traje salvo no Admin chega sozinho: ao voltar ao app (após 5 min) e a cada 10 min com o app aberto
    void ler(); const iv = setInterval(ler, 10 * 60 * 1000); document.addEventListener('visibilitychange', ler);
    return () => { vivo = false; clearInterval(iv); document.removeEventListener('visibilitychange', ler); setAmTrajes([]); };
  }, [member?.id, amWorkspaceId, isMemberPanelDemoGuide]);
  const amDados = useMemo(() => {
    const snap = loadingData && homeSnapshot ? homeSnapshot.home : null;
    return {
      member: member ? { ...member, workspace_id: amWorkspaceId } : null,
      agendaItems: snap?.agendaItems ?? agendaItems, repertorios: snap?.repertorios ?? repertorios,
      pendentes, recusados, scaleRows: demoScaleRows, bloqueios: amBloqueios, trajes: amTrajes, tons: amTons,
      // suporte: mesma regra do Perfil atual (só o workspace Foco em Canto)
      suporte: amWorkspaceId === 'f36dcd9b-22a9-487a-bf2e-691d17bd6294' && resolveSupportWhatsAppConfig()?.phone ? buildWhatsAppUrl(resolveSupportWhatsAppConfig().phone, 'Olá! Sou ' + (member?.name || 'membro da Harmonics') + '. Preciso de ajuda com meu perfil.') : '',
    };
  }, [member, amWorkspaceId, loadingData, homeSnapshot, agendaItems, repertorios, pendentes, recusados, demoScaleRows, amBloqueios, amTrajes, amTons]);
  // Pré-leitura do Live do próximo evento do membro (só memória, mesma conta; leitura pura): a entrada quente abre o palco direto.
  const amLerLive = useCallback((eventId) => prefetchLive({ eventId, getSession: async () => (supabase ? (await supabase.auth.getSession()).data.session : null) }), []);
  const amLiveAlvo = useMemo(() => nextLiveCandidate(agendaItems, new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(new Date())), [agendaItems]);
  useEffect(() => {
    if (!routeActive || !member?.id || !amLiveAlvo) return undefined;
    const ler = () => { if (document.visibilityState === 'visible') void amLerLive(amLiveAlvo); };
    const t = setTimeout(ler, 2500); const iv = setInterval(ler, 4 * 60 * 1000); document.addEventListener('visibilitychange', ler);
    return () => { clearTimeout(t); clearInterval(iv); document.removeEventListener('visibilitychange', ler); };
  }, [routeActive, member?.id, amLiveAlvo, amLerLive]);
  // Live sem internet: com o portal aberto e em silêncio, guarda os próximos eventos do membro e envia o que ficou pendente.
  const amOfflineIds = useMemo(() => offlineCandidates(agendaItems, new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(new Date())).join(','), [agendaItems]);
  useEffect(() => {
    if (!routeActive || !member?.id || loadingData || isMemberPanelDemoGuide || !supabase) return undefined;
    let vivo = true; let ocupado = false;
    const guardar = async () => {
      if (!vivo || ocupado || document.visibilityState !== 'visible' || navigator.onLine === false) return;
      ocupado = true;
      try {
        const sessao = async () => (await supabase.auth.getSession()).data.session;
        const userId = (await sessao())?.user?.id; if (!vivo || !userId || userId !== resolvedUserIdRef.current) return;
        await syncOffline({ userId, eventIds: amOfflineIds ? amOfflineIds.split(',') : [], today: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bahia' }).format(new Date()), getSession: sessao, active: () => vivo && resolvedUserIdRef.current === userId });
        // A página do membro (sem dados de ninguém) e os arquivos em uso, para o app abrir sem rede.
        const arquivos = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => u.startsWith(location.origin + '/_next/static/'));
        navigator.serviceWorker?.controller?.postMessage({ guardarMembro: [...new Set(arquivos)] });
      } catch { /* o portal com rede não depende disso */ } finally { ocupado = false; }
    };
    const t = setTimeout(guardar, 6000); const iv = setInterval(guardar, 10 * 60 * 1000);
    document.addEventListener('visibilitychange', guardar); window.addEventListener('online', guardar);
    return () => { vivo = false; clearTimeout(t); clearInterval(iv); document.removeEventListener('visibilitychange', guardar); window.removeEventListener('online', guardar); };
  }, [routeActive, member?.id, loadingData, isMemberPanelDemoGuide, amOfflineIds]);
  const amAcoesRef = useRef({});
  useLayoutEffect(() => { amAcoesRef.current = {
    responder: (item, acao, onResult) => { void updateInviteStatus(item, acao === 'accept' ? 'confirmed' : 'declined', { onResult }); },
    rota: (item) => openMaps(item),
    // Live pela navegação interna do portal (pushState): o painel continua montado e não há carga de rota nem tela de abertura.
    // router.push fazia o Next recarregar a rota e mostrar "Preparando…" a cada entrada. Se este Live ainda não foi pré-lido,
    // espera a leitura por até 1,2 s para o palco já abrir pronto; passou disso, entra assim mesmo.
    live: (item) => {
      const href = '/membro/live/' + encodeURIComponent(item.eventId); if (!navigateMember) { router.push(href); return; }
      let foi = false; const vai = () => { if (foi) return; foi = true; navigateMember(href); };
      const t = setTimeout(vai, 1200); void amLerLive(item.eventId).finally(() => { clearTimeout(t); vai(); });
    },
    gerirEscala: (item) => handleOpenScale({ ...item, amMontagem: true }),
    equipe: async (item) => {
      const eventId = String(item.eventId); const guarda = (rows) => setDemoScaleRows((old) => [...old.filter((row) => String(row.event_id) !== eventId), ...rows]);
      const controle = new AbortController(); const prazo = setTimeout(() => controle.abort(), 8000);
      try {
        const r = await fetch('/api/membro/escala/by-client?fotos=1&eventId=' + encodeURIComponent(eventId), { cache: 'no-store', signal: controle.signal, headers: amWorkspaceId ? { 'x-workspace-id': String(amWorkspaceId) } : undefined });
        const j = await r.json().catch(() => null);
        if (!r.ok || !j?.ok || j.event?.id !== eventId || !Array.isArray(j.musicians)) { if ([401, 403, 404].includes(r.status)) guarda([]); throw Object.assign(new Error(j?.error || 'Não foi possível confirmar a escala.'), { status: r.status }); }
        guarda(j.musicians); return j.musicians;
      } finally { clearTimeout(prazo); }
    },
    player: (item) => openRepertoire(item, { autoplay: false, source: 'amethyst_repertorio' }),
    pdf: (item) => openPdf(item),
    referencia: (item, rowId, liga) => { if (liga) openRepertoire(item, { autoplay: true, startItemId: rowId, openModal: false, source: 'amethyst_referencia' }); else pause(); },
    fechaReferencia: () => handleClosePlayerSession(),
    sair: () => { void handleLogout(); },
    sessao: async () => (supabase && !isMemberPanelDemoGuide ? (await supabase.auth.getSession()).data.session : null),
    disponibilidade: () => setAmDisponibilidade(document.getElementById('app')?.dataset.tema || 'escuro'),
    playerAcao: (k, i) => {
      if (k === 'toca') handleTogglePlaying(); else if (k === 'prox') handleNextTrack(); else if (k === 'ant') handlePrevTrack();
      else if (k === 'faixa') setTrack(Number(i) || 0, { reason: 'manual_select' }); else if (k === 'min') handleMinimizePlayer();
      else if (k === 'abre') { setIsPlayerModalOpen(true); setIsMiniPlayerVisible(false); } else if (k === 'fecha') handleClosePlayerSession();
      else if (k === 'seek') seek(Number(i) || 0);
    },
    // ---- Central de estudo: o mesmo acervo e a mesma autorização do Harmonics Live (nada duplicado)
    // Lê pela rota do Live; sem conexão, usa a cópia cifrada do Live deste aparelho (mesma conta, validade de 48 h).
    estudo: async (eventId) => {
      const sessao = supabase ? (await supabase.auth.getSession()).data.session : null; const uid = sessao?.user?.id || '';
      const getSession = async () => (supabase ? (await supabase.auth.getSession()).data.session : null);
      try {
        const j = await callLive({ eventId, getSession, userId: uid });
        if (uid) void liveOffline.save(uid, eventId, j, (Date.parse(j.serverNow) || Date.now()) - Date.now());
        return estudoDoLive(j);
      } catch (e) {
        if (e?.denied) return { erro: 'Letras e cifras ficam disponíveis para quem está confirmado na escala deste evento.' };
        const pack = uid ? await liveOffline.read(uid, eventId) : null;
        if (pack?.json) return { ...estudoDoLive(pack.json), offline: true };
        return { erro: 'Sem conexão agora. As letras aparecem quando a internet voltar.' };
      }
    },
    estudoSalva: async (eventId, itemId, tipo, texto) => { const invalido = validaMaterial(tipo, texto); if (invalido) return { erro: invalido }; const sessao = supabase ? (await supabase.auth.getSession()).data.session : null; try { const j = await callLive({ eventId, body: { action: 'material', trackId: itemId, kind: KINDS[tipo], text: texto }, getSession: async () => sessao, userId: sessao?.user?.id || '' }); return estudoDoLive(j); } catch (e) { return { erro: e?.status === 403 ? 'Só quem conduz o Live pode editar letras e cifras.' : e?.status ? (e.message || 'Não foi possível salvar.') : 'Sem conexão: o rascunho fica aberto; salve quando a internet voltar.', rede: !e?.status }; } },
    tom: async (itemId, tom) => {
      const sessao = supabase ? (await supabase.auth.getSession()).data.session : null;
      try {
        const r = await fetch('/api/membro/repertoire-key', { method: 'PATCH', cache: 'no-store', headers: { 'Content-Type': 'application/json', ...(sessao?.access_token ? { Authorization: 'Bearer ' + sessao.access_token } : {}) }, body: JSON.stringify({ itemId, musicalKey: tom }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) return { erro: j.error || 'Não foi possível salvar o tom.' };
        setAmTons((t) => ({ ...t, [String(itemId)]: j.musicalKey || '—' })); return { ok: true, tom: j.musicalKey || '' };
      } catch { return { erro: 'Sem conexão: o tom não foi salvo.' }; }
    },
    fotoEscolhe: (file) => amFoto.escolhe(file),
    fotoRemove: () => amFoto.remove(),
  }; });
  // foto de perfil e player: o portal desenha, o app real faz (mesmas rotas e o mesmo motor de vídeo)
  const amSessao = useCallback(async () => (supabase ? (await supabase.auth.getSession()).data.session : null), []);
  const amFoto = useAmethystFoto({ workspaceId: amWorkspaceId, getSession: amSessao, ativo: !isMemberPanelDemoGuide && routeActive && !!member?.id });
  const amExtra = useMemo(() => ({
    player: {
      aberto: !!(routeActive && isPlayerModalOpen && playerPlaylist.length), mini: !!(currentTrack && !isPlayerModalOpen && (isMiniPlayerVisible || currentTrack.liveEventId || isPlaying)),
      titulo: playerEventTitle || currentTrack?.eventTitle || '', i: playerIndex, tocando: !!isPlaying, video: !hasUserUnlockedPlayback,
      faixas: playerPlaylist.map((t) => faixaDoPlayer(t || {})),
    },
    foto: amFoto.estado,
  }), [routeActive, isPlayerModalOpen, playerPlaylist, currentTrack, isMiniPlayerVisible, isPlaying, playerEventTitle, playerIndex, hasUserUnlockedPlayback, amFoto.estado]);
  // player único (o mesmo do Live): estado do motor real + as mesmas ações
  const amPlayer = useMemo(() => ({ estado: amExtra.player, acao: (k, i) => amAcoesRef.current.playerAcao?.(k, i), relogio: amRelogio }), [amExtra.player, amRelogio]);
  // faixa sem YouTube (Instagram, link): o motor de vídeo para; quem toca é o quadro oficial do provedor
  const faixaSemYoutube = !!currentTrack && faixaDoPlayer(currentTrack).prov !== 'youtube';
  useEffect(() => { if (faixaSemYoutube && isPlaying) pause(); }, [faixaSemYoutube, isPlaying, pause]);
  // objeto estável: o portal lê sempre a versão mais nova das funções
  const amAcoes = useMemo(() => new Proxy({}, { get: (_, k) => amAcoesRef.current[k] }), []);

  useEffect(() => {
    if (activeTab !== 'home') pendingHomeDetail.current = null;
    if (loadingData || !pendingHomeDetail.current) return;
    const { eventId, kind } = pendingHomeDetail.current;
    pendingHomeDetail.current = null;
    const item = agendaItems.find(row => row.eventId === eventId);
    if (!item) { toast.info('Este evento não está mais disponível na sua agenda.'); return; }
    if (kind === 'scale') handleOpenScale(item);
    else handleOpenRepertoireSummary(item);
  }, [activeTab, loadingData, agendaItems, handleOpenScale, toast]);

  function openHomeDetail(item, kind) {
    if (!item) { setActiveTab('repertorios'); return; }
    if (loadingData) {
      if (syncError) void loadDashboardData(member);
      pendingHomeDetail.current = { eventId: item.eventId, kind };
      toast.info('Abrindo assim que os detalhes estiverem disponíveis.');
      return;
    }
    if (kind === 'scale') handleOpenScale(item);
    else handleOpenRepertoireSummary(item);
  }

  // Open only an event already authorized and loaded for this member.
  const studyLinkHandled = useRef('');
  const [studyRedirectId,setStudyRedirectId] = useState('');
  const studyEventId = searchParams.get('repertoireEventId') || studyRedirectId;
  useEffect(() => {
    try { setStudyRedirectId(window.sessionStorage.getItem('harmonics:study-repertoire') || ''); } catch {}
  }, []);
  useEffect(() => {
    if (!member?.id || loadingData || bootError || !studyEventId || isMemberPanelDemoGuide) return;
    const key = `${member.id}:${studyEventId}`;
    if (studyLinkHandled.current === key) return;
    studyLinkHandled.current = key;
    try { window.sessionStorage.removeItem('harmonics:study-repertoire'); } catch {}
    const match = [...confirmados, ...pendentes].find(row => String(row?.eventId || '') === studyEventId && ['FINALIZADO','ENVIADO','CONCLUIDO','ENVIADO_TRANCADO'].includes(String(row?.repertoireConfig?.status || '').toUpperCase()));
    if (!match) { toast.info('Repertório ainda não disponível para este acesso.'); return; }
    setActiveTab('escalas');
    setRepertorioResumoItem(match);
    setRepertorioResumoOpen(true);
  }, [member?.id, loadingData, bootError, studyEventId, isMemberPanelDemoGuide, confirmados, pendentes]);

  const demoDashboardItem = useMemo(() => {
    if (!demoEventId) return proximosConfirmados[0] || confirmados[0] || repertorios[0] || null;
    return (
      confirmados.find((item) => String(item?.eventId || '').trim() === demoEventId) ||
      proximosConfirmados.find((item) => String(item?.eventId || '').trim() === demoEventId) ||
      repertorios.find((item) => String(item?.eventId || '').trim() === demoEventId) ||
      null
    );
  }, [confirmados, demoEventId, proximosConfirmados, repertorios]);

  const demoScaleRow = useMemo(() => {
    if (!demoEventId) return demoScaleRows[0] || null;
    return demoScaleRows.find((row) => String(row?.event_id || '').trim() === demoEventId) || demoScaleRows[0] || null;
  }, [demoEventId, demoScaleRows]);

  async function finishMemberPanelDemoTour() {
    const targetEventId = demoEventId || demoDashboardItem?.eventId || '';
    try {
      await fetch('/api/onboarding/flow-status', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guide: 'member-panel-demo',
          flowState: { member_panel_tour_completed: true },
        }),
      });
    } catch (error) {
      console.warn('[MEMBER_PANEL_DEMO][MARK_ERROR]', error?.message || error);
    }

    const params = new URLSearchParams({ guide: 'automation-overview' });
    if (targetEventId) params.set('eventId', targetEventId);
    router.push(`/automacoes?${params.toString()}`);
  }


  useEffect(() => {
    console.log('[MEMBRO_PANEL][EVENTS_MONTH_RESULT]', {
      memberId: member?.id || null,
      isAdmin: Boolean(member?.isAdmin),
      currentMonth: new Date().toISOString().slice(0, 7),
      confirmados: confirmados.length,
      pendentes: pendentes.length,
      proximosConfirmados: proximosConfirmados.length,
    });
  }, [member?.id, member?.isAdmin, confirmados.length, pendentes.length, proximosConfirmados.length]);

  useEffect(() => {
    console.log('[MEMBRO_PANEL][REPERTOIRES_RESULT]', {
      memberId: member?.id || null,
      isAdmin: Boolean(member?.isAdmin),
      repertoriosAtivos: repertorios.length,
      confirmadosComMaterial: repertorios.filter((item) => item?.inviteStatus === 'confirmed').length,
    });
  }, [member?.id, member?.isAdmin, repertorios]);

  useEffect(() => {
    console.log('[MEMBRO_PANEL][COUNTS_RESULT]', {
      memberId: member?.id || null,
      isAdmin: Boolean(member?.isAdmin),
      pendentes: resumo?.pendentes || 0,
      confirmados: resumo?.confirmados || 0,
      repertorios: resumo?.repertorios || 0,
      proximosConfirmados: proximosConfirmados.length,
      concluidos: confirmados.filter((item) => item?.isDone).length,
    });
  }, [member?.id, member?.isAdmin, resumo, confirmados, proximosConfirmados.length]);

  const desktopMeta = getDesktopTabMeta(activeTab);

  async function handleGoogleLogin() {
    try {
      setLoggingIn(true);
      setError('');

      if (studyEventId) { try { window.sessionStorage.setItem('harmonics:study-repertoire',studyEventId); } catch {} }
      const redirectTo =
        typeof window !== 'undefined'
          ? `${window.location.origin}/membro`
          : undefined;

      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            access_type: 'offline',
            prompt: 'select_account',
          },
        },
      });

      if (authError) throw authError;
    } catch (e) {
      console.error('Erro no login Google:', e);
      setError(e?.message || 'Falha ao entrar com Google.');
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    authAttemptRef.current++;
    authInFlightRef.current = null;
    invalidateDashboardSync();
    resolvedUserIdRef.current = null;
    try {
      // Só esta sessão: sair do portal do membro não derruba o acesso administrativo em outros aparelhos.
      // Apaga o que o Live guardou antes de falar com o servidor; sem rede, a sessão guardada também sai daqui
      // e a casca recarrega do zero (fica em cache), para nada da conta seguir na memória.
      if (!await signOutHere(supabase.auth, { scope: 'local' })) window.location.replace('/membro');
    } catch (e) {
      console.error('Erro ao sair:', e);
    } finally {
      resolvedUserIdRef.current = null;
      setBootError('');
      setMember(null);
      setDemoScaleRows([]);
      setScaleModalOpen(false);
      setScaleModalEvent(null);
      setScaleModalMusicians([]);
      setInvites([]);
      setPrecontracts([]);
      setContracts([]);
      setPlayerEventTitle('');
      setIsPlayerModalOpen(false);
      setIsMiniPlayerVisible(false);
      closeSession();
      setScaleModalOpen(false);
      setScaleModalEvent(null);
      setScaleModalMusicians([]);
      setRepertorioResumoOpen(false);
      setRepertorioResumoItem(null);
      setActiveTab('home');
      setRepertoireConfigs([]);
      setRepertoireItems([]);
    }
  }

  // opts.onResult (portal Amethyst): o resultado aparece no aviso do próprio artefato, no lugar do toast do app
  async function updateInviteStatus(item, nextStatus, opts = {}) {
    const key = `${item.id}:${nextStatus === 'confirmed' ? 'accept' : 'decline'}`;

    try {
      setLoadingKey(key);
      setError('');

      const {
        data: { session },
      } = await supabase.auth.getSession();

      const action = nextStatus === 'confirmed' ? 'accept' : 'decline';
      const response = await fetch(`/api/member/invites/${item.id}/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : {}),
        },
        body: JSON.stringify({ action }),
      });

      const result = await response.json().catch(() => ({}));

      if (!response.ok || !result?.ok) {
        throw new Error(result?.error || 'Não foi possível responder o convite.');
      }

      await loadDashboardData(member);

      if (opts.onResult) opts.onResult(true, nextStatus === 'confirmed' ? 'Convite aceito com sucesso.' : 'Convite recusado com sucesso.');
      else if (nextStatus === 'confirmed') {
        toast.success('Convite aceito com sucesso.');
        setAgendaFocus(item.eventId || null);
        setActiveTab('escalas');
      } else {
        toast.info('Convite recusado com sucesso.');
      }
    } catch (e) {
      console.error('Erro ao responder convite:', e);
      setError(e?.message || 'Não foi possível responder o convite.');
      if (opts.onResult) opts.onResult(false, e?.message || 'Não foi possível responder o convite.');
      else toast.error(e?.message || 'Não foi possível responder o convite.');
    } finally {
      setLoadingKey('');
    }
  }

  function buildPlaylistFromRow(item) {
    if (!Array.isArray(item?.repertorioItems)) return [];

    // Usa exatamente a sequência que já chega no repertório do membro.
    return item.repertorioItems
      .map((row, originalIndex) => ({ row, originalIndex }))
      .filter(({ row }) => Boolean(resolveTrackUrl(row)))
      .map(({ row, originalIndex }, index) => {
        const sectionKey = resolveSectionFromItem(row);
        return {
          itemId: row?.id || null,
          title: row?.musica || row?.song_name || `Faixa ${index + 1}`,
          subtitle: getDisplayLabel(row, sectionKey),
          notes: row?.observacao || row?.notes || '',
          videoId: String(row?.reference_video_id || '').trim(),
          url: resolveTrackUrl(row),
          order: row?.item_order ?? row?.ordem ?? originalIndex + 1,
          sectionKey,
        };
      });
  }

  function openRepertoire(item, options = {}) {
    if (!item) return;

    const playlist = buildPlaylistFromRow(item);
    if (!playlist.length) {
      toast.info('Este repertório não possui faixas com referência de áudio.');
      return;
    }

    let startIndex = Number.isFinite(options.startIndex) ? Number(options.startIndex) : 0;
    if (options.startItemId) {
      const byId = playlist.findIndex((track) => String(track?.itemId || '') === String(options.startItemId));
      if (byId >= 0) startIndex = byId;
    } else if (options.startOrder != null) {
      const byOrder = playlist.findIndex((track) => Number(track?.order) === Number(options.startOrder));
      if (byOrder >= 0) startIndex = byOrder;
    }

    startIndex = Math.max(0, Math.min(startIndex, playlist.length - 1));
    const shouldAutoplay = options.autoplay === true;
    replacePlaylist(playlist, { autoplay: shouldAutoplay, startIndex });
    setPlayerEventTitle(item?.clientName || 'Repertório');
    setIsPlayerModalOpen(options.openModal !== false);
    setIsMiniPlayerVisible(false);
  }

  function handleMinimizePlayer() {
    console.log('[PLAYER_MOBILE][CLOSE_MODAL_TO_MINI]', {
      isPlaying,
      currentTrackIndex: playerIndex,
      currentTrack: currentTrack?.title || '',
    });
    console.log('[PLAYER][CLOSE_TO_MINI]', {
      from: 'modal',
      to: 'minibar',
      isPlaying,
      currentTrackIndex: playerIndex,
      currentTrack: currentTrack?.title || '',
    });
    console.log('[AUDIO_PLAYER][MINIMIZE]', {
      isPlaying,
      currentTrack: currentTrack?.title || '',
      currentTrackIndex: playerIndex,
    });
    setIsPlayerModalOpen(false);
    setIsMiniPlayerVisible(true);
  }

  function handleClosePlayerSession() {
    console.log('[PLAYER_MOBILE][CLOSE_MINIBAR_STOP]', {
      isPlaying,
      currentTrackIndex: playerIndex,
      currentTrack: currentTrack?.title || '',
    });
    console.log('[MEMBRO_PLAYER][CLOSE_CLICK]', {
      isPlaying,
      currentTrack: currentTrack?.title || '',
      currentTrackIndex: playerIndex,
    });
    setIsPlayerModalOpen(false);
    setIsMiniPlayerVisible(false);
    setPlayerEventTitle('');
    closeSession();
  }

  function openPdf(item, preview = false) {
    if (typeof window === 'undefined' || !item?.repertorioPdfUrl) return;
    try {
      const url = new URL(item.repertorioPdfUrl, window.location.origin);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('URL inválida');
      if (preview) {
        window.open(url.href, '_blank', 'noopener,noreferrer');
        return;
      }
      if ((url.origin === window.location.origin || url.origin === 'https://app.bandaharmonics.com') &&
          /^\/api\/cliente\/repertorio\/pdf\/[A-Za-z0-9_-]+$/.test(url.pathname)) {
        url.searchParams.set('download', '1');
        const link = document.createElement('a');
        link.href = url.pathname + url.search;
        document.body.appendChild(link);
        link.click();
        link.remove();
        return;
      }
      // Older stored links: browser can save a same-origin or CORS-enabled PDF.
      void (async () => {
        try {
          const response = await fetch(url.href);
          if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) throw new Error('PDF indisponível');
          const blobUrl = URL.createObjectURL(await response.blob());
          const link = document.createElement('a');
          link.href = blobUrl;
          const name = String(item?.clientName || 'Evento').replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, ' ').trim().slice(0, 90) || 'Evento';
          const dateParts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(item?.eventDate || ''));
          const date = dateParts ? [dateParts[3], dateParts[2], dateParts[1]].join('.') : '';
          link.download = ['Repertório', name, date].filter(Boolean).join(' - ') + '.pdf';
          document.body.appendChild(link);
          link.click();
          link.remove();
          setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
        } catch { toast.error('Não foi possível baixar este PDF. Use Visualizar PDF ou tente novamente.'); }
      })();
    } catch { toast.error('Link do PDF indisponível.'); }
  }

  function openMaps(item) {
    const locationName = String(item?.locationName || '').trim();
    if (!locationName || typeof window === 'undefined') return;
    const query = encodeURIComponent(locationName);
    window.open(
      `https://www.google.com/maps/search/?api=1&query=${query}`,
      '_blank',
      'noopener,noreferrer'
    );
  }

  function handleOpenRepertoireSummary(item) {
    if (!item) return;
    setRepertorioResumoItem(item);
    setRepertorioResumoOpen(true);
  }

  function handlePrevTrack() {
    console.log('[PLAYER_MOBILE][PREV_CLICK]', { isPlaying, currentTrackIndex: playerIndex });
    console.log('[PLAYER][PREV_CLICK]', { isPlaying, currentTrackIndex: playerIndex });
    prev({ reason: 'manual_prev' });
    console.log('[MEMBRO_PLAYER][TRACK_CHANGE]', {
      action: 'prev',
      wasPlaying: isPlaying,
      total: playerPlaylist.length,
    });
  }

  function handleTogglePlaying() {
    if (isPlaying) {
      pause();
      console.log('[MEMBRO_PLAYER][PLAYBACK_STATE]', {
        action: 'toggle',
        previous: true,
        next: false,
      });
      return;
    }

    play();
    console.log('[MEMBRO_PLAYER][PLAYBACK_STATE]', {
      action: 'toggle',
      previous: false,
      next: true,
    });
  }

  function handleNextTrack(reason = 'manual') {
    console.log('[PLAYER_MOBILE][NEXT_CLICK]', { isPlaying, currentTrackIndex: playerIndex, reason });
    console.log('[PLAYER][NEXT_CLICK]', { isPlaying, currentTrackIndex: playerIndex });
    next({ reason });
    console.log('[MEMBRO_PLAYER][TRACK_CHANGE]', {
      action: 'next',
      reason,
      wasPlaying: isPlaying,
      total: playerPlaylist.length,
    });
  }

  if (!sessionChecked) {
    return <MemberStartupShell />;
  }

  // Portal do Membro 2.0 · Cortejo Amethyst (porte literal do artefato aprovado). O guia de demonstração do painel
  // continua no desenho anterior, porque o tour aponta para aqueles elementos.
  const amethystLiteral = !isMemberPanelDemoGuide;

  if (!member) {
    return (
      <div>
        <LoginScreen
          onGoogleLogin={handleGoogleLogin}
          loggingIn={loggingIn}
          error={error}
        />
      </div>
    );
  }

  // On cold startup wait for the full authorized dashboard. If sync fails,
  // keep a verified cached Home accessible rather than trapping it behind the splash.
  if (member && shouldShowMemberStartup({loadingData,bootError,homeSnapshot,syncError,isDemo:isMemberPanelDemoGuide})) {
    return <MemberBootScreen memberName={member?.name || ''} />;
  }

  if (member && bootError) {
    return <MemberBootError message={bootError} onRetry={() => loadDashboardData(member)} onLogout={handleLogout} />;
  }

  // O portal literal fica FORA de .am-root: as regras do primeiro porte (cortejo.css, mesmas classes am-*) só valem dentro
  // dela. No modo literal a .am-root não gera caixa (display: contents) e só entrega cor e variáveis às folhas e modais.
  return (
    <>
    {amethystLiteral ? <AmethystPortal dados={amDados} acoes={amAcoes} extra={amExtra} player={amPlayer} /> : null}
    {amethystLiteral && amFoto.arquivo ? <AvatarCropEditor file={amFoto.arquivo} uploadError={amFoto.estado.msg} busy={amFoto.estado.ocupado} onCancel={amFoto.cancela} onConfirm={(crop) => { void amFoto.confirma(crop); }} /> : null}
    <div className={amethystLiteral ? 'am-root text-white' : 'am-root min-h-screen text-white'} data-tema="escuro" style={amethystLiteral ? { display: 'contents' } : undefined}>
      {amethystLiteral ? (<>
        {amDisponibilidade ? (
          <div className="amethyst" data-tema={amDisponibilidade} style={{ display: 'contents' }}><div className="veu" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) { setAmDisponibilidade(false); void loadAmBloqueios(); } }}>
            <section className="folha am-folha" role="dialog" aria-modal="true" aria-label="Minha disponibilidade">
              <header><h2>Minha disponibilidade</h2><button type="button" className="fx" aria-label="Fechar" onClick={() => { setAmDisponibilidade(false); void loadAmBloqueios(); }}><svg className="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg></button></header>
              <MemberAvailability key={String(member?.id) + '|' + amWorkspaceId} workspaceId={amWorkspaceId} />
            </section>
          </div></div>
        ) : null}
      </>) : (<>
      <div className="mx-auto flex min-h-screen w-full max-w-[1560px] gap-0 xl:px-4 xl:py-4">
        <aside className="hidden xl:flex xl:w-[320px] xl:flex-col">
          <div className="sticky top-4 flex h-[calc(100vh-32px)] flex-col overflow-hidden rounded-[34px] border border-white/10 bg-[linear-gradient(180deg,rgba(17,24,39,0.92),rgba(9,12,24,0.96))] p-5 shadow-[0_30px_80px_rgba(0,0,0,0.35)]">
            <div className="flex items-center gap-4 border-b border-white/8 pb-5">
              <div className="flex h-14 w-14 items-center justify-center rounded-[20px] bg-[linear-gradient(135deg,#7c3aed,#a855f7)] shadow-[0_18px_40px_rgba(124,58,237,0.26)]">
                <span className="font-serif text-[24px] italic text-white">H</span>
              </div>

              <div>
                <p className="text-[11px] font-black uppercase tracking-[0.16em] text-violet-200/80">
                  Harmonics Member
                </p>
                <h1 className="mt-1 text-[22px] font-black tracking-[-0.04em] text-white">
                  {member?.name || 'Membro'}
                </h1>
                <p className="mt-1 text-[13px] text-white/45">
                  {member?.isAdmin
                    ? '🔑 Visão administrativa'
                    : member?.canViewAllEvents
                      ? '🗓️ Agenda global liberada'
                      : 'Painel premium do músico'}
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-[20px] border border-white/8 bg-white/[0.04] px-4 py-3">
                <p className="text-[11px] font-black uppercase tracking-[0.12em] text-white/40">
                  Pendentes
                </p>
                <p className="mt-2 text-[22px] font-black tracking-[-0.04em] text-white">
                  {loadingData ? '—' : resumo?.pendentes || 0}
                </p>
              </div>

              <div className="rounded-[20px] border border-white/8 bg-white/[0.04] px-4 py-3">
                <p className="text-[11px] font-black uppercase tracking-[0.12em] text-white/40">
                  Confirmados
                </p>
                <p className="mt-2 text-[22px] font-black tracking-[-0.04em] text-white">
                  {loadingData ? '—' : resumo?.confirmados || 0}
                </p>
              </div>

              <div className="col-span-2 rounded-[20px] border border-white/8 bg-[linear-gradient(180deg,rgba(139,92,246,0.12),rgba(255,255,255,0.02))] px-4 py-3">
                <p className="text-[11px] font-black uppercase tracking-[0.12em] text-violet-200/80">
                  Repertórios ativos
                </p>
                <p className="mt-2 text-[24px] font-black tracking-[-0.04em] text-white">
                  {loadingData ? '—' : resumo?.repertorios || 0}
                </p>
              </div>
            </div>

            <nav className="mt-6 flex-1 space-y-3 overflow-y-auto pr-1">
              {DESKTOP_TABS.map((item) => (
                <DesktopNavButton
                  key={item.key}
                  item={item}
                  active={activeTab === item.key}
                  badge={item.key === 'pendentes' ? resumo?.pendentes || 0 : null}
                  onClick={() => setActiveTab(item.key)}
                />
              ))}
            </nav>

            <div className="mt-5 rounded-[24px] border border-white/8 bg-white/[0.04] p-4">
              <p className="text-[12px] font-black uppercase tracking-[0.14em] text-white/40">
                Sessão
              </p>
              <p className="mt-2 text-[14px] font-semibold text-white/72">
                {member?.email || 'Sem e-mail'}
              </p>

              <button
                type="button"
                onClick={handleLogout}
                className="mt-4 w-full rounded-[18px] border border-white/10 bg-white/[0.05] px-4 py-3 text-[14px] font-black text-white transition hover:bg-white/[0.08]"
              >
                Sair do painel
              </button>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <div className="mx-auto max-w-6xl px-4 pt-4 pb-[220px] md:px-6 md:pt-6 md:pb-36 xl:max-w-none xl:px-8 xl:pt-8 xl:pb-28">
            <div className={activeTab === 'home' ? 'hidden' : 'hidden xl:block'}>
              <div className="mb-6 overflow-hidden rounded-[34px] border border-white/10 bg-[linear-gradient(135deg,rgba(124,58,237,0.18),rgba(17,24,39,0.55)_48%,rgba(59,130,246,0.10))] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.28)]">
                <div className="flex items-start justify-between gap-6">
                  <div className="max-w-3xl">
                    <p className="text-[12px] font-black uppercase tracking-[0.16em] text-violet-200/85">
                      {desktopMeta.eyebrow}
                    </p>
                    <h2 className="mt-3 text-[40px] font-black tracking-[-0.06em] text-white">
                      {desktopMeta.title}
                    </h2>
                    <p className="mt-3 max-w-2xl text-[15px] leading-7 text-white/65">
                      {desktopMeta.subtitle}
                    </p>
                  </div>

                  <div className="grid min-w-[250px] grid-cols-1 gap-3">
                    <div className="rounded-[22px] border border-white/10 bg-black/15 px-4 py-4 backdrop-blur">
                      <p className="text-[11px] font-black uppercase tracking-[0.12em] text-white/40">
                        Próximos confirmados
                      </p>
                      <p className="mt-2 text-[26px] font-black tracking-[-0.04em] text-white">
                        {loadingData ? '—' : proximosConfirmados.length}
                      </p>
                    </div>

                    <div className="rounded-[22px] border border-white/10 bg-black/15 px-4 py-4 backdrop-blur">
                      <p className="text-[11px] font-black uppercase tracking-[0.12em] text-white/40">
                        Painel pronto para uso
                      </p>
                      <p className="mt-2 text-[14px] font-semibold leading-6 text-white/70">
                        {loadingData ? 'Sincronizando informações…' : 'Informações sincronizadas.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-5 md:space-y-6">
              {isMemberPanelDemoGuide ? (
                <MemberPanelDemoIntro
                  demoEventId={demoEventId}
                  demoItem={demoDashboardItem}
                  demoScale={demoScaleRow}
                />
              ) : null}

              {error ? (
                <div className="rounded-[20px] border border-red-300/15 bg-red-400/10 px-4 py-3 text-[14px] font-semibold text-red-100">
                  {error}
                </div>
              ) : null}

              {syncError ? (
                <div role="status" className="flex items-center justify-between gap-3 rounded-xl border border-amber-400/20 bg-amber-500/10 p-3 text-xs text-amber-100">
                  <span>{syncError}</span><button type="button" className="shrink-0 font-bold underline" onClick={() => loadDashboardData(member)}>Tentar novamente</button>
                </div>
              ) : null}
              {loadingData && (activeTab !== 'home' || !homeSnapshot) ? (syncError ? <section role="status" className="rounded-2xl border border-white/10 bg-white/5 p-5"><p className="font-semibold">Esta seção ainda não está disponível.</p><p className="mt-2 text-sm text-white/60">Os dados em cache continuam disponíveis no Início. Reconecte para consultar os detalhes atualizados.</p><div className="mt-4 flex flex-wrap gap-2"><button type="button" className="rounded-xl bg-violet-600 px-4 py-3 font-semibold" onClick={()=>loadDashboardData(member)}>Tentar novamente</button><button type="button" className="rounded-xl border border-white/10 px-4 py-3" onClick={()=>setActiveTab('home')}>Voltar ao Início</button></div></section> : <MemberStartupShell embedded section={activeTab} memberName={member?.name} />) : null}

              {(!loadingData || homeSnapshot) && visitedTabs.has('home') ? (
                <div hidden={activeTab !== 'home'}>
                <CortejoHome
                  resumo={homeSnapshot?.home.resumo ?? resumo}
                  syncStatus={realtimeStatus}
                  member={member}
                  workspaceId={homeSnapshot?.workspaceId ?? dashboardWorkspaceId}
                  agendaItems={homeSnapshot?.home.agendaItems ?? agendaItems}
                  repertorios={homeSnapshot?.home.repertorios ?? repertorios}
                  restored={Boolean(homeSnapshot)}
                  scaleRows={demoScaleRows}
                  onOpenScale={item => openHomeDetail(item, 'scale')}
                  onOpenMaps={openMaps}
                  onGoAgenda={() => setActiveTab('escalas')}
                  onGoPendentes={() => setActiveTab('pendentes')}
                  onGoRepertoire={item => openHomeDetail(item, 'repertoire')}
                />
                </div>
              ) : null}

              {!loadingData && visitedTabs.has('pendentes') ? (
                <div hidden={activeTab !== 'pendentes'}>
                <CortejoSolicitacoes
                  pendentes={pendentes}
                  onAccept={(item) => updateInviteStatus(item, 'confirmed')}
                  onDecline={(item) => updateInviteStatus(item, 'declined')}
                  loadingKey={loadingKey}
                />
                </div>
              ) : null}

              {!loadingData && visitedTabs.has('escalas') ? (
                <div hidden={activeTab !== 'escalas'}>
                <CortejoAgenda
  member={member}
  confirmados={agendaItems}
  active={activeTab === 'escalas'}
  focusEventId={agendaFocus}
  scaleRows={demoScaleRows}
  onOpenRepertoire={handleOpenRepertoireSummary}
  onOpenMaps={openMaps}
  onOpenScale={handleOpenScale}
/>
                </div>
              ) : null}

              {!loadingData && visitedTabs.has('repertorios') ? (
                <div hidden={activeTab !== 'repertorios'}>
                <CortejoRepertorios
                  repertorios={repertorios}
                  active={activeTab === 'repertorios'}
                  onOpenRepertoire={handleOpenRepertoireSummary}
                />
                </div>
              ) : null}

              {!loadingData && visitedTabs.has('perfil') ? (
                <div hidden={activeTab !== 'perfil'}>
                <MembroPerfilTab
                  member={member}
                  workspaceId={dashboardWorkspaceId}
                  events={[...confirmados, ...pendentes, ...recusados]}
                  repertorios={repertorios}
                  scaleRows={demoScaleRows}
                  onGoAgenda={() => setActiveTab('escalas')}
                  onGoPendentes={() => setActiveTab('pendentes')}
                  onGoRepertoire={() => setActiveTab('repertorios')}
                  onLogout={handleLogout}
                />
                </div>
              ) : null}
            </div>
          </div>
        </main>
      </div>

      <div className="xl:hidden">
        <MembroBottomNav
          active={activeTab}
          onChange={setActiveTab}
          pendingCount={resumo?.pendentes || 0}
        />
      </div>
      </>)}

      {(scaleModalOpen || scaleModalMounted) && <MembroEscalaModal
        open={routeActive && scaleModalOpen}
        syncRevision={syncRevision}
        eventTitle={scaleModalEvent?.clientName || 'Escala'}
        eventId={scaleModalEvent?.eventId || null}
        musicians={scaleModalMusicians}
        workspaceId={member?.workspace_id || member?.workspaceId || ''}
        onRosterUpdated={(eventId,rows)=>{setDemoScaleRows(old=>[...old.filter(row=>String(row.event_id)!==String(eventId)),...rows]);}}
        key={String(member?.id||'')+':'+String(scaleModalEvent?.eventId||'')}
        canManageSchedule={Boolean(member?.isAdmin || member?.canManageSchedules || member?.can_manage_schedules)}
        agendaEventos={agendaItems}
        escalas={demoScaleRows}
        abrirMontagem={Boolean(amethystLiteral && scaleModalEvent?.amMontagem)}
        onClose={() => {
          // montagem aberta pelo portal: relê a escala do evento (contadores, alertas e a folha da Escala)
          if (amethystLiteral && scaleModalEvent?.amMontagem && scaleModalEvent?.eventId) void amAcoesRef.current?.equipe?.(scaleModalEvent).catch(() => {});
          setScaleModalOpen(false);
          setScaleModalEvent(null);
          setScaleModalMusicians([]);
        }}
      />}

      {(repertorioResumoOpen || repertoireModalMounted) && <MembroRepertorioResumoModal
        canImport={Boolean((member?.isAdmin || member?.canImportRepertoire) && !isMemberPanelDemoGuide)}
        workspaceId={member?.workspace_id || member?.workspaceId || ''}
        onImported={()=>{setRepertorioResumoOpen(false);setRepertorioResumoItem(null);toast.success('Rascunho importado. Abra o repertório para conferir.');void loadDashboardData(member);}}
        canCurate={Boolean((member?.isAdmin || member?.canAddCuratedSongs) && !isMemberPanelDemoGuide)}
        open={routeActive && repertorioResumoOpen}
        item={repertorioResumoItem}
        onClose={() => {
          setRepertorioResumoOpen(false);
          setRepertorioResumoItem(null);
        }}
        onOpenPdf={openPdf}
        onOpenPlayer={(item) => {
          setRepertorioResumoOpen(false);
          openRepertoire(item, { autoplay: false, source: 'repertoire_summary_modal' });
        }}
        onOpenTrack={(item, row) => {
          setRepertorioResumoOpen(false);
          openRepertoire(item, {
            autoplay: true,
            startItemId: row?.id || null,
            startOrder: row?.item_order ?? row?.ordem ?? null,
            source: 'repertoire_track_direct',
          });
        }}
        onGoToRepertorios={() => {
          setRepertorioResumoOpen(false);
          setActiveTab('repertorios');
        }}
      />}

      <MembroPlayerModal
        open={!amethystLiteral && routeActive && isPlayerModalOpen}
        eventTitle={playerEventTitle || currentTrack?.eventTitle || ''}
        playlist={playerPlaylist}
        currentIndex={playerIndex}
        isPlaying={isPlaying}
        onClose={handleMinimizePlayer}
        onSelectTrack={(index) => {
          setTrack(index, { reason: 'manual_select' });
          console.log('[MEMBRO_PLAYER][TRACK_CHANGE]', {
            action: 'select',
            targetIndex: index,
            wasPlaying: isPlaying,
            total: playerPlaylist.length,
          });
        }}
        onPrev={handlePrevTrack}
        onNext={handleNextTrack}
        onTogglePlay={handleTogglePlaying}
      />

      {isMemberPanelDemoGuide && !loadingData ? (
        <OnboardingTourOverlay
          steps={MEMBER_PANEL_DEMO_STEPS}
          force
          finalLabel="Ir para automações"
          onFinish={finishMemberPanelDemoTour}
        />
      ) : null}

      <MiniPlayerBar
        isMiniPlayerVisible={!amethystLiteral && routeActive && (isMiniPlayerVisible || (!!currentTrack?.liveEventId && !isPlayerModalOpen))}
        showVideo={!!currentTrack?.liveEventId && !hasUserUnlockedPlayback}
        currentTrack={currentTrack}
        eventTitle={playerEventTitle || currentTrack?.eventTitle || ''}
        isPlaying={isPlaying}
        onExpand={() => {
          console.log('[PLAYER_MOBILE][OPEN_MODAL]', {
            source: 'minibar_expand',
            isPlaying,
            currentTrackIndex: playerIndex,
            currentTrack: currentTrack?.title || '',
          });
          console.log('[PLAYER_MOBILE][IS_PLAYING_ON_OPEN]', { isPlaying });
          console.log('[PLAYER][MINI_CONTINUITY]', {
            from: 'minibar',
            to: 'modal',
            isPlaying,
            currentTrackIndex: playerIndex,
            currentTrack: currentTrack?.title || '',
          });
          console.log('[AUDIO_PLAYER][EXPAND]', {
            isPlaying,
            currentTrack: currentTrack?.title || '',
            currentTrackIndex: playerIndex,
          });
          setIsPlayerModalOpen(true);
          setIsMiniPlayerVisible(false);
          console.log('[MEMBRO_PLAYER][MODAL_REOPEN_STATE]', {
            isPlaying,
            currentTrack: currentTrack?.title || '',
            currentTrackIndex: playerIndex,
            playlistSize: playerPlaylist.length,
          });
          console.log('[PLAYER][IS_PLAYING_AFTER_SWITCH]', { isPlaying });
        }}
        onCloseSession={handleClosePlayerSession}
        onNext={handleNextTrack}
        onPrev={handlePrevTrack}
        onTogglePlay={handleTogglePlaying}
      />

    </div>
    </>
  );
}
