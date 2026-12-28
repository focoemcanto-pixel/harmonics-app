// Fotos da escala no Portal do Membro (pedido 2 da revisão de 26/12): quem já pode ler a escala (rota by-client, mesma
// autorização) recebe também a foto de cada colega, por URL assinada curta do bucket privado contact-avatars.
// Só caminhos montados pelo servidor (workspace do evento + id do contato da escala); nada vem do cliente.
import { AVATAR_BUCKET, UUID, contactAvatarPath } from '../contacts/avatar-policy.mjs';

export const FOTO_TTL_S = 3600;
export async function withRosterPhotos(db, workspaceId, musicians = []) {
  // só identidades válidas (a política recusa outras): um id estranho nunca derruba a escala
  const ids = UUID.test(String(workspaceId)) ? [...new Set(musicians.map((m) => String(m.musician_id || '')).filter((id) => UUID.test(id)))] : [];
  if (!ids.length) return musicians;
  const paths = ids.map((id) => contactAvatarPath(workspaceId, id));
  let assinadas = [];
  try {
    const r = await db.storage.from(AVATAR_BUCKET).createSignedUrls(paths, FOTO_TTL_S);
    assinadas = Array.isArray(r?.data) ? r.data : [];
  } catch { assinadas = []; } // sem foto enviada não impede a escala nem a foto da conta
  const porId = new Map(); ids.forEach((id, i) => { const s = assinadas[i]; if (s && !s.error && s.signedUrl) porId.set(id, s.signedUrl); });
  // sem foto enviada pelo Perfil: a foto da conta Google com que o próprio membro entra (pedido do dono em 27/12)
  const faltam = ids.filter((id) => !porId.has(id));
  if (faltam.length) { try { (await fotosDaConta(db, workspaceId, faltam)).forEach((url, id) => porId.set(id, url)); } catch { /* fica nas iniciais */ } }
  return musicians.map((m) => (porId.has(String(m.musician_id)) ? { ...m, photo_url: porId.get(String(m.musician_id)) } : m));
}

// Foto da conta (Google) do contato, casada pelo e-mail do cadastro no mesmo workspace. Só URL https do Google.
const GOOGLE_FOTO = /^https:\/\/[a-z0-9.-]+\.googleusercontent\.com\//i;
const CONTAS_TTL_MS = 10 * 60 * 1000;
let contas = { ate: 0, porEmail: new Map() };
export function fotoGoogle(meta) {
  const u = String(meta?.avatar_url || meta?.picture || '').trim();
  return GOOGLE_FOTO.test(u) && u.length < 600 ? u : '';
}
async function lerContas(db, agora = Date.now()) {
  if (contas.ate > agora) return contas.porEmail;
  const porEmail = new Map();
  for (let page = 1; page <= 5; page++) {
    const r = await db.auth.admin.listUsers({ page, perPage: 1000 });
    const users = r?.data?.users || [];
    users.forEach((u) => { const f = fotoGoogle(u?.user_metadata); if (f && u?.email) porEmail.set(String(u.email).trim().toLowerCase(), f); });
    if (users.length < 1000) break;
  }
  contas = { ate: agora + CONTAS_TTL_MS, porEmail };
  return porEmail;
}
export async function fotosDaConta(db, workspaceId, ids) {
  const out = new Map(); if (!ids.length || !db?.auth?.admin) return out;
  const r = await db.from('contacts').select('id,email').eq('workspace_id', workspaceId).in('id', ids);
  const linhas = Array.isArray(r?.data) ? r.data : []; if (!linhas.length) return out;
  const porEmail = await lerContas(db);
  linhas.forEach((c) => { const f = porEmail.get(String(c?.email || '').trim().toLowerCase()); if (f) out.set(String(c.id), f); });
  return out;
}
export function _limpaCacheContas() { contas = { ate: 0, porEmail: new Map() }; }
