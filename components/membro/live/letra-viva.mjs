// Live · Letra viva: regras puras (sem React, sem DOM) usadas pelo MemberLive e pelos testes.
// Rolagem automática, gesto de borda/deslize, quando os controles podem sumir, leitura da letra/cifra,
// trilho do cortejo e preferências guardadas no aparelho.

/* ---------- rolagem automática ---------- */
// px/s por nível (o nível aparece como número na tela). O nível 4 ≈ a rolagem fixa antiga (1 px a cada 45 ms ≈ 22 px/s).
export const AUTO_SPEEDS = Object.freeze([8, 12, 16, 22, 30, 40, 54]);
export const AUTO_DEFAULT = 4;
export const clampSpeed = (level) => {
  const n = Math.round(Number(level));
  return Number.isFinite(n) ? Math.min(AUTO_SPEEDS.length, Math.max(1, n)) : AUTO_DEFAULT;
};
export const speedPx = (level) => AUTO_SPEEDS[clampSpeed(level) - 1];
// Avança a posição desejada (fracionária) pelo tempo do quadro. Quadro longo (aba em segundo plano, travada) não vira salto.
export function autoScrollAdvance(target, dtMs, pxPerSec) {
  const dt = Math.min(100, Math.max(0, Number(dtMs) || 0));
  return target + (dt / 1000) * pxPerSec;
}
// Alguém (dedo, roda, teclado, restauração) moveu a página: a rolagem continua de onde a página está.
export const movedExternally = (actual, lastWritten) => Math.abs(actual - lastWritten) > 2;
export const reachedEnd = (target, maxScroll) => target >= maxScroll - 1;

/* ---------- gesto: bordas e deslize ---------- */
export const EDGE_FRACTION = 0.22;
// Limite em px: a borda não invade a letra (um toque no meio do verso não troca de música).
export const EDGE_MAX = 48;
// -1 = borda esquerda (anterior), 1 = borda direita (próxima), 0 = meio.
export function edgeZone(x, width, fraction = EDGE_FRACTION) {
  if (!(width > 0) || !Number.isFinite(x)) return 0;
  const z = Math.min(width * fraction, EDGE_MAX);
  if (x < z) return -1;
  if (x > width - z) return 1;
  return 0;
}
// Deslize horizontal claro e rápido: dedo para a esquerda = próxima (1), para a direita = anterior (-1).
export function swipeDirection({ dx, dy, dt }) {
  if (!(Math.abs(dx) > 64) || Math.abs(dx) <= Math.abs(dy) * 1.7 || !(dt < 700)) return 0;
  return dx < 0 ? 1 : -1;
}
// Puxar para baixo no topo da página abre o roteiro.
export const PULL_THRESHOLD = 90;
export const pullProgress = (dy) => Math.max(0, Math.min(1, (Number(dy) || 0) / PULL_THRESHOLD));

/* ---------- controles que somem ---------- */
export const CHROME_IDLE_MS = 3000;
// Nunca some com folha/formulário aberto, com aviso de recusa não lido, com o foco do teclado nos controles,
// com a preparação/busca por cima ou quando a pessoa desligou o recolhimento automático.
export function canHideChrome({ autoHide = true, manual = false, sheetOpen = false, refusalUnread = false, keyboardInDock = false, overlay = false } = {}) {
  if (sheetOpen || refusalUnread || overlay || keyboardInDock) return false;
  return manual || autoHide;
}

