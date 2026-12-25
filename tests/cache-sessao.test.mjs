import test from 'node:test';
import assert from 'node:assert/strict';
import { criarCacheDeTela, definirDonoDaSessao, limparCachesDaSessao, registrarCache } from '../lib/cache-sessao.js';

test('cache de tela: lê só a própria chave e respeita a validade', async () => {
  const c = criarCacheDeTela({ validadeMs: 50 });
  c.gravar('u1|w1', { n: 1 });
  assert.deepEqual(c.ler('u1|w1'), { n: 1 });
  assert.equal(c.ler('u2|w1'), null, 'outra identidade não lê');
  assert.equal(c.fresco('u1|w1'), true);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(c.fresco('u1|w1'), false, 'passou da validade: revalidar');
  assert.deepEqual(c.ler('u1|w1'), { n: 1 }, 'mas a última leitura continua disponível para mostrar sem esqueleto');
});

test('troca de identidade esvazia todos os caches; mesma identidade não', () => {
  const c = criarCacheDeTela();
  definirDonoDaSessao('u1');
  c.gravar('u1|w1', { segredo: 'de u1' });
  definirDonoDaSessao('u1');
  assert.ok(c.ler('u1|w1'), 'renovação de token da mesma conta mantém');
  definirDonoDaSessao(null);
  assert.equal(c.ler('u1|w1'), null, 'saída/expiração limpa');
  c.gravar('u1|w1', { segredo: 'de u1' });
  definirDonoDaSessao('u1');
  definirDonoDaSessao('u2');
  assert.equal(c.ler('u1|w1'), null, 'outra conta na mesma aba limpa');
});

test('busca deduplicada: duas montagens, um só pedido', async () => {
  const c = criarCacheDeTela();
  let pedidos = 0;
  const carregar = () => new Promise((r) => { pedidos += 1; setTimeout(() => r('ok'), 10); });
  const [a, b] = await Promise.all([c.buscar('k', carregar), c.buscar('k', carregar)]);
  assert.equal(a, 'ok'); assert.equal(b, 'ok'); assert.equal(pedidos, 1);
  await c.buscar('k', carregar);
  assert.equal(pedidos, 2, 'terminada a busca, a próxima vai à rede');
});

test('limpador com defeito não impede os outros', () => {
  let limpo = false;
  registrarCache(() => { throw new Error('x'); });
  registrarCache(() => { limpo = true; });
  limparCachesDaSessao();
  assert.equal(limpo, true);
});

test('nenhum cache de tela usa armazenamento persistente', async () => {
  const { readFileSync } = await import('node:fs');
  const s = readFileSync(new URL('../lib/cache-sessao.js', import.meta.url), 'utf8');
  const codigo = s.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(codigo, /localStorage|sessionStorage|indexedDB/i);
});

test('celular pré-carrega só as abas principais do dock, nunca no modo economia de dados', async () => {
  const { readFileSync } = await import('node:fs');
  const s = readFileSync(new URL('../components/admin/shell/AdminFrame.jsx', import.meta.url), 'utf8');
  assert.match(s, /celular \? mobilePrimaryItems\.map\(\(item\) => item\.href\)/);
  assert.match(s, /navigator\.connection\?\.saveData\) return undefined/);
  assert.match(s, /\.filter\(\(href\) => href !== pathname\)/);
  assert.doesNotMatch(s, /if \(isMobileViewport\(\)\) return undefined;/);
});

test('Agenda: abas Evento/Preços e geração de pré-contrato fora da 1ª abertura, aquecidas com a página ociosa', async () => {
  const { readFileSync } = await import('node:fs');
  const s = readFileSync(new URL('../app/(admin)/eventos/page.js', import.meta.url), 'utf8');
  assert.doesNotMatch(s, /^import EventosFormularioTab/m);
  assert.doesNotMatch(s, /^import EventosPricingTab/m);
  assert.doesNotMatch(s, /^import \{ generatePrecontractFromEvent \}/m);
  assert.match(s, /dynamic\(\(\) => (Promise\.all\(\[)?import\('@\/components\/eventos\/EventosFormularioTab'\)/);
  assert.match(s, /useEffect\(\(\) => aquecerPartesDaAgenda\(\), \[\]\)/);
});

test('abas de seção seguem o padrão WAI-ARIA (tablist/tab, aria-selected, tabindex e setas com ativação manual)', async () => {
  const { readFileSync } = await import('node:fs');
  const s = readFileSync(new URL('../components/admin/AdminSegmentTabs.js', import.meta.url), 'utf8');
  assert.match(s, /role="tablist"/);
  assert.match(s, /role="tab"/);
  assert.match(s, /aria-selected=\{selected\}/);
  assert.match(s, /tabIndex=\{selected \|\| \(!temAtiva && indice === 0\) \? 0 : -1\}/);
  assert.match(s, /ArrowRight: indice \+ 1, ArrowLeft: indice - 1/);
  assert.doesNotMatch(s, /aria-pressed=\{selected\}/);
  // Ativação manual: a seta move o foco e não troca de aba (só Enter/Espaço/clique trocam).
  assert.doesNotMatch(s, /focus\(\);\s*handleTabChange\(items\[/);
});

test('Agenda: sem cartão branco de carregamento; regras de preço chegam com a aba Evento', async () => {
  const { readFileSync } = await import('node:fs');
  const s = readFileSync(new URL('../app/(admin)/eventos/page.js', import.meta.url), 'utf8');
  assert.doesNotMatch(s, /Carregando eventos\.\.\./);
  assert.match(s, /className="hx-agenda-espera" role="status"/);
  assert.doesNotMatch(s, /^import \{ resolveEventPrices \}/m);
  assert.match(s, /Promise\.all\(\[import\('@\/components\/eventos\/EventosFormularioTab'\), carregarRegrasDePreco\(\)\]\)/);
});
