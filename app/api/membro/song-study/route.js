import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { resolveOwnAvailabilityContact } from '@/lib/contacts/availability-server';
import { parseStudyItems } from '@/lib/membro/song-study.mjs';

// Marcas de "estudada" do próprio membro. O contato vem sempre da sessão verificada, nunca do pedido.
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
const PAGINA = 1000, MAX_LINHAS = 10000;
const reply = (body, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
async function comContato(request, write, fn) {
  try {
    const db = getSupabaseAdmin(); const auth = await resolveOwnAvailabilityContact(db, request, { write });
    if (!auth.contact) return reply({ ok: false, error: 'Acesso exclusivo ao titular do contato ativo.' }, auth.status || 403);
    return await fn(db, auth.contact);
  } catch (error) { console.warn('[MEMBER_SONG_STUDY]', error?.code || 'operation_failed'); return reply({ ok: false, error: 'Não foi possível sincronizar as músicas estudadas agora.' }, 503); }
}
export async function GET(request) {
  return comContato(request, false, async (db, contact) => {
    const rows = [];
    for (let de = 0; de < MAX_LINHAS; de += PAGINA) {
      const { data, error } = await db.from('member_song_study').select('event_id,song_key,studied,changed_at').eq('contact_id', contact.id).order('event_id').order('song_key').range(de, de + PAGINA - 1);
      if (error) throw error;
      rows.push(...(data || [])); if ((data || []).length < PAGINA) break;
    }
    return reply({ ok: true, rows });
  });
}
export async function POST(request) {
  return comContato(request, true, async (db, contact) => {
    const items = parseStudyItems(await request.json().catch(() => null));
    if (!items) return reply({ ok: false, error: 'Marcações inválidas.' }, 400);
    const { data, error } = await db.rpc('member_song_study_put', { p_contact_id: contact.id, p_items: items });
    if (error) throw error;
    return reply({ ok: true, saved: data ?? 0 });
  });
}