/* ---------- leitura ---------- */
const CHORD = /^[A-G](?:#|b)?(?:maj|min|dim|aug|sus|add|m|M|º|°|\+)?[0-9]{0,2}(?:\([^)\s]{1,12}\))?(?:(?:maj|sus|add|b|#)?[0-9]{1,2})*(?:\/[A-G](?:#|b)?)?$/;
const FILLER = /^(?:\||\|\||-+|x\d+|\(?\d+x\)?|%|\/|\.{1,3}|N\.C\.?)$/i;
export const isChordToken = (tok) => CHORD.test(tok);
export function isChordLine(line) {
  const toks = String(line || '').trim().split(/\s+/).filter(Boolean);
  return toks.length > 0 && toks.some(isChordToken) && toks.every((t) => isChordToken(t) || FILLER.test(t));
}
// "# Refrão" ou "[Refrão]" (quando o conteúdo não é um acorde) viram rótulo de seção.
export function sectionLabel(line) {
  const t = String(line || '').trim();
  if (t.startsWith('#')) return t.replace(/^#+/, '').trim() || null;
  const m = /^\[([^\]]{2,40})\]:?$/.exec(t);
  if (m && !isChordToken(m[1].trim()) && /[a-zà-ú]{3}/i.test(m[1])) return m[1].trim();
  return null;
}
// Letra → estrofes {section, lines:[{text, i}]}; i conta só versos (para acender a linha).
export function parseLyrics(text) {
  const blocks = []; let block = null; let i = 0;
  for (const raw of String(text || '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) { block = null; continue; }
    const sec = sectionLabel(line);
    if (sec) { block = { section: sec, lines: [] }; blocks.push(block); continue; }
    if (!block) { block = { section: '', lines: [] }; blocks.push(block); }
    block.lines.push({ text: line, i: i++ });
  }
  return blocks;
}
// Acordes por cima da letra (arquivo alinhado por espaços): cada acorde fica sobre a sílaba da mesma coluna.
export function pairChords(chordLine, lyric) {
  const segs = []; const re = /\S+/g; const pos = []; let m;
  while ((m = re.exec(chordLine))) pos.push([m.index, m[0]]);
  if (!pos.length) return [{ chord: '', text: lyric }];
  const head = lyric.slice(0, pos[0][0]);
  if (head) segs.push({ chord: '', text: head });
  pos.forEach(([p, chord], k) => { segs.push({ chord, text: lyric.slice(p, k + 1 < pos.length ? pos[k + 1][0] : undefined) }); });
  return segs;
}
// Cifra → linhas tipadas. "acordes" = linha só de acordes (vira fichas); "inline" = acorde sobre a sílaba
// (ChordPro [C]texto ou linha de acordes seguida da linha de letra); "texto" = o resto, preservado.
export function parseChords(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map((raw) => raw.replace(/\s+$/, ''));
  const out = [];
  for (let k = 0; k < lines.length; k++) {
    const line = lines[k];
    if (!line.trim()) { out.push({ type: 'vazio' }); continue; }
    const sec = sectionLabel(line);
    if (sec) { out.push({ type: 'secao', text: sec }); continue; }
    if (isChordLine(line)) {
      const lyric = lines[k + 1];
      if (lyric && lyric.trim() && !isChordLine(lyric) && !sectionLabel(lyric) && !/\[[^\]]+\]/.test(lyric)) { out.push({ type: 'inline', segs: pairChords(line, lyric) }); k++; continue; }
      out.push({ type: 'acordes', text: line, chords: line.trim().split(/\s+/) }); continue;
    }
    if (/\[[^\]]+\]/.test(line)) {
      const segs = []; const re = /\[([^\]]+)\]/g; let last = 0; let cur = { chord: '', text: '' }; let m;
      while ((m = re.exec(line))) {
        cur.text += line.slice(last, m.index);
        if (cur.chord || cur.text) segs.push(cur);
        cur = { chord: m[1].trim(), text: '' };
        last = re.lastIndex;
      }
      cur.text += line.slice(last);
      if (cur.chord || cur.text) segs.push(cur);
      if (segs.some((s) => s.chord && isChordToken(s.chord))) {
        if (segs.every((s) => !s.text.trim())) out.push({ type: 'acordes', text: line, chords: segs.map((s) => s.chord).filter(Boolean) });
        else out.push({ type: 'inline', segs });
        continue;
      }
    }
    out.push({ type: 'texto', text: line });
  }
  return out;
}

