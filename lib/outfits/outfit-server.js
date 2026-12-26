import { NextResponse } from 'next/server';
import { OUTFIT_BUCKET, memberOutfits } from './outfit-policy.mjs';

export function must({ data, error }) { if (error) throw error; return data; }
export const missingOutfits = (error) => error?.code === '42P01' || error?.code === 'PGRST205'; // migração ainda não aplicada
const FECHADO = ['declined', 'removed', 'cancelled', 'canceled'];

export async function signOutfitImages(db, references, seconds = 3600) {
  const paths = [...new Set(references.map((r) => r.storage_path).filter(Boolean))]; if (!paths.length) return {};
  const rows = must(await db.storage.from(OUTFIT_BUCKET).createSignedUrls(paths, seconds));
  return Object.fromEntries((rows || []).filter((r) => r.signedUrl && !r.error).map((r) => [r.path, r.signedUrl]));
}
// Trajes dos eventos que ESTE contato pode ver: escala ativa ou convite aberto/confirmado; agenda geral só com a permissão atual.
export async function outfitsForContact(db, contact, { all = false } = {}) {
  const outfits = must(await db.from('event_outfits').select('event_id,palette_id,mode,instructions').eq('workspace_id', contact.workspace_id)) || [];
  if (!outfits.length) return [];
  let visiveis = outfits;
  if (!all) {
    const ids = outfits.map((o) => o.event_id); const pode = new Set(), fora = new Set();
    for (let i = 0; i < ids.length; i += 200) {
      const lote = ids.slice(i, i + 200);
      const [escala, convites] = await Promise.all([
        db.from('event_musicians').select('event_id,status,is_active').eq('musician_id', contact.id).in('event_id', lote),
        db.from('invites').select('event_id,status').eq('contact_id', contact.id).in('event_id', lote),
      ]);
      for (const r of must(escala) || []) (r.is_active !== false && !FECHADO.includes(r.status) ? pode : fora).add(r.event_id);
      for (const r of must(convites) || []) if (['pending', 'confirmed'].includes(r.status) && !fora.has(r.event_id)) pode.add(r.event_id); // sair da escala vale mais que o convite antigo
    }
    visiveis = outfits.filter((o) => pode.has(o.event_id));
  }
  if (!visiveis.length) return [];
  const pids = [...new Set(visiveis.map((o) => o.palette_id))];
  const [palettes, references] = await Promise.all([
    db.from('outfit_palettes').select('id,name,colors,mens_items,womens_note').eq('workspace_id', contact.workspace_id).in('id', pids),
    db.from('outfit_references').select('palette_id,kind,status,storage_path,decided_at').eq('workspace_id', contact.workspace_id).eq('status', 'approved').in('palette_id', pids).order('decided_at', { ascending: false }),
  ]).then((r) => r.map(must));
  return memberOutfits({ outfits: visiveis, palettes, references, urls: await signOutfitImages(db, references) });
}

// Erro comum das rotas de traje: nome repetido, migração ausente ou falha passageira.
export function outfitFail(error, onde) {
  console.warn(`[OUTFITS][${onde}]`, error?.code || 'operation_failed');
  const [status, body] = error?.code === '23505' ? [409, { error: 'Já existe uma combinação com esse nome ou um pedido igual na fila.' }]
    : missingOutfits(error) ? [503, { code: 'OUTFITS_DISABLED', error: 'O cadastro de trajes ainda não foi ativado neste ambiente.' }]
      : [503, { error: 'Não foi possível concluir agora. Tente de novo.' }];
  return NextResponse.json({ ok: false, ...body }, { status, headers: { 'Cache-Control': 'private, no-store' } });
}
