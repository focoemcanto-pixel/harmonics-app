import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OUTFIT_PRESETS, parsePalette, parseEventOutfit, imageType, memberOutfits, outfitPrompt } from '../lib/outfits/outfit-policy.mjs';
import { createRealCore } from '../lib/membro/amethyst-nucleo.mjs';
const ler = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8'); const P = '33333333-3333-4333-8333-333333333333', E = '11111111-1111-4111-8111-111111111111';

test('as combinações iniciais passam na própria validação e trazem as peças pedidas', () => {
  for (const p of OUTFIT_PRESETS) assert.deepEqual(parsePalette(p).value, p);
  assert.deepEqual(OUTFIT_PRESETS[0].mens_items, ['Camisa social branca', 'Calça bege', 'Cinto marrom', 'Sapato social marrom']);
  assert.equal(new Set(OUTFIT_PRESETS.map((p) => p.name)).size, OUTFIT_PRESETS.length);
});
test('validação de combinação e de traje do evento', () => {
  const ok = OUTFIT_PRESETS[0];
  for (const ruim of [null, { ...ok, name: 'A' }, { ...ok, colors: [] }, { ...ok, colors: [{ name: 'X', hex: 'red' }] }, { ...ok, colors: [ok.colors[0], ok.colors[0]] }, { ...ok, mens_items: Array(7).fill('Calça') }]) assert.ok(parsePalette(ruim).error);
  assert.deepEqual(parseEventOutfit({ palette_id: null }), { value: null });
  assert.ok(parseEventOutfit({ palette_id: P }).error); assert.ok(parseEventOutfit({ palette_id: 'x', mode: 'obrigatorio' }).error);
  assert.equal(parseEventOutfit({ palette_id: P, mode: 'referencia', instructions: ' Sem gravata ' }).value.instructions, 'Sem gravata');
});
test('imagem: só WebP/JPEG de verdade', () => {
  const w = new Uint8Array(200); w.set([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80]); assert.equal(imageType(w).ext, 'webp');
  assert.equal(imageType(new TextEncoder().encode('<svg onload=x>'.padEnd(200))), null); assert.equal(imageType(new Uint8Array(600 * 1024)), null);
});
test('o membro só recebe imagem aprovada, nunca fila, recusa ou autoria', () => {
  const pal = { id: P, ...OUTFIT_PRESETS[0], created_by: 'admin' }; const r = (kind, status, storage_path) => ({ palette_id: P, kind, status, storage_path, decided_by: 'admin' });
  const [o] = memberOutfits({ outfits: [{ event_id: E, palette_id: P, mode: 'obrigatorio', instructions: '' }, { event_id: E, palette_id: 'outra' }], palettes: [pal], references: [r('masculino', 'pending', 'a'), r('feminino', 'approved', 'b'), r('feminino', 'rejected', 'c')], urls: { a: 'A', b: 'B', c: 'C' } });
  assert.deepEqual(o.imagens, { feminino: 'B' }); assert.ok(!JSON.stringify(o).includes('admin'));
});
test('texto do gerador: peças cadastradas em inglês, sem rosto, sem código de cor nem português', () => {
  const m = outfitPrompt(OUTFIT_PRESETS[0], 'masculino'); assert.match(m, /white long-sleeve button-up dress shirt, beige tailored trousers, brown leather belt, brown leather dress shoes/); assert.match(m, /no face visible/);
  for (const p of OUTFIT_PRESETS) for (const k of ['masculino', 'feminino']) assert.doesNotMatch(outfitPrompt(p, k), /#|[ãçéáõ]|Camisa|Portuguese/);
  assert.match(outfitPrompt(OUTFIT_PRESETS[6], 'masculino'), /light blue long-sleeve/);
});
test('núcleo do portal: traje real no formato do artefato; sem cadastro continua vazio', () => {
  const base = { member: { id: 'm', workspace_id: 'w', name: 'Bia' }, agendaItems: [{ eventId: E, inviteStatus: 'confirmed', eventDate: '2099-01-10', eventTime: '16:00', clientName: 'Ana' }] };
  const c = createRealCore({ ...base, trajes: [{ event_id: E, mode: 'obrigatorio', instructions: 'Sem gravata', palette: { id: P, ...OUTFIT_PRESETS[0] }, imagens: {} }] }, {}, null);
  const t = c.traje(c.ev(E)); assert.equal(t.p.nome, 'Branco e bege'); assert.deepEqual(t.p.cores[1], ['Bege', '#D9C4A3']); assert.equal(t.tipo, 'obrigatorio'); assert.equal(c.podeTrajes(), false);
  const v = createRealCore(base, {}, null); assert.equal(v.traje(v.ev(E)), null);
});
test('rotas: edição só da administração; aprovar nunca pela chave interna; banco fechado', () => {
  for (const f of ['app/api/outfits/palettes/route.js', 'app/api/outfits/palettes/[id]/route.js', 'app/api/events/[id]/outfit/route.js']) { const s = ler(f); assert.ok(s.includes('guardWorkspaceAdmin(request')); assert.ok(!/ScheduleManager|Internal|body\??\.workspace/.test(s), f); }
  const ref = ler('app/api/outfits/references/[id]/route.js'); assert.ok(ref.slice(ref.indexOf('export async function PATCH')).includes('guardWorkspaceAdmin(request')); assert.ok(!ref.slice(ref.indexOf('export async function PATCH')).includes('guardInternal')); assert.ok(ref.includes("status: 'pending'"));
  const sql = ler('supabase/migrations/20261226154107_outfit_palettes.sql'); assert.equal(sql.match(/enable row level security/g).length, 3); assert.ok(sql.includes("'outfit-references',false")); assert.match(sql, /revoke all on public\.outfit_palettes,public\.event_outfits,public\.outfit_references from public,anon,authenticated/);
});
