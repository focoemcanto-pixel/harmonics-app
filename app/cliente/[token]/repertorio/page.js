import { shareMetadata } from '@/lib/share/preview.mjs';
import { projectRepertoireReview } from '@/lib/cliente/full-repertoire-review.mjs';
import { isAntesalaAuthorized } from '@/lib/cliente/antesala-authorization';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@supabase/supabase-js';
import { loadWorkspacePricing, loadWorkspaceOfficialPriceRules } from '@/lib/settings/workspace-pricing';
import { receptionOffer } from '@/lib/quotes/official-prices.mjs';
import ClienteHome from '../../../../components/cliente/ClienteHome';
import { resolveSupportWhatsAppConfig } from '../../../../lib/whatsapp/support-config';

export const metadata = shareMetadata('repertorio');

const IS_DEV = process.env.NODE_ENV !== 'production';
const CLIENT_EVENT_SELECT_FIELDS = [
  'id',
  'client_name',
  'event_date',
  'event_time',
  'location_name',
  'formation',
  'instruments',
  'status',
  'observations',
  'has_antesala',
  'antesala_enabled',
  'antesala_requested_by_client',
  'antesala_request_status',
  'antesala_price_increment',
  'antesala_duration_minutes',
].join(', ');
const CLIENT_REPERTOIRE_CONFIG_SELECT_FIELDS = [
  'id',
  'event_id',
  'status',
  'is_locked',
  'submitted_at',
  'has_ante_room',
  'ante_room_style',
  'ante_room_notes',
  'exit_song',
  'exit_reference',
  'exit_notes',
  'has_reception',
  'reception_duration',
  'reception_genres',
  'reception_artists',
  'reception_notes',
  'desired_songs',
  'general_notes',
  'last_saved_at',
  'client_public_token',
  'repertoire_pdf_url',
  'exit_reference_title',
  'exit_reference_channel',
  'exit_reference_thumbnail',
  'exit_reference_video_id',
].join(', ');
const CLIENT_REPERTOIRE_ITEMS_SELECT_FIELDS = [
  'id',
  'event_id',
  'section',
  'item_order',
  'type',
  'group_name',
  'label',
  'who_enters',
  'moment',
  'song_name',
  'reference_link',
  'notes',
  'genres',
  'artists',
  'reference_title',
  'reference_channel',
  'reference_thumbnail',
  'reference_video_id',
  'suggestion_song_id',
  'suggestion_song:suggestion_songs(id, title, artist, youtube_url, youtube_id, thumbnail_url)',
].join(', ');
const CLIENT_PRICING_SELECT_FIELDS = [
  'id',
  'created_at',
  'reception_duo_1h',
  'reception_duo_2h',
  'reception_duo_3h',
  'reception_trio_1h',
  'reception_trio_2h',
  'reception_trio_3h',
  'reception_quarteto_1h',
  'reception_quarteto_2h',
  'reception_quarteto_3h',
  'reception_quinteto_1h',
  'reception_quinteto_2h',
  'reception_quinteto_3h',
  'reception_sexteto_1h',
  'reception_sexteto_2h',
  'reception_sexteto_3h',
  'reception_septeto_1h',
  'reception_septeto_2h',
  'reception_septeto_3h',
].join(', ');

function getAdminSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRole) {
    console.error(
      '[CLIENTE REPERTORIO PAGE] Variáveis NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY ausentes.'
    );
    return null;
  }

  return createClient(url, serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function parseLocalDate(value) {
  if (!value) return null;

  const s = String(value).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]) - 1;
    const day = Number(m[3]);
    return new Date(year, month, day);
  }

  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function addDays(dateInput, days) {
  const d = new Date(dateInput);
  d.setDate(d.getDate() + days);
  return d;
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addHoursToTime(timeValue, deltaHours = 0) {
  if (!timeValue) return '--:--';

  const [h, m] = String(timeValue)
    .split(':')
    .map((v) => Number(v || 0));

  const totalMinutes = h * 60 + m + deltaHours * 60;

  let normalized = totalMinutes % (24 * 60);
  if (normalized < 0) normalized += 24 * 60;

  const hh = String(Math.floor(normalized / 60)).padStart(2, '0');
  const mm = String(normalized % 60).padStart(2, '0');

  return `${hh}:${mm}`;
}

function buildFallbackData(token = '') {
  const safeToken = String(token || '').trim();
  const supportConfig = resolveSupportWhatsAppConfig();

  return {
    token: safeToken,
    clienteNome: 'Cliente',
    eventoTitulo: 'Evento',
    dataEvento: '',
    horarioEvento: '',
    localEvento: '',
    formacao: '',
    instrumentos: '',
    statusContrato: 'Contrato pendente',
    statusEvento: 'A confirmar',
    observacoes: 'Ainda não temos todos os dados do evento. Nossa equipe vai te ajudar.',
    horarioChegada: '--:--',
    suporteWhatsapp: supportConfig.phone,
    suporteWhatsappMensagem: supportConfig.message,
    reviewSubmitted: false,
    repertorio: {
      status: 'NAO_INICIADO',
      isLocked: false,
      etapasPreenchidas: 0,
      totalEtapas: 7,
      liberadoParaEdicao: true,
      enviadoEm: null,
      linkPreenchimento: safeToken ? `/cliente/${safeToken}/repertorio` : '#',
      linkVisualizacao: safeToken ? `/cliente/${safeToken}/repertorio` : '#',
      podeSolicitarCorrecao: false,
      temAntessala: false,
      antesalaDurationMinutes: null,
      antesalaRequestedByClient: false,
      antesalaRequestStatus: '',
      antesalaPriceIncrement: 0,
      antesalaQuoteOptions: [],
      temReceptivo: false,
      receptivoContratadoHoras: 0,
      receptivoDuracaoTravada: false,
      pdfUrl: null,
      repertoireToken: safeToken,
      initialState: {
        querAntessala: null,
        antessala: { estilo: '', generos: '', artistas: '', observacao: '' },
        cortejo: [
          { label: 'Padrinhos', musica: '', referencia: '', observacao: '' },
          { label: 'Noiva', musica: '', referencia: '', observacao: '' },
        ],
        cerimonia: [{ label: 'Alianças', musica: '', referencia: '', observacao: '' }],
        saida: {
          musica: '',
          referencia: '',
          observacao: '',
          reference_title: '',
          reference_channel: '',
          reference_thumbnail: '',
          reference_video_id: '',
        },
        receptivo: { duracao: '1h', generos: '', artistas: '', observacao: '' },
        desiredSongs: '',
        generalNotes: '',
      },
    },
    financeiro: {
      resumo: {
        valorTotal: 'A definir',
        valorPago: 'A definir',
        saldo: 'A definir',
        status: 'Consulte a equipe',
      },
      vencimentos: [],
      historico: [],
    },
  };
}

function mapStatusToUi(status, isLocked) {
  const normalized = String(status || '').toUpperCase();

  if (
    normalized === 'ENVIADO' ||
    normalized === 'ENVIADO_TRANCADO' ||
    normalized === 'FINALIZADO' ||
    normalized === 'CONCLUIDO' ||
    normalized === 'AGUARDANDO_REVISAO'
  ) {
    return normalized;
  }

  if (normalized === 'EM_EDICAO') {
    return 'LIBERADO';
  }

  if (!normalized && isLocked) {
    return 'ENVIADO';
  }

  if (normalized === 'LIBERADO') {
    return 'LIBERADO';
  }

  if (normalized === 'RASCUNHO') {
    return 'RASCUNHO';
  }

  return 'NAO_INICIADO';
}

function computeEtapasPreenchidas(config, items) {
  let total = 0;

  const hasAnteRoom =
    config?.has_ante_room &&
    (config?.ante_room_style || config?.ante_room_notes);

  if (hasAnteRoom) total += 1;

  const cortejoCount = items.filter((item) => item.section === 'cortejo').length;
  if (cortejoCount > 0) total += 1;

  const cerimoniaCount = items.filter((item) => item.section === 'cerimonia').length;
  if (cerimoniaCount > 0) total += 1;

  if (config?.exit_song || config?.exit_reference || config?.exit_notes) {
    total += 1;
  }

  const hasReception =
    config?.has_reception &&
    (config?.reception_duration ||
      config?.reception_genres ||
      config?.reception_artists ||
      config?.reception_notes);

  if (hasReception) total += 1;

  return total;
}

function normalizeRepertoireSection(section) {
  return String(section || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function resolveAntesalaRequestFromEvent(event) {
  const status = String(event?.antesala_request_status || '')
    .trim()
    .toLowerCase();

  if (status === 'pending' && event?.antesala_requested_by_client === true) {
    return {
      requestedByClient: true,
      status: 'pending',
    };
  }

  if (status === 'approved' || status === 'rejected') {
    return {
      requestedByClient: false,
      status,
    };
  }

  return {
    requestedByClient: Boolean(event?.antesala_requested_by_client),
    status: status === 'pending' ? '' : String(event?.antesala_request_status || ''),
  };
}

function mapItemsToInitialState(items) {
  const safeItems = Array.isArray(items) ? items : [];
  const cortejo = safeItems
    .filter((item) => normalizeRepertoireSection(item.section) === 'cortejo')
    .sort((a, b) => (a.item_order || 0) - (b.item_order || 0))
    .map((item) => ({
      label: item.label || item.who_enters || '',
      musica: item.song_name || item.suggestion_song?.title || '',
      referencia: item.reference_link || item.suggestion_song?.youtube_url || '',
      observacao: item.notes || '',
      reference_title: item.reference_title || '',
      reference_channel: item.reference_channel || '',
      reference_thumbnail: item.reference_thumbnail || '',
      reference_video_id: item.reference_video_id || '',
    }));

  const cerimonia = safeItems
    .filter((item) => normalizeRepertoireSection(item.section) === 'cerimonia')
    .sort((a, b) => (a.item_order || 0) - (b.item_order || 0))
    .map((item) => ({
      label: item.label || item.moment || '',
      musica: item.song_name || item.suggestion_song?.title || '',
      referencia: item.reference_link || item.suggestion_song?.youtube_url || '',
      observacao: item.notes || '',
      reference_title: item.reference_title || '',
      reference_channel: item.reference_channel || '',
      reference_thumbnail: item.reference_thumbnail || '',
      reference_video_id: item.reference_video_id || '',
    }));

  const antessalaItems = safeItems
    .filter((item) => normalizeRepertoireSection(item.section) === 'antessala')
    .sort((a, b) => (a.item_order || 0) - (b.item_order || 0));
  const antessalaMainItem =
    antessalaItems.find((item) => (item.item_order || 0) < 100) || antessalaItems[0] || null;
  const antessalaReferences = antessalaItems
    .filter((item) => item.reference_link || item.reference_video_id)
    .slice(0, 5)
    .map((item) => ({
      title: item.song_name || item.reference_title || '',
      referencia: item.reference_link || '',
      link: item.reference_link || '',
      reference_title: item.reference_title || '',
      reference_channel: item.reference_channel || '',
      reference_thumbnail: item.reference_thumbnail || '',
      reference_video_id: item.reference_video_id || '',
    }));

  const receptivoItem =
    safeItems
      .filter((item) => normalizeRepertoireSection(item.section) === 'receptivo')
      .sort((a, b) => (a.item_order || 0) - (b.item_order || 0))[0] || null;
  const customEventItems = safeItems
    .filter((item) => normalizeRepertoireSection(item.section) === 'custom_event')
    .sort((a, b) => (a.item_order || 0) - (b.item_order || 0));
  const customEventMetaItem =
    customEventItems.find((item) => String(item?.type || '').trim() === 'custom_event_meta') ||
    customEventItems[0] ||
    null;
  const customSongs = customEventItems
    .filter((item) => String(item?.type || '').trim() === 'custom_event_song')
    .slice(0, 8)
    .map((item) => ({
      song_name: item.song_name || '',
      reference_link: item.reference_link || '',
      reference_title: item.reference_title || '',
      reference_channel: item.reference_channel || '',
      reference_thumbnail: item.reference_thumbnail || '',
      reference_video_id: item.reference_video_id || '',
      notes: item.notes || '',
    }));
  const customStyles = String(customEventMetaItem?.genres || '')
    .split(',')
    .map((style) => style.trim())
    .filter(Boolean);

  const usedFallbackCortejo = cortejo.length === 0;
  const usedFallbackCerimonia = cerimonia.length === 0;

  return {
    cortejo: !usedFallbackCortejo ? cortejo : [],
    cerimonia: !usedFallbackCerimonia ? cerimonia : [],
    antessala: {
      estilo: antessalaMainItem?.song_name || '',
      generos: antessalaMainItem?.genres || '',
      artistas: antessalaMainItem?.artists || '',
      observacao: antessalaMainItem?.notes || '',
      styleTags: [],
      preferredArtistsEnabled: Boolean(antessalaMainItem?.artists),
      referenceEnabled: antessalaReferences.length > 0,
      references: antessalaReferences,
    },
    receptivo: {
      duracao: '',
      generos: receptivoItem?.genres || '',
      artistas: receptivoItem?.artists || '',
      observacao: receptivoItem?.notes || '',
    },
    customEvent: {
      selected_styles: customStyles,
      preferred_artists: customEventMetaItem?.artists || '',
      custom_songs: customSongs,
    },
    meta: {
      usedFallbackCortejo,
      usedFallbackCerimonia,
    },
  };
}

function normalizeEventType(value) {
  const normalized = String(value || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (!normalized) return '';
  if (normalized.includes('casamento') || normalized.includes('wedding')) {
    return 'casamento';
  }
  return normalized;
}

function deriveContractedReceptionHours(...sources) {
  for (const source of sources) {
    const raw =
      source?.reception_hours ??
      source?.reception_duration ??
      source?.receptivo_duration ??
      source?.receptivo_hours ??
      source?.receptivo_horas;
    const numeric = Number(raw);
    if (Number.isFinite(numeric) && numeric > 0) return numeric;
  }
  return 0;
}

function deriveHasContractedReception(...sources) {
  let foundExplicitFalse = false;

  for (const source of sources) {
    const explicit =
      source?.has_reception ??
      source?.has_receptivo ??
      source?.reception_enabled;
    if (explicit === true) return true;
    if (explicit === false) foundExplicitFalse = true;
  }

  if (deriveContractedReceptionHours(...sources) > 0) return true;
  if (foundExplicitFalse) return false;

  return false;
}

function sanitizeResolvedAdjustmentFromObservations(observations, latestAdjustmentRequest) {
  const rawObservation = String(observations || '').trim();
  if (!rawObservation) return '';

  const status = String(latestAdjustmentRequest?.status || '').trim().toLowerCase();
  const rawRequest = String(latestAdjustmentRequest?.request_message || '').trim();
  if (status !== 'resolved' || !rawRequest) return rawObservation;

  const normalizedObservation = rawObservation.toLowerCase();
  const normalizedRequest = rawRequest.toLowerCase();
  const prefixedRequest = `solicitação de ajuste: ${normalizedRequest}`;

  if (
    normalizedObservation === normalizedRequest ||
    normalizedObservation === prefixedRequest
  ) {
    return '';
  }

  return rawObservation;
}

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function normalizeFormation(value) {
  const s = String(value || '').trim().toLowerCase();
  if (!s) return '';
  if (s.startsWith('duo')) return 'duo';
  if (s.startsWith('trio')) return 'trio';
  if (s.startsWith('quart')) return 'quarteto';
  if (s.startsWith('quint')) return 'quinteto';
  if (s.startsWith('sext')) return 'sexteto';
  if (s.startsWith('sept')) return 'septeto';
  return '';
}

// Valores pela tabela oficial vigente na data do evento; a tabela do Eventos só cobre o que faltar.
function buildAntesalaQuoteOptions(formation, pricing = {}, officialRules = [], eventDate = null) {
  const normalizedFormation = normalizeFormation(formation);
  if (!normalizedFormation) return [];

  const offer = receptionOffer({
    rules: officialRules || [],
    date: eventDate,
    formation: normalizedFormation,
    fallback: {
      1: toNumber(pricing[`reception_${normalizedFormation}_1h`]),
      2: toNumber(pricing[`reception_${normalizedFormation}_2h`]),
      3: toNumber(pricing[`reception_${normalizedFormation}_3h`]),
    },
  });
  const oneHour = toNumber(offer[1]);
  const twoHours = toNumber(offer[2]);
  const threeHours = toNumber(offer[3]);

  if (!oneHour && !twoHours && !threeHours) return [];

  return [
    { minutes: 30, label: '30 min', price: Math.max(oneHour - 200, 0) },
    { minutes: 60, label: '1h', price: oneHour },
    { minutes: 120, label: '2h', price: twoHours || oneHour },
    { minutes: 180, label: '3h', price: threeHours || twoHours || oneHour },
  ];
}

export default async function ClienteRepertorioPage({ params }) {
  const { token } = await params;
  const supabase = getAdminSupabase();
  if (!supabase) {
    return <ClienteHome data={buildFallbackData(token)} initialTab="repertorio" />;
  }
  const requestTimeMs = new Date().getTime();

  const { data: precontractByClientToken, error: precontractByClientTokenError } =
    await supabase
      .from('precontracts')
      .select('id, public_token, event_id, event_type, contract_mode, event_date, event_time, location_name, location_address, formation, instruments, agreed_amount, client_name, workspace_id')
      .eq('public_token', token)
      .maybeSingle();

  if (precontractByClientTokenError) {
    console.error(
      '[CLIENTE REPERTORIO PAGE] Erro ao buscar precontract por token público:',
      precontractByClientTokenError
    );
  }

  let eventId = precontractByClientToken?.event_id || null;
  let clientToken = precontractByClientToken?.public_token || token;
  let tokenRow = null;


  if (!eventId) {
    const { data: contractByToken, error: contractByTokenError } = await supabase
      .from('contracts')
      .select('id, event_id, public_token')
      .eq('public_token', token)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (contractByTokenError) {
      console.error('[CLIENTE REPERTORIO PAGE] Erro ao buscar contract por public_token:', contractByTokenError);
    } else if (contractByToken?.event_id) {
      eventId = contractByToken.event_id;
      clientToken = contractByToken.public_token || token;
    }
  }

  if (!eventId) {
    const { data: repertoireTokenRow, error: tokenError } = await supabase
      .from('repertoire_tokens')
      .select('id, token, event_id, status, expires_at')
      .eq('token', token)
      .maybeSingle();

    if (tokenError) {
      console.error('[CLIENTE REPERTORIO PAGE] Erro ao buscar repertoire_token:', tokenError);
    }
    if (tokenError || !repertoireTokenRow) {
      if (precontractByClientToken) {
        tokenRow = null;
      } else {
        return <ClienteHome data={buildFallbackData(token)} initialTab="repertorio" />;
      }
    }

    if (repertoireTokenRow && String(repertoireTokenRow.status || '').toLowerCase() !== 'open') {
      notFound();
    }

    if (repertoireTokenRow?.expires_at) {
      const expiresAt = new Date(repertoireTokenRow.expires_at);
      if (!Number.isNaN(expiresAt.getTime()) && expiresAt.getTime() < requestTimeMs) {
        notFound();
      }
    }

    if (repertoireTokenRow) {
      tokenRow = repertoireTokenRow;
      eventId = repertoireTokenRow.event_id;
    }
  } else {
    const { data: latestToken, error: latestTokenError } = await supabase
      .from('repertoire_tokens')
      .select('id, token, event_id, status, expires_at')
      .eq('event_id', eventId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (latestTokenError) {
      console.error(
        '[CLIENTE REPERTORIO PAGE] Erro ao buscar token mais recente de repertório:',
        latestTokenError
      );
    } else {
      tokenRow = latestToken || null;
    }
  }

  let eventResp = { data: null, error: null };
  let configResp = { data: null, error: null };
  let itemsResp = { data: [], error: null };
  let precontractsResp = { data: null, error: null };
  let contractsResp = { data: null, error: null };
  let pricingResp = { data: null, error: null };
  let officialRulesResp = { data: [], error: null };

  try {
    [
      eventResp,
      configResp,
      itemsResp,
      precontractsResp,
      contractsResp,
      pricingResp,
      officialRulesResp,
    ] = await Promise.all([
      supabase
        .from('events')
        .select(CLIENT_EVENT_SELECT_FIELDS)
        .eq('id', eventId)
        .maybeSingle(),

      supabase
        .from('repertoire_config')
        .select(CLIENT_REPERTOIRE_CONFIG_SELECT_FIELDS)
        .eq('event_id', eventId)
        .maybeSingle(),

      supabase
        .from('repertoire_items')
        .select(CLIENT_REPERTOIRE_ITEMS_SELECT_FIELDS)
        .eq('event_id', eventId)
        .order('item_order', { ascending: true }),

      supabase
        .from('precontracts')
        .select('id, public_token, event_id, event_type, contract_mode, reception_hours, has_sound, has_transport, event_date, event_time, location_name, location_address, formation, instruments, agreed_amount, client_name, workspace_id')
        .eq('event_id', eventId)
        .maybeSingle(),

      supabase
        .from('contracts')
        .select('id, event_id, precontract_id, pdf_url, doc_url, signed_at')
        .eq('event_id', eventId)
        .maybeSingle(),

      loadWorkspacePricing({ supabase, eventId, select: CLIENT_PRICING_SELECT_FIELDS }),
      loadWorkspaceOfficialPriceRules({ supabase, eventId }),
    ]);
  } catch (error) {
    console.error('[CLIENTE REPERTORIO PAGE] Falha inesperada ao carregar dados principais:', error);
  }

  if (eventResp?.error) console.error('[CLIENTE REPERTORIO PAGE] Erro em events:', eventResp.error);
  if (configResp?.error) {
    console.error('[CLIENTE REPERTORIO PAGE] Erro em repertoire_config:', configResp.error);
  }
  if (itemsResp?.error) console.error('[CLIENTE REPERTORIO PAGE] Erro em repertoire_items:', itemsResp.error);
  if (precontractsResp?.error) {
    console.error('[CLIENTE REPERTORIO PAGE] Erro em precontracts:', precontractsResp.error);
  }
  if (contractsResp?.error) console.error('[CLIENTE REPERTORIO PAGE] Erro em contracts:', contractsResp.error);
  if (pricingResp?.error) {
    console.error('[CLIENTE REPERTORIO PAGE] Erro em pricing_settings:', pricingResp.error);
  }

  const event = eventResp?.data || null;
  const precontract = precontractsResp?.data || precontractByClientToken || null;
  const resolvedEventSource = event || precontract || {};
  if (!event && !precontract) {
    console.error('[CLIENTE REPERTORIO PAGE] Evento ausente após consultas, renderizando fallback.');
    return <ClienteHome data={buildFallbackData(clientToken || token)} initialTab="repertorio" />;
  }

  const config = configResp?.data || null;
  const items = Array.isArray(itemsResp?.data) ? itemsResp.data : [];
  if (IS_DEV) {
    const cortejoFromDb = items.filter((item) => item.section === 'cortejo');
    const cerimoniaFromDb = items.filter((item) => item.section === 'cerimonia');
    const saidaFromDb = items.filter((item) => item.section === 'saida');
    console.log('[LOAD][ITEMS_FROM_DB]', items);
    console.log('[LOAD][CORTEJO_FROM_DB]', cortejoFromDb);
    console.log('[LOAD][CERIMONIA_FROM_DB]', cerimoniaFromDb);
    console.log('[LOAD][SAIDA_FROM_DB]', saidaFromDb);
  }
  const eventTypeRaw =
    precontract?.event_type ||
    precontractByClientToken?.event_type ||
    precontract?.contract_mode ||
    precontractByClientToken?.contract_mode ||
    '';
  const eventType = normalizeEventType(eventTypeRaw);
  const isWedding = eventType === 'casamento';
  const isCustomEvent = !isWedding;
  const contract = contractsResp?.data || null;
  const pricing = pricingResp?.data || {};
  let latestAdjustmentRequest = null;

  if (precontract?.id) {
    const { data: adjustmentData, error: adjustmentError } = await supabase
      .from('contract_adjustment_requests')
      .select('id, status, request_message, created_at, resolved_at')
      .eq('precontract_id', precontract.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (adjustmentError) {
      console.error(
        '[CLIENTE REPERTORIO PAGE] Erro em contract_adjustment_requests:',
        adjustmentError
      );
    } else {
      latestAdjustmentRequest = adjustmentData || null;
    }
  }
  const hasContractedReception = deriveHasContractedReception(config, event, precontract);
  const contractedReceptionHours = deriveContractedReceptionHours(config, event, precontract);
  const sanitizedObservations = sanitizeResolvedAdjustmentFromObservations(
    event?.observations,
    latestAdjustmentRequest
  );

  if (IS_DEV) {
    console.log('[CLIENTE REPERTORIO PAGE] URL PDF contrato:', contract?.pdf_url || '(vazio)');
    console.log(
      '[CLIENTE REPERTORIO PAGE] URL PDF repertório:',
      config?.repertoire_pdf_url || '(vazio)'
    );
  }

  const configClientToken = String(config?.client_public_token || '').trim();
  if (configClientToken) {
    clientToken = configClientToken;
  } else if (precontract?.public_token) {
    clientToken = precontract.public_token;
  }

  const eventDate = parseLocalDate(resolvedEventSource.event_date);
  const now = startOfDay(new Date());
  const reviewStartsAt = eventDate ? startOfDay(addDays(eventDate, 1)) : null;

  const shouldRedirectToReview =
    !!reviewStartsAt && now.getTime() > reviewStartsAt.getTime();

  if (shouldRedirectToReview) {
    redirect(`/cliente/${clientToken}/review`);
  }

  const initialLists = mapItemsToInitialState(items);
  const antesalaRequest = resolveAntesalaRequestFromEvent(resolvedEventSource);
  if (IS_DEV) {
    console.log('[LOAD][INITIAL_STATE]', {
      cortejo: initialLists.cortejo,
      cerimonia: initialLists.cerimonia,
      saida: {
        musica: config?.exit_song || '',
        referencia: config?.exit_reference || '',
        observacao: config?.exit_notes || '',
        reference_title: config?.exit_reference_title || '',
        reference_channel: config?.exit_reference_channel || '',
        reference_thumbnail: config?.exit_reference_thumbnail || '',
        reference_video_id: config?.exit_reference_video_id || '',
      },
    });
  }
  const repertorioPdfToken = clientToken;
  const repertorioPdfUrl = repertorioPdfToken
    ? `/api/cliente/repertorio/pdf/${repertorioPdfToken}`
    : null;

  if (IS_DEV) {
    console.log('[CLIENTE REPERTORIO PAGE] token da rota do cliente:', token || '(vazio)');
    console.log(
      '[CLIENTE REPERTORIO PAGE] token público resolvido para cliente:',
      clientToken || '(vazio)'
    );
    console.log(
      '[CLIENTE REPERTORIO PAGE] token usado na URL do PDF:',
      repertorioPdfToken || '(vazio)'
    );
    console.log(
      '[CLIENTE REPERTORIO PAGE] tokens da rota e PDF são idênticos?',
      String(token || '') === String(repertorioPdfToken || '')
    );
  }

  const supportConfig = resolveSupportWhatsAppConfig();

  const data = {
    token: clientToken,
    clienteNome: resolvedEventSource.client_name || 'Cliente',
    eventoTitulo: resolvedEventSource.client_name
      ? `Evento • ${resolvedEventSource.client_name}`
      : 'Evento',
    dataEvento: resolvedEventSource.event_date || '',
    horarioEvento: resolvedEventSource.event_time || '',
    localEvento: resolvedEventSource.location_name || resolvedEventSource.location_address || '',
    formacao: resolvedEventSource.formation || '',
    instrumentos: resolvedEventSource.instruments || '',
    statusContrato: contract?.signed_at ? 'Contrato assinado' : 'Contrato pendente',
    statusEvento: resolvedEventSource.status || (event ? 'Confirmado' : 'A confirmar'),
    observacoes:
      sanitizedObservations ||
      'Alinhar com a assessoria a ordem correta do cortejo e o roteiro enviado à equipe.',
    horarioChegada: addHoursToTime(resolvedEventSource.event_time, -2),
    suporteWhatsapp: supportConfig.phone,
    suporteWhatsappMensagem: supportConfig.message,
    reviewSubmitted: false,

    repertorio: {
      status: mapStatusToUi(config?.status, config?.is_locked),
      isLocked: Boolean(config?.is_locked),
      etapasPreenchidas: computeEtapasPreenchidas(config, items),
      totalEtapas: 7,
      liberadoParaEdicao: !config?.is_locked,
      enviadoEm: config?.submitted_at || null,
      linkPreenchimento: `/cliente/${clientToken}/repertorio`,
      linkVisualizacao: `/cliente/${clientToken}/repertorio`,
      podeSolicitarCorrecao:
        String(config?.status || '').toUpperCase() !== 'AGUARDANDO_REVISAO',
      temAntessala: isAntesalaAuthorized(event),
      antesalaDurationMinutes:
        Number(event?.antesala_duration_minutes ?? 0) || null,
      antesalaRequestedByClient: antesalaRequest.requestedByClient,
      antesalaRequestStatus: antesalaRequest.status,
      antesalaPriceIncrement: Number(event?.antesala_price_increment || 0),
      antesalaQuoteOptions: buildAntesalaQuoteOptions(event?.formation, pricing, officialRulesResp?.data || [], event?.event_date || null),
      temReceptivo: Boolean(hasContractedReception),
      receptivoContratadoHoras: contractedReceptionHours || 0,
      receptivoDuracaoTravada: Boolean(hasContractedReception),
      pdfUrl: repertorioPdfUrl,
      repertoireToken: tokenRow?.token || '',
      fullReview: itemsResp?.error || configResp?.error || !itemsResp || !configResp ? null : projectRepertoireReview(items, config),

      initialState: {
        mode: isWedding ? 'wedding' : 'custom',
        querAntessala: isAntesalaAuthorized(event),
        antessala: {
          ...initialLists.antessala,
          estilo: config?.ante_room_style || initialLists.antessala?.estilo || '',
          generos: initialLists.antessala?.generos || '',
          artistas: initialLists.antessala?.artistas || '',
          observacao: config?.ante_room_notes || initialLists.antessala?.observacao || '',
          durationMinutes:
            Number(event?.antesala_duration_minutes ?? 30) || 30,
          styleTags: initialLists.antessala?.styleTags || [],
          preferredArtistsEnabled: Boolean(initialLists.antessala?.preferredArtistsEnabled),
          referenceEnabled: Boolean(initialLists.antessala?.referenceEnabled),
          references: initialLists.antessala?.references || [],
          requestQuoteOpened: false,
          quoteMinutes:
            Number(event?.antesala_duration_minutes ?? 0) || null,
          quotePriceIncrement: Number(event?.antesala_price_increment || 0) || 0,
          requestedByClient: antesalaRequest.requestedByClient,
          requestStatus: antesalaRequest.status,
        },
        cortejo: initialLists.cortejo,
        cerimonia: initialLists.cerimonia,
        saida: {
          musica: config?.exit_song || '',
          referencia: config?.exit_reference || '',
          observacao: config?.exit_notes || '',
          reference_title: config?.exit_reference_title || '',
          reference_channel: config?.exit_reference_channel || '',
          reference_thumbnail: config?.exit_reference_thumbnail || '',
          reference_video_id: config?.exit_reference_video_id || '',
        },
        receptivo: {
          duracao: `${contractedReceptionHours || 1}h`,
          generos: config?.reception_genres || initialLists.receptivo?.generos || '',
          artistas: config?.reception_artists || initialLists.receptivo?.artistas || '',
          observacao: config?.reception_notes || initialLists.receptivo?.observacao || '',
        },
        desiredSongs: config?.desired_songs || '',
        generalNotes: config?.general_notes || '',
        selected_styles: initialLists.customEvent?.selected_styles || [],
        preferred_artists: initialLists.customEvent?.preferred_artists || '',
        custom_songs: initialLists.customEvent?.custom_songs || [],
      },
      eventType,
      isWedding,
      isCustomEvent,
    },

    financeiro: {
      resumo: {
        valorTotal: 'A definir',
        valorPago: 'A definir',
        saldo: 'A definir',
        status: 'Consulte a equipe',
      },
      vencimentos: [],
      historico: [],
    },
  };

  return <ClienteHome data={data} initialTab="repertorio" />;
}
