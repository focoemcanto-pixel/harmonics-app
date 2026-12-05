import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { requireMemberAgendaAccess } from '@/lib/api/require-schedule-manager-access';
import { hydrateMemberRoster } from '@/lib/escalas/member-roster-server';
import { MEMBER_EVENT_FIELDS } from '@/lib/membro/dashboard-fields.mjs';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const CONTRACTS_SELECT = [
  'id',
  'precontract_id',
  'event_id',
  'status',
  'pdf_url',
  'doc_url',
  'signed_at',
].join(', ');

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
  'general_notes',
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
  return !['deleted', 'cancelled', 'canceled', 'cancelado', 'arquivado', 'archived'].includes(status);
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

export async function GET(request) {
  const supabase = getSupabaseAdmin();

  try {
    const auth = await requireMemberAgendaAccess({
      supabase,
      request,
      logPrefix: '[MEMBER_GLOBAL_DASHBOARD]',
    });

    if (!auth.ok) {
      return NextResponse.json(
        { ok: false, error: auth.error },
        { status: auth.status || 401 }
      );
    }

    const url = new URL(request.url);
    if (auth.delegatedAgendaViewer) {
      const { data: workspace, error: workspaceError } = await supabase.from('workspaces')
        .select('id').eq('id', auth.workspaceId).eq('status', 'active').maybeSingle();
      if (workspaceError) throw workspaceError;
      if (!workspace) return NextResponse.json({ ok: false, error: 'Workspace indisponível.' }, { status: 403 });
    }
    // Permission discovery must use the exact same server guard as the full agenda,
    // but must not read or serialize any private event, scale or repertoire rows.
    if (url.searchParams.get('accessOnly') === '1') {
      return NextResponse.json(
        { ok: true, workspaceId: auth.workspaceId, userId: auth.userId },
        { headers: { 'Cache-Control': 'private, no-store' } },
      );
    }
    const repertoireOnly = url.searchParams.get('section') === 'repertoire';
    const compact = url.searchParams.get('compact') === '1';
    const privateResponse = payload => NextResponse.json(payload, { headers: { 'Cache-Control': 'private, no-store' } });
    const selectedEventId = String(url.searchParams.get('eventId') || '').trim();

    const homeAccess = url.searchParams.get('section') === 'home-access';
    const eventFields = repertoireOnly || homeAccess
      ? 'id, status, event_date'
      : compact ? MEMBER_EVENT_FIELDS : '*';
    let eventsQuery = supabase
      .from('events')
      .select(eventFields)
      .eq('workspace_id', auth.workspaceId)
      .order('event_date', { ascending: true })
      .order('event_time', { ascending: true });

    if (selectedEventId) eventsQuery = eventsQuery.eq('id', selectedEventId);

    const { data: rawEvents, error: eventsError } = await eventsQuery;
    if (eventsError) throw eventsError;

    const events = asArray(rawEvents).filter(
      (event) => isActiveSystemEvent(event) && isValidEventDate(event?.event_date)
    );
    const eventIds = events.map((event) => event.id).filter(Boolean);

    if (homeAccess) {
      return privateResponse({ ok: true, workspaceId: auth.workspaceId, userId: auth.userId, eventIds });
    }

    if (repertoireOnly) {
      if (!eventIds.length) return privateResponse({ ok: true, workspaceId: auth.workspaceId, userId: auth.userId, repertoireConfigs: [], repertoireItems: [] });
      const [configs, items] = await Promise.all([
        supabase.from('repertoire_config').select(REPERTOIRE_CONFIG_SELECT).in('event_id', eventIds),
        supabase.from('repertoire_items').select(REPERTOIRE_ITEMS_SELECT).in('event_id', eventIds).order('item_order', { ascending: true }),
      ]);
      if (configs.error || items.error) throw configs.error || items.error;
      return privateResponse({
        ok: true, workspaceId: auth.workspaceId, userId: auth.userId,
        repertoireConfigs: asArray(configs.data), repertoireItems: asArray(items.data),
      });
    }

    if (eventIds.length === 0) {
      return privateResponse({
        ok: true,
        workspaceId: auth.workspaceId,
        userId: auth.userId,
        delegatedAgendaViewer: auth.delegatedAgendaViewer === true,
        ...(compact ? {} : { events: [] }),
        scales: [],
        invites: [],
        precontracts: [],
        contracts: [],
        repertoireConfigs: [],
        repertoireItems: [],
      });
    }

    const [
      scalesResult,
      memberInvitesResp,
      precontractsResp,
      contractsResp,
      repertoireConfigsResp,
      repertoireItemsResp,
    ] = await Promise.all([
      supabase
        .from('event_musicians')
        .select('id, event_id, musician_id, musician_name, snapshot_name, role, status, notes, confirmed_at, is_active')
        .in('event_id', eventIds)
        .then(async response => response.error ? { error: response.error, scales: [] } : {
          error: null,
          scales: await hydrateMemberRoster(supabase,auth.workspaceId,asArray(response.data)),
        }),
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
          created_at
        `)
        .eq('contact_id', auth.contact?.id || auth.userId)
        .neq('status', 'removed')
        .in('event_id', eventIds)
        .order('created_at', { ascending: false }),
      supabase
        .from('precontracts')
        .select('id, event_id, public_token, service_specs, formation, instruments, duration_min, reception_formation, reception_instruments, reception_hours, has_sound, has_transport')
        .in('event_id', eventIds),
      supabase
        .from('contracts')
        .select(CONTRACTS_SELECT)
        .in('event_id', eventIds),
      supabase
        .from('repertoire_config')
        .select(REPERTOIRE_CONFIG_SELECT)
        .in('event_id', eventIds),
      supabase
        .from('repertoire_items')
        .select(REPERTOIRE_ITEMS_SELECT)
        .in('event_id', eventIds)
        .order('item_order', { ascending: true }),
    ]);

    const firstError = [
      scalesResult.error,
      memberInvitesResp.error,
      precontractsResp.error,
      contractsResp.error,
      repertoireConfigsResp.error,
      repertoireItemsResp.error,
    ].find(Boolean);
    if (firstError) throw firstError;

    const scales = scalesResult.scales;
    const personalInvites = asArray(memberInvitesResp.data);
    const personalInviteByEventId = new Map();
    for (const invite of personalInvites) {
      const eventId = String(invite?.event_id || '').trim();
      if (eventId && !personalInviteByEventId.has(eventId)) {
        personalInviteByEventId.set(eventId, invite);
      }
    }
    const scaleByEventId = new Map();
    const ownScaleByEventId = new Map();
    const contactId = auth.contact?.id || auth.userId;
    for (const row of scales) {
      const eventId = String(row?.event_id || '').trim();
      scaleByEventId.set(eventId, row);
      if (!ownScaleByEventId.has(eventId) && String(row?.musician_id || '') === String(contactId)) {
        ownScaleByEventId.set(eventId, row);
      }
    }

    // Global agenda must not erase the member's original requests/history.
    // For events where the member has a real invite, preserve that invite and its status.
    // Only synthesize a confirmed row for events unrelated to the member's personal invite history.
    const invites = events.map((event) => {
      const eventId = String(event?.id || '').trim();
      const personalInvite = personalInviteByEventId.get(eventId);
      if (personalInvite) {
        const ownScale = ownScaleByEventId.get(eventId);
        const scaleStatus = String(ownScale?.status || '').trim().toLowerCase();
        const effectiveInvite =
          scaleStatus === 'confirmed' &&
          String(personalInvite?.status || '').trim().toLowerCase() !== 'confirmed'
            ? {
                ...personalInvite,
                status: 'confirmed',
                responded_at: ownScale?.confirmed_at || personalInvite?.responded_at || null,
              }
            : personalInvite;
        return {
          ...effectiveInvite,
          events: event,
          source_flags: {
            globalAgenda: true,
            personalInvite: true,
            adminPreview: auth.canAdminWorkspace === true,
            delegatedAgendaViewer: auth.delegatedAgendaViewer === true,
          },
        };
      }

      const scaleRow = scaleByEventId.get(eventId) || null;
      return {
        id: `global-event-${event.id}`,
        event_id: event.id,
        contact_id: auth.contact?.id || auth.userId,
        suggested_role_name:
          scaleRow?.role || scaleRow?.snapshot_name || scaleRow?.musician_name || '',
        message: scaleRow?.notes || '',
        status: 'confirmed',
        sent_at: event?.created_at || null,
        responded_at: event?.created_at || null,
        created_at: event?.created_at || null,
        events: event,
        source_flags: {
          globalAgenda: true,
          personalInvite: false,
          adminPreview: auth.canAdminWorkspace === true,
          delegatedAgendaViewer: auth.delegatedAgendaViewer === true,
        },
      };
    });

    return privateResponse({
      ok: true,
      workspaceId: auth.workspaceId,
      userId: auth.userId,
      delegatedAgendaViewer: auth.delegatedAgendaViewer === true,
      ...(compact ? {} : { events }),
      scales,
      invites,
      precontracts: asArray(precontractsResp.data),
      contracts: asArray(contractsResp.data),
      repertoireConfigs: asArray(repertoireConfigsResp.data),
      repertoireItems: asArray(repertoireItemsResp.data),
    });
  } catch (error) {
    console.error('[MEMBER_GLOBAL_DASHBOARD][ERROR]', {
      message: error?.message,
      code: error?.code,
      details: error?.details,
    });

    return NextResponse.json(
      { ok: false, error: error?.message || 'Não foi possível carregar a agenda global.' },
      { status: 500 }
    );
  }
}
