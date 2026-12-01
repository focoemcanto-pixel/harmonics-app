import { NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/lib/supabase-admin';
import { fetchConfiguredClientSuggestions } from '@/lib/sugestoes/client-suggestions-catalog';

export const dynamic = 'force-dynamic';
const clean = (value) => String(value || '').trim();

async function resolveClientWorkspace(supabase, token, requestedEvent) {
  if (!token) return null;
  // O event_id do navegador não é credencial: sempre derive o evento do token.
  const sources = [
    ['precontracts','public_token','event_id, workspace_id'],
    ['contracts','public_token','event_id, workspace_id, precontract_id'],
    ['repertoire_config','client_public_token','event_id'],
    ['repertoire_tokens','token','event_id, workspace_id, status, expires_at'],
  ];
  for (const [table,column,fields] of sources) {
    const {data:rows,error} = await supabase.from(table).select(fields).eq(column,token).limit(2);
    if (error) throw error;
    if (!rows?.length) continue;
    if (rows.length !== 1) return null;
    const row = rows[0];
    if (table === 'repertoire_tokens' && (['revoked','expired','inactive','cancelled','canceled'].includes(clean(row.status).toLowerCase())
      || (row.expires_at && new Date(row.expires_at).getTime() <= Date.now()))) return null;
    let eventId = clean(row.event_id);
    let workspaceId = clean(row.workspace_id);
    if (!eventId && row.precontract_id) {
      const {data: pre,error: preError} = await supabase.from('precontracts')
        .select('event_id,workspace_id').eq('id',row.precontract_id).maybeSingle();
      if (preError) throw preError;
      eventId = clean(pre?.event_id); workspaceId = clean(pre?.workspace_id) || workspaceId;
    }
    if (requestedEvent && requestedEvent !== eventId) return null;
    if (eventId) {
      const {data:event,error:eventError} = await supabase.from('events')
        .select('workspace_id').eq('id',eventId).maybeSingle();
      if (eventError) throw eventError;
      if (!event?.workspace_id || (workspaceId && workspaceId !== clean(event.workspace_id))) return null;
      return clean(event.workspace_id);
    }
    return workspaceId || null;
  }
  return null;
}

export async function GET(request) {
  try {
    const supabase = getSupabaseAdmin();
    const params = new URL(request.url).searchParams;
    const workspaceId = await resolveClientWorkspace(supabase,clean(params.get('token')),clean(params.get('event_id')));
    if (!workspaceId) return NextResponse.json({ok:false,songs:[],error:'Link de cliente inválido.'},{status:403});
    const songs = await fetchConfiguredClientSuggestions(supabase,{workspaceId});
    return NextResponse.json({ok:true,songs,empty:songs.length===0});
  } catch(error) {
    console.error('[cliente/sugestoes] falha ao carregar catálogo',error?.code || error?.message);
    return NextResponse.json({ok:false,songs:[],error:'Não foi possível carregar sugestões no momento.'},{status:500});
  }
}
