// Leitura da biblioteca de trajes para o Admin: puro, sem React e sem rede.
export const TIPOS = [['masculino', 'Masculino'], ['feminino', 'Feminino']];

// Situação da foto de um tipo. A lista vem da mais nova para a mais antiga.
export function situacaoFoto(palette, kind) {
  const refs = (palette?.references || []).filter((r) => r.kind === kind);
  const aprovada = refs.find((r) => r.status === 'approved' && r.url) || null;
  const pendente = refs.find((r) => r.status === 'pending' && r.url) || null;
  const pedido = refs.find((r) => r.status === 'requested') || null;
  const estado = pendente ? 'pendente' : pedido ? 'pedido' : aprovada ? 'aprovada' : 'vazia';
  return { estado, aprovada, pendente, pedido, url: (pendente || aprovada)?.url || null };
}
export const paraAprovar = (palette) => TIPOS.filter(([k]) => situacaoFoto(palette, k).estado === 'pendente').length;
export function resumoPaleta(palette) {
  const n = paraAprovar(palette); if (n) return { tom: 'espera', texto: `${n} para aprovar` };
  const v = TIPOS.filter(([k]) => situacaoFoto(palette, k).aprovada).length;
  return v ? { tom: 'visivel', texto: v === 2 ? 'Fotos no ar' : '1 foto no ar' } : { tom: 'sem', texto: 'Sem foto' };
}
const chave = (s) => String(s || '').trim().toLocaleLowerCase('pt-BR');
export const sugestoesLivres = (presets, palettes) => { const tem = new Set((palettes || []).map((p) => chave(p.name))); return (presets || []).filter((p) => !tem.has(chave(p.name))); };

// Tecido: a primeira cor ocupa a metade de cima (camisa) e as outras dividem o resto, com borda seca.
export function tecido(colors) {
  const c = (colors || []).map((x) => x.hex).filter((h) => /^#[0-9a-f]{6}$/i.test(h)); if (!c.length) return 'none';
  if (c.length === 1) return `linear-gradient(${c[0]},${c[0]})`;
  const resto = 50 / (c.length - 1);
  return `linear-gradient(${c.map((h, i) => (i ? `${h} ${50 + resto * (i - 1)}% ${50 + resto * i}%` : `${h} 0 50%`)).join(',')})`;
}
export const formDaPaleta = (p) => ({ name: p?.name || '', colors: (p?.colors || [{ name: '', hex: '#F6F4EF' }]).map((c) => ({ name: c.name, hex: c.hex })), mens: (p?.mens_items || []).join('\n'), womens_note: p?.womens_note ?? 'Livre dentro da paleta: vestido, macacão, saia ou conjunto.' });
export const corpoDaPaleta = (f) => ({ name: f.name, colors: f.colors, mens_items: f.mens.split('\n').map((l) => l.trim()).filter(Boolean), womens_note: f.womens_note });
// Trocar cor ou peça invalida as fotos no banco; a tela avisa antes de salvar.
export function fotosCaem(palette, corpo) {
  if (!palette || !(palette.references || []).length) return false;
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  return !igual((palette.colors || []).map((c) => [c.name, c.hex.toUpperCase()]), corpo.colors.map((c) => [c.name.trim(), c.hex.toUpperCase()])) || !igual(palette.mens_items || [], corpo.mens_items);
}
