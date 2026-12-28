import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { corpoDaPaleta, formDaPaleta, fotosCaem, paraAprovar, resumoPaleta, situacaoFoto, sugestoesLivres, tecido } from '../lib/outfits/outfit-view.mjs';
import { OUTFIT_PRESETS, parsePalette } from '../lib/outfits/outfit-policy.mjs';

const r = (status, extra = {}) => ({ id: status, kind: 'masculino', status, url: status === 'requested' ? null : `/${status}.webp`, ...extra });
const p = (...references) => ({ id: 'a', name: 'Branco e bege', colors: OUTFIT_PRESETS[0].colors, mens_items: OUTFIT_PRESETS[0].mens_items, womens_note: '', references });

test('situação da foto: pendente vem antes de pedido, e a aprovada continua conhecida', () => {
  assert.equal(situacaoFoto(p(), 'masculino').estado, 'vazia');
  assert.equal(situacaoFoto(p(r('requested')), 'masculino').estado, 'pedido');
  const s = situacaoFoto(p(r('requested'), r('pending'), r('approved')), 'masculino');
  assert.deepEqual([s.estado, s.url, s.aprovada.id], ['pendente', '/pending.webp', 'approved']);
  assert.equal(situacaoFoto(p(r('approved')), 'feminino').estado, 'vazia');
  assert.equal(situacaoFoto(p(r('approved', { url: null })), 'masculino').estado, 'vazia', 'sem link não promete foto');
});
test('o resumo do cabide conta só o que espera decisão', () => {
  const x = p(r('pending'), r('pending', { kind: 'feminino' }), r('approved'));
  assert.equal(paraAprovar(x), 2); assert.deepEqual(resumoPaleta(x), { tom: 'espera', texto: '2 para aprovar' });
  assert.equal(resumoPaleta(p(r('approved'))).texto, '1 foto no ar'); assert.equal(resumoPaleta(p()).tom, 'sem');
});
test('sugestões já penduradas não voltam, mesmo com outra caixa', () => {
  assert.equal(sugestoesLivres(OUTFIT_PRESETS, [{ name: ' branco E BEGE ' }]).length, OUTFIT_PRESETS.length - 1);
});
test('tecido usa só tons válidos e a primeira cor em cima', () => {
  assert.equal(tecido([{ hex: 'url(x)' }]), 'none');
  assert.equal(tecido([{ hex: '#F6F4EF' }, { hex: '#D9C4A3' }]), 'linear-gradient(#F6F4EF 0 50%,#D9C4A3 50% 100%)');
});
test('todo preset passa ida e volta pelo formulário e pela validação do servidor', () => {
  for (const s of OUTFIT_PRESETS) { const { value, error } = parsePalette(corpoDaPaleta(formDaPaleta(s))); assert.equal(error, undefined); assert.deepEqual(value, s); }
});
test('a tela só avisa que as fotos caem quando cor ou peça muda', () => {
  const x = p(r('approved')); const corpo = corpoDaPaleta(formDaPaleta(x));
  assert.equal(fotosCaem(x, corpo), false); assert.equal(fotosCaem(x, { ...corpo, name: 'Outro', womens_note: 'x' }), false);
  assert.equal(fotosCaem(x, { ...corpo, mens_items: ['Terno'] }), true); assert.equal(fotosCaem(p(), { ...corpo, mens_items: [] }), false);
});
test('aprovar aposenta a foto aprovada anterior do mesmo tipo', () => {
  const s = fs.readFileSync(new URL('../app/api/outfits/references/[id]/route.js', import.meta.url), 'utf8');
  assert.match(s, /decided_at: agora[^\n]*select\('id,status,palette_id,kind'\)/, 'sem estes campos o filtro sairia vazio');
  assert.match(s, /acao === 'approve'\)[^\n]*'outdated'[^\n]*feito\.palette_id[^\n]*feito\.kind[^\n]*neq\('id', id\)/);
});
