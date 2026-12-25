import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { criarCacheDeTela, envolverFetch, geracaoDosDados, marcarDadosAlterados } from '../lib/cache-sessao.js';

test('gravação em qualquer tela deixa os caches velhos (mostram a última leitura, mas revalidam)', () => {
  const c = criarCacheDeTela({ validadeMs: 60_000 });
  c.gravar('u1|w1', { n: 1 });
  assert.equal(c.fresco('u1|w1'), true);
  marcarDadosAlterados();
  assert.equal(c.fresco('u1|w1'), false, 'houve gravação depois da leitura: revalidar');
  assert.deepEqual(c.ler('u1|w1'), { n: 1 }, 'a última leitura continua disponível (sem esqueleto)');
  c.gravar('u1|w1', { n: 2 });
  assert.equal(c.fresco('u1|w1'), true, 'leitura nova volta a ser fresca');
});

test('leitura que começou antes de uma gravação não fica fresca', () => {
  const c = criarCacheDeTela({ validadeMs: 60_000 });
  const inicio = geracaoDosDados();
  marcarDadosAlterados(); // a gravação acontece enquanto a leitura está em voo
  c.gravar('u1|w1', { n: 1 }, inicio);
  assert.equal(c.fresco('u1|w1'), false);
});

test('fetch: POST/PUT/PATCH/DELETE marcam alteração (antes e depois); GET/HEAD não; resposta intacta', async () => {
  const resposta = { ok: true };
  const f = envolverFetch(async () => resposta);
  let g = geracaoDosDados();
  assert.equal(await f('/api/events'), resposta);
  await f('/x', { method: 'HEAD' });
  assert.equal(geracaoDosDados(), g, 'leitura não marca');
  await f('/api/events', { method: 'post' });
  assert.ok(geracaoDosDados() >= g + 2, 'escrita marca ao começar e ao terminar');
  g = geracaoDosDados();
  await f(new Request('http://x/rest/v1/events', { method: 'DELETE' }));
  assert.ok(geracaoDosDados() > g, 'Request com método também conta');
  g = geracaoDosDados();
  const falha = envolverFetch(async () => { throw new Error('rede'); });
  await assert.rejects(() => falha('/api/x', { method: 'PATCH' }), /rede/);
  assert.ok(geracaoDosDados() > g, 'escrita que falhou também marca (pode ter chegado ao servidor)');
});

test('Hoje e Agenda: volta dentro da validade e sem gravação não refaz consultas', async () => {
  const hoje = await readFile(new URL('../app/(admin)/dashboard/DashboardClient.js', import.meta.url), 'utf8');
  assert.match(hoje, /geracaoDosDados\(\)/, 'Hoje confere gravações desde a leitura');
  assert.match(hoje, /origem: 'cliente'/, 'só a leitura do próprio navegador dispensa a sincronização');
  assert.match(hoje, /atividadeEmCache/, 'atividade recente também fica na memória da sessão');
  const agenda = await readFile(new URL('../app/(admin)/eventos/page.js', import.meta.url), 'utf8');
  assert.match(agenda, /agendaFresca\(\)/, 'Agenda só revalida quando velha ou depois de gravação');
  assert.doesNotMatch(agenda, /always revalidate after returning/);
});

test('abertura da Hoje no celular: dock antecipado após o load; sincronização do servidor adiada e cancelável', async () => {
  const frame = await readFile(new URL('../components/admin/shell/AdminFrame.jsx', import.meta.url), 'utf8');
  assert.match(frame, /const ROTAS_DO_DOCK = ADMIN_MOBILE_PRIMARY_KEYS/);
  assert.match(frame, /pathname !== '\/dashboard'/);
  assert.match(frame, /addEventListener\('load', agendar, \{ once: true \}\)/, 'só depois do load: não disputa o código do dial');
  assert.match(frame, /saveData\) return undefined;\n    let id = null;/, 'nunca no modo economia de dados');
  const hoje = await readFile(new URL('../app/(admin)/dashboard/DashboardClient.js', import.meta.url), 'utf8');
  assert.match(hoje, /semeadaPeloServidor = reloadKey === 0 && dashboardMemoryCache && !dashboardMemoryCache\.origem/);
  assert.match(hoje, /window\.clearTimeout\(espera\)/, 'sair da Hoje antes cancela a sincronização');
});

test('tambor da Agenda: o link tem a largura da ficha (WebKit media o link pelo nome inteiro e abria vãos)', async () => {
  const css = await readFile(new URL('../app/(admin)/hoje-integracao.css', import.meta.url), 'utf8');
  assert.match(css, /\.hxi \.tambor>\.face-l\{width:134px;min-width:min-content\}/, 'mesma largura da .face no celular');
  assert.match(css, /@media\(min-width:1000px\)\{\.hxi \.tambor>\.face-l\{width:168px\}\}/, 'mesma largura da .face no desktop');
  assert.match(css, /\.hxi \.tambor>\.face-l>\.face\{flex:1 1 0\}/, 'a ficha preenche o link, sem crescer até o nome inteiro');
  const inst = await readFile(new URL('../app/(admin)/hoje-instrumento.css', import.meta.url), 'utf8');
  assert.match(inst, /\.hxi \.face\{flex-basis:134px;height:214px/, 'se a ficha mudar de largura, o link acima precisa acompanhar');
  assert.match(inst, /\.hxi \.face\{flex-basis:168px;height:240px\}/);
});
