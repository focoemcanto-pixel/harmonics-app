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
  } catch { return musicians; } // sem foto não impede a escala
  const porId = new Map(); ids.forEach((id, i) => { const s = assinadas[i]; if (s && !s.error && s.signedUrl) porId.set(id, s.signedUrl); });
  return musicians.map((m) => (porId.has(String(m.musician_id)) ? { ...m, photo_url: porId.get(String(m.musician_id)) } : m));
}
