// Trajes: regras puras (validação, combinações iniciais, o que o membro vê e o texto do gerador de referência).
import { UUID } from '../contacts/avatar-policy.mjs';
export const OUTFIT_BUCKET = 'outfit-references';
export const OUTFIT_IMAGE_MAX = 512 * 1024;
export const OUTFIT_KINDS = ['masculino', 'feminino'];
const txt = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// Combinações pedidas pelo proprietário (instruções c04893aa e 4e75c559). O Admin importa com um toque e edita como quiser.
export const OUTFIT_PRESETS = [
  { name: 'Branco e bege', colors: [{ name: 'Branco', hex: '#F6F4EF' }, { name: 'Bege', hex: '#D9C4A3' }], mens_items: ['Camisa social branca', 'Calça bege', 'Cinto marrom', 'Sapato social marrom'] },
  { name: 'Preto total', colors: [{ name: 'Preto', hex: '#141414' }], mens_items: ['Camisa social preta', 'Calça preta', 'Cinto preto', 'Sapato social preto'] },
  { name: 'Preto e branco', colors: [{ name: 'Preto', hex: '#141414' }, { name: 'Branco', hex: '#F6F4EF' }], mens_items: ['Camisa social branca', 'Calça preta', 'Cinto preto', 'Sapato social preto'] },
  { name: 'Branco', colors: [{ name: 'Branco', hex: '#F6F4EF' }, { name: 'Off-white', hex: '#E9E2D3' }], mens_items: ['Camisa social branca', 'Calça off-white', 'Cinto claro', 'Sapato social claro'] },
  { name: 'Azul-marinho e preto', colors: [{ name: 'Azul-marinho', hex: '#1E2B4A' }, { name: 'Preto', hex: '#141414' }], mens_items: ['Camisa social azul-marinho', 'Calça preta', 'Cinto preto', 'Sapato social preto'] },
  { name: 'Azul-marinho e bege', colors: [{ name: 'Azul-marinho', hex: '#1E2B4A' }, { name: 'Bege', hex: '#D9C4A3' }], mens_items: ['Camisa social azul-marinho', 'Calça bege', 'Cinto marrom', 'Sapato social marrom'] },
  { name: 'Azul-claro e bege', colors: [{ name: 'Azul-claro', hex: '#B9D3EA' }, { name: 'Bege', hex: '#D9C4A3' }], mens_items: ['Camisa social azul-clara', 'Calça bege', 'Cinto marrom', 'Sapato social marrom'] },
].map((p) => ({ ...p, womens_note: 'Livre dentro da paleta: vestido, macacão, saia ou conjunto.' }));

// Devolve { value } ou { error } com a frase que a tela mostra.
export function parsePalette(body) {
  const name = txt(body?.name, 61); if (name.length < 2 || name.length > 60) return { error: 'Dê um nome de 2 a 60 letras para a combinação.' };
  if (!Array.isArray(body?.colors) || !body.colors.length || body.colors.length > 5) return { error: 'Escolha de 1 a 5 cores.' };
  const colors = body.colors.map((c) => ({ name: txt(c?.name, 40), hex: String(c?.hex || '').trim().toUpperCase() }));
  if (colors.some((c) => !c.name || !/^#[0-9A-F]{6}$/.test(c.hex))) return { error: 'Toda cor precisa de nome e tom.' };
  if (new Set(colors.map((c) => c.hex)).size !== colors.length) return { error: 'Há duas cores iguais na combinação.' };
  const mens = body?.mens_items ?? []; if (!Array.isArray(mens) || mens.length > 6) return { error: 'Liste até 6 peças masculinas.' };
  return { value: { name, colors, mens_items: mens.map((m) => txt(m, 60)).filter(Boolean), womens_note: txt(body?.womens_note, 300) } };
}
export function parseEventOutfit(body) {
  if (body?.palette_id === null) return { value: null }; // tirar o traje do evento
  if (!UUID.test(String(body?.palette_id || ''))) return { error: 'Escolha uma combinação.' };
  if (!['obrigatorio', 'referencia'].includes(body?.mode)) return { error: 'Diga se o traje é obrigatório ou só referência.' };
  const instructions = String(body?.instructions ?? '').trim(); if (instructions.length > 1000) return { error: 'As instruções podem ter no máximo 1.000 letras.' };
  return { value: { palette_id: body.palette_id, mode: body.mode, instructions } };
}
export function imageType(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 100 || bytes.length > OUTFIT_IMAGE_MAX) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9) return { mime: 'image/jpeg', ext: 'jpg' };
  const a = (i) => String.fromCharCode(...bytes.subarray(i, i + 4));
  return a(0) === 'RIFF' && a(8) === 'WEBP' ? { mime: 'image/webp', ext: 'webp' } : null;
}

