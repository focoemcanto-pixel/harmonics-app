// Cortejo Amethyst: regras puras da cena "data é movimento" (sem DOM). Cada dia da semana (seg..dom)
// é um ponto fixo da sequência real de quadros; a posição é determinística e reversível.
export const FRAMES = 97;
export const FRAME_BASE = '/membro/cortejo/';
export const frameUrl = i => `${FRAME_BASE}q${String(i + 1).padStart(3, '0')}.webp`;
export const targetFrame = k => k / 6 * (FRAMES - 1);
export const keyFrames = () => [0, 1, 2, 3, 4, 5, 6].map(k => Math.round(targetFrame(k)));
const pad = n => String(n).padStart(2, '0');
export const isoOf = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const dateOf = iso => new Date(iso + 'T12:00:00Z');
export function addDays(iso, n) { const d = dateOf(iso); d.setUTCDate(d.getUTCDate() + n); return isoOf(d); }
export const weekIndex = iso => (dateOf(iso).getUTCDay() + 6) % 7;
export const mondayOf = iso => addDays(iso, -weekIndex(iso));
export const weekOf = iso => Array.from({ length: 7 }, (_, i) => addDays(mondayOf(iso), i));
// Quadros que devem estar decodificados: os 7 quadros-chave e, fora do modo leve, uma janela ao redor do alvo.
export function wantedFrames(target, { light = false, window = 7 } = {}) {
  const set = new Set(keyFrames());
  if (!light) { const p = Math.round(target); for (let i = Math.max(0, p - window); i <= Math.min(FRAMES - 1, p + window); i++) set.add(i); }
  return set;
}
// Sem campo de tipo de evento no banco: a cena de cortejo só aparece quando o dia tem evento e nenhum deles
// é claramente de outra ocasião. Não se presume noiva: dia com evento não casamento usa a cena neutra.
const OTHER = /\b(formatura|anivers[aá]rio|15 anos|debutante|corporativ|empresa|confraterniza|missa|culto|coral|batizado|recital|concerto|show|palestra|congresso|feira|inaugura)/i;
const norm = v => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
export const looksLikeWedding = item => !OTHER.test(norm([item?.clientName, item?.observations].join(' ')));
export function sceneForDay(events = []) {
  return events.length && !events.some(looksLikeWedding) ? 'neutro' : 'cortejo';
}
