// Ordem canônica do repertório = a da montagem do cliente (components/cliente/ClienteHome.js, buildItemsPayload):
// blocos na sequência do assistente e, dentro de cada bloco, item_order (que o cliente reinicia por bloco).
// Única fonte para cliente, Admin, Membro, playlist, PDF e Live. Nunca ordenar por título.
export const SECTION_ORDER = Object.freeze(['antessala', 'cortejo', 'cerimonia', 'saida', 'receptivo', 'custom_event', 'custom']);

export function normalizeSection(value) {
  const n = String(value ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (n === 'antesala' || n === 'ante_sala' || n === 'ante-sala') return 'antessala';
  if (n === 'recepcao' || n === 'reception') return 'receptivo';
  return n;
}

// seções desconhecidas vão depois das conhecidas, na ordem em que aparecem
export function sectionRank(value) {
  const i = SECTION_ORDER.indexOf(normalizeSection(value));
  return i < 0 ? SECTION_ORDER.length : i;
}

const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

// sectionOf/orderOf permitem ler linhas cruas (section, item_order) ou já mapeadas (section/momento, ordem).
// Desempate estável: a posição original (nunca id ou título).
export function sortRepertoireItems(rows, { sectionOf = (r) => r?.section, orderOf = (r) => r?.item_order } = {}) {
  const list = Array.isArray(rows) ? rows : [];
  const firstSeen = new Map();
  list.forEach((r) => { const s = normalizeSection(sectionOf(r)); if (!firstSeen.has(s)) firstSeen.set(s, firstSeen.size); });
  return list
    .map((row, index) => ({ row, index, rank: sectionRank(sectionOf(row)), seen: firstSeen.get(normalizeSection(sectionOf(row))), order: num(orderOf(row)) }))
    .sort((a, b) => a.rank - b.rank || (a.rank === SECTION_ORDER.length ? a.seen - b.seen : 0) || a.order - b.order || a.index - b.index)
    .map((x) => x.row);
}

// Próximo item_order dentro do bloco (convenção do cliente: contagem por seção).
export function nextItemOrder(rows, section) {
  const s = normalizeSection(section);
  const inBlock = (Array.isArray(rows) ? rows : []).filter((r) => normalizeSection(r?.section) === s).map((r) => num(r?.item_order));
  return inBlock.length ? Math.max(...inBlock) + 1 : 0;
}
