import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { resolveOwnAvailabilityContact } from '@/lib/contacts/availability-server';
import { requireMemberAgendaAccess } from '@/lib/api/require-schedule-manager-access';
import { missingOutfits, outfitsForContact } from '@/lib/outfits/outfit-server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const reply = (body, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
export async function GET(request) {
  try {
    const db = getSupabaseAdmin(); const { contact, status } = await resolveOwnAvailabilityContact(db, request);
    if (!contact) return reply({ ok: false, error: 'Acesso exclusivo ao titular do contato ativo.' }, status || 403);
    const agenda = await requireMemberAgendaAccess({ supabase: db, request, logPrefix: '[MEMBER_OUTFITS]' });
    return reply({ ok: true, outfits: await outfitsForContact(db, contact, { all: agenda.ok === true && agenda.workspaceId === contact.workspace_id }) });
  } catch (error) {
    if (missingOutfits(error)) return reply({ ok: true, outfits: [] });
    console.warn('[MEMBER_OUTFITS]', error?.code || 'operation_failed'); return reply({ ok: false, error: 'Não foi possível carregar os trajes agora.' }, 503);
  }
}