/* ---------- trilho do cortejo ---------- */
const SECTIONS = { antessala: 'Antessala', cortejo: 'Cortejo', cerimonia: 'Cerimônia', saida: 'Saída', receptivo: 'Receptivo' };
export function sectionKey(value) {
  const n = String(value ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (n === 'antesala' || n === 'ante_sala' || n === 'ante-sala') return 'antessala';
  if (n === 'recepcao' || n === 'reception') return 'receptivo';
  return SECTIONS[n] ? n : 'outro';
}
const DESCS = { antessala: 'Chegada dos convidados', cortejo: 'Entradas', cerimonia: 'Rito', saida: 'Saída dos noivos', receptivo: 'Recepção' };
export const sectionDesc = (value) => DESCS[sectionKey(value)] || '';
export function sectionName(value) {
  const k = sectionKey(value);
  if (k !== 'outro') return SECTIONS[k];
  const raw = String(value ?? '').trim().replace(/[_-]+/g, ' ');
  return raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : 'Roteiro';
}
// Grupos consecutivos por momento: um tique por música, na ordem do roteiro.
export function railGroups(tracks) {
  const groups = []; let g = null;
  (tracks || []).forEach((t, i) => {
    const key = sectionKey(t?.section);
    if (!g || g.key !== key) { g = { key, name: sectionName(t?.section), items: [] }; groups.push(g); }
    g.items.push(i);
  });
  return groups;
}
// Posição da música dentro do próprio momento: {pos, of}.
export function positionInSection(tracks, index) {
  const list = tracks || []; const t = list[index];
  if (!t) return { pos: 0, of: 0 };
  const key = sectionKey(t.section);
  let start = index; while (start > 0 && sectionKey(list[start - 1]?.section) === key) start--;
  let end = index; while (end < list.length - 1 && sectionKey(list[end + 1]?.section) === key) end++;
  return { pos: index - start + 1, of: end - start + 1 };
}
export const tickState = (i, current) => (i < current ? 'passou' : i === current ? 'agora' : 'vem');
// Direção da troca de música: 1 = veio da direita (próxima), -1 = da esquerda (anterior), 0 = sem animação.
export const changeDirection = (prev, next) => (prev < 0 || next < 0 || prev === next ? 0 : next > prev ? 1 : -1);

/* ---------- preferências e linha acesa (por conta, no aparelho) ---------- */
export const FONT_MIN = 20, FONT_MAX = 52, FONT_DEFAULT = 28;
export const clampFont = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(FONT_MAX, Math.max(FONT_MIN, n)) : FONT_DEFAULT; };
export const prefsKey = (userId) => 'harmonics:live-prefs:v1:' + userId;
export const litKey = (userId, eventId) => 'harmonics:live-linha:v1:' + userId + ':' + eventId;
export function readPrefs(storage, userId) {
  const out = { font: null, speed: AUTO_DEFAULT, tab: null, autoHide: true, hint: true };
  try {
    const p = JSON.parse(storage?.getItem(prefsKey(userId)) || 'null');
    if (!p || typeof p !== 'object') return out;
    if (p.font != null) out.font = clampFont(p.font);
    if (p.speed != null) out.speed = clampSpeed(p.speed);
    if (p.tab === 'lyrics' || p.tab === 'chords') out.tab = p.tab;
    if (p.autoHide === false) out.autoHide = false;
    if (p.hint === false) out.hint = false;
  } catch {}
  return out;
}
export function writePrefs(storage, userId, patch) {
  try {
    const cur = JSON.parse(storage?.getItem(prefsKey(userId)) || 'null') || {};
    const next = { ...cur, ...patch };
    if (next.tab !== 'lyrics' && next.tab !== 'chords') delete next.tab; // "Notas" não vira padrão de abertura
    storage?.setItem(prefsKey(userId), JSON.stringify(next));
    return next;
  } catch { return null; }
}
export function readLit(storage, userId, eventId) {
  try { const m = JSON.parse(storage?.getItem(litKey(userId, eventId)) || 'null'); return m && typeof m === 'object' ? m : {}; } catch { return {}; }
}
// Tocar de novo no verso aceso apaga a marca.
export function toggleLit(map, trackId, index) {
  const next = { ...(map || {}) };
  if (next[trackId] === index) delete next[trackId]; else next[trackId] = index;
  return next;
}
export function writeLit(storage, userId, eventId, map) {
  try { if (map && Object.keys(map).length) storage?.setItem(litKey(userId, eventId), JSON.stringify(map)); else storage?.removeItem(litKey(userId, eventId)); } catch {}
}