// O que o portal do membro recebe: só a paleta do evento e só imagem APROVADA. Nada de fila, recusas ou autoria.
export function memberOutfits({ outfits = [], palettes = [], references = [], urls = {} }) {
  const p = new Map(palettes.map((x) => [x.id, x]));
  return outfits.filter((o) => p.has(o.palette_id)).map((o) => {
    const x = p.get(o.palette_id); const imagens = {};
    for (const r of references) if (r.palette_id === x.id && r.status === 'approved' && r.storage_path && urls[r.storage_path] && !imagens[r.kind]) imagens[r.kind] = urls[r.storage_path];
    return { event_id: o.event_id, mode: o.mode, instructions: o.instructions, palette: { id: x.id, name: x.name, colors: x.colors, mens_items: x.mens_items, womens_note: x.womens_note }, imagens };
  });
}

// Texto do gerador (Z-Image, em inglês). Fiel às peças cadastradas; ninguém identificável, sem texto nem marca.
const EN = [[/camisa social/i, 'long-sleeve button-up dress shirt'], [/camisa/i, 'button-up shirt'], [/cal[çc]a/i, 'tailored trousers'], [/cinto/i, 'leather belt'], [/sapato social/i, 'leather dress shoes'], [/sapato/i, 'leather shoes'], [/palet[óo]|blazer/i, 'blazer'], [/colete/i, 'waistcoat'], [/gravata/i, 'necktie']];
const COR = [[/azul[- ]?marinho/i, 'navy blue'], [/azul[- ]?clar[oa]/i, 'light blue'], [/off[- ]?white/i, 'off-white'], [/branc[oa]/i, 'white'], [/pret[oa]/i, 'black'], [/bege/i, 'beige'], [/marrom/i, 'brown'], [/clar[oa]/i, 'light beige'], [/cinza/i, 'gray'], [/creme/i, 'cream'], [/vinho|bord[ôo]/i, 'burgundy'], [/verde/i, 'green'], [/rosa|ros[ée]/i, 'rose'], [/lil[áa]s/i, 'lilac'], [/dourad[oa]/i, 'gold']];
// cor em inglês e sem código: código ou palavra em português no pedido podem virar letra desenhada na imagem
const corEn = (c) => (COR.find(([re]) => re.test(c.name)) || [])[1] || c.name.toLowerCase();
export function outfitItemEn(item) {
  const peca = EN.find(([re]) => re.test(item)); const cor = COR.find(([re]) => re.test(item));
  return peca ? [cor && cor[1], peca[1]].filter(Boolean).join(' ') : `garment described in Portuguese as "${item}"`;
}
export function outfitPrompt(palette, kind) {
  const base = 'Photorealistic full-length fashion lookbook photograph, vertical, for professional wedding musicians. Seamless warm light gray studio backdrop, soft even daylight, true-to-life fabric color and texture, sharp focus on the clothes, whole outfit visible from neck to shoes. Framed from the neck down: no face visible. No text, no letters, no logos, no watermark.';
  const cores = palette.colors.map(corEn).join(', ');
  if (kind === 'masculino') {
    const itens = palette.mens_items.length ? palette.mens_items.map(outfitItemEn).join(', ') : 'tailored shirt, trousers, belt and leather dress shoes';
    return `${base} One adult man standing relaxed, wearing exactly: ${itens}. No tie and no jacket unless listed. Color palette strictly limited to ${cores} plus the leather accessories.`;
  }
  return `${base} The top edge of the image cuts at the collarbones: heads are completely outside the frame. Four adult women standing side by side with space between them, filling the frame from collarbone to shoes, each in a different elegant modest outfit, from left to right: a sleeved midi dress; a one-piece wide-leg jumpsuit with a waist belt; a long flowing skirt with a blouse; a matching two-piece set of tunic top and trousers. No blazers. Every garment uses only these colors: ${cores}. Elegant neutral heels.`;
}
