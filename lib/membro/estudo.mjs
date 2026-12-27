// Central de estudo: letras, cifras e observações saem do MESMO acervo do Harmonics Live (live_song_materials, por música e
// workspace), lido pela mesma rota e com a mesma autorização (GET /api/membro/live/[id]: escala confirmada ou responsável).
// Editar segue a regra atual do Live: só quem pode conduzir (canControl). Nada é duplicado: o Live lê o que se salva aqui.
import { songKey } from '../live/session.mjs';

export const KINDS = Object.freeze({ letra: 'lyrics', cifra: 'chords', notas: 'notes' });
export const MAX_MATERIAL = 30000;

export function estudoDoLive(json) {
  const tracks = Array.isArray(json?.session?.tracks) ? json.session.tracks : [];
  const mats = json?.materials && typeof json.materials === 'object' ? json.materials : {};
  const porItem = {};
  for (const t of tracks) {
    if (!t?.id) continue;
    const m = mats[songKey(t)] || {};
    porItem[String(t.id)] = { letra: String(m.lyrics || ''), cifra: String(m.chords || ''), notas: String(m.notes || ''), tom: String(t.key || '') };
  }
  return { pode: json?.canControl === true, porItem, papel: String(json?.role || '') };
}

export function validaMaterial(tipo, texto) {
  if (!KINDS[tipo]) return 'Tipo de material inválido.';
  const t = typeof texto === 'string' ? texto : '';
  if (!t.trim()) return 'Escreva o conteúdo antes de salvar.';
  if (t.length > MAX_MATERIAL) return 'Texto longo demais (máximo de 30 mil caracteres).';
  return '';
}
