// Portal do Membro 2.0 · Cortejo Amethyst: regras puras da cena, orçamento de mídia e ligação às ações reais.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { FRAMES, frameUrl, keyFrames, targetFrame, weekOf, weekIndex, addDays, wantedFrames, sceneForDay, looksLikeWedding } from '../lib/membro/cortejo-scene.mjs';

const src = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('cada dia da semana tem um quadro fixo, reversível e nos extremos da sequência', () => {
  assert.equal(FRAMES, 97);
  assert.deepEqual(keyFrames(), [0, 16, 32, 48, 64, 80, 96]);
  assert.equal(targetFrame(0), 0); assert.equal(targetFrame(6), 96);
  assert.equal(frameUrl(0), '/membro/cortejo/q001.webp'); assert.equal(frameUrl(96), '/membro/cortejo/q097.webp');
});

test('semana começa na segunda e atravessa mês e ano', () => {
  assert.deepEqual(weekOf('2026-12-31'), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.equal(weekIndex('2026-12-27'), 6); assert.equal(weekIndex('2026-12-21'), 0);
  assert.equal(addDays('2026-12-27', 1), '2026-12-28');
});

test('orçamento de memória: modo leve só quadros-chave; normal ≤ 46 MB (decimal) decodificados em qualquer dia, folga sob o teto de 48 MB', () => {
  assert.equal(wantedFrames(48, { light: true }).size, 7);
  const engine = readFileSync(new URL('../components/membro/cortejo/cortejo-engine.js', import.meta.url), 'utf8');
  const [, w, h] = engine.match(/DECODE_W = (\d+), DECODE_H = (\d+)/).map(Number);
  for (let t = 0; t < FRAMES; t++) assert.ok(wantedFrames(t).size * w * h * 4 <= 46e6, `quadro ${t}: ${wantedFrames(t).size}`);
  const normal = wantedFrames(48);
  for (const t of [0, 96]) assert.ok([...wantedFrames(t)].every(i => i >= 0 && i < FRAMES));
});

test('cena: casamento por padrão; outro tipo de evento usa a cena neutra, sem presumir noiva', () => {
  assert.equal(sceneForDay([]), 'cortejo');
  assert.equal(sceneForDay([{ clientName: 'Helena & Otávio' }]), 'cortejo');
  assert.equal(sceneForDay([{ clientName: 'Formatura Medicina UFBA' }]), 'neutro');
  assert.equal(sceneForDay([{ clientName: 'Coral', observations: 'Missa de sétimo dia' }]), 'neutro');
  assert.equal(sceneForDay([{ clientName: 'Formatura' }, { clientName: 'Ana & Rui' }]), 'cortejo');
  assert.equal(looksLikeWedding({ clientName: 'Aniversário 15 anos' }), false);
});

test('mídia aprovada presente e dentro do orçamento (quadros ≤ 90 KB, pasta ≤ 7 MB)', () => {
  const dir = new URL('../public/membro/cortejo/', import.meta.url);
  const frames = readdirSync(dir).filter(f => /^q\d{3}\.webp$/.test(f));
  assert.equal(frames.length, FRAMES);
  let total = 0;
  for (const f of readdirSync(dir)) { const st = statSync(new URL(f, dir)); if (st.isFile()) total += st.size; }
  for (const f of readdirSync(new URL('obj/', dir))) total += statSync(new URL('obj/' + f, dir)).size;
  for (const f of frames) assert.ok(statSync(new URL(f, dir)).size <= 90 * 1024, f);
  for (const f of ['neutro.webp', 'poster-mini.jpg', 'obj/violino.webp', 'obj/arco.webp', 'obj/capa.webp', 'obj/envelope.webp']) assert.ok(statSync(new URL(f, dir)).size > 0, f);
  assert.ok(total <= 7 * 1024 * 1024, String(total));
});

test('painel usa as abas Cortejo sobre as mesmas ações reais', () => {
  const s = src('app/membro/MemberDashboard.js');
  for (const c of ['<CortejoHome', '<CortejoSolicitacoes', '<CortejoAgenda', '<CortejoRepertorios', '<MembroPerfilTab']) assert.ok(s.includes(c), c);
  assert.ok(s.includes("onAccept={(item) => updateInviteStatus(item, 'confirmed')}"));
  assert.ok(s.includes("onDecline={(item) => updateInviteStatus(item, 'declined')}"));
  assert.ok(s.includes('/api/member/invites/${item.id}/respond'));
  assert.ok(s.includes('setAgendaFocus(item.eventId || null)'));
  // o painel de demonstração continua dentro de .am-root; o portal literal fica fora dela (as regras do primeiro porte não o alcançam)
  assert.ok(s.includes("className={amethystLiteral ? 'am-root text-white' : 'am-root min-h-screen text-white'}"));
  assert.ok(s.indexOf('<AmethystPortal dados={amDados}') < s.indexOf("className={amethystLiteral ? 'am-root"));
});

test('cartão da Agenda mantém cada função do cartão anterior', () => {
  const s = src('components/membro/cortejo/CortejoAgenda.js');
  for (const c of ['BandNotesButton', 'ServiceSpecsSummary', "?prepare=1", "'/membro/live/'", 'onOpenRepertoire(item)', 'onOpenMaps(item)', 'onOpenScale(item)', 'scaleCoverage(', 'hasAntesala', 'hasReception', 'hasSound', 'MonthPicker', 'getAgendaVisualMeta']) assert.ok(s.includes(c), c);
});

test('Home: atenção operacional só vem de buildHome (permissão atual); sem número fixo', () => {
  const s = src('components/membro/cortejo/CortejoHome.js');
  assert.ok(s.includes('buildHome(')); assert.ok(s.includes('{attention ? <section'));
  assert.ok(s.includes('resumo?.pendentes || 0')); assert.ok(s.includes('model.monthCount')); assert.ok(s.includes('study.length'));
  assert.ok(s.includes('showSupport = workspaceId === HX_WORKSPACE'));
});

test('Solicitações e Repertórios chamam só as ações recebidas', () => {
  const sol = src('components/membro/cortejo/CortejoSolicitacoes.js');
  assert.ok(sol.includes('onAccept(item)') && sol.includes('onDecline(item)') && sol.includes('disabled={busy}'));
  const rep = src('components/membro/cortejo/CortejoRepertorios.js');
  assert.ok(rep.includes('onOpenRepertoire(cur)'));
});

test('movimento reduzido e economia de dados caem no modo leve', () => {
  const s = src('components/membro/cortejo/cortejo-engine.js');
  assert.ok(s.includes('prefers-reduced-motion: reduce') && s.includes('saveData') && s.includes('2g'));
  assert.ok(s.includes('im.close?.()'));
});

test('motor: residentes nunca passam do conjunto desejado (geração cancela filas antigas, quadro tardio é liberado, 3 em voo)', () => {
  const s = src('components/membro/cortejo/cortejo-engine.js');
  assert.ok(s.includes('const g = this.gen = (this.gen || 0) + 1;'));
  assert.ok(s.includes('!this.want?.has(i)') && s.includes('im.close?.(); return;'));
  assert.ok(s.includes('g === this.gen && this.active < 3'));
});

test('orçamento de peso declarado: chaves ≤ 500 KB, poster ≤ 60 KB, sequência ≤ 6,5 MB', () => {
  const dir = new URL('../public/membro/cortejo/', import.meta.url);
  const size = f => statSync(new URL(f, dir)).size;
  const chaves = keyFrames().reduce((a, i) => a + size(frameUrl(i).split('/').pop()), 0);
  const seq = readdirSync(dir).filter(f => /^q\d{3}\.webp$/.test(f)).reduce((a, f) => a + size(f), 0);
  assert.ok(chaves <= 500 * 1024, `chaves ${chaves}`);
  assert.ok(size('poster-mini.jpg') <= 60 * 1024);
  assert.ok(seq <= 6.5 * 1024 * 1024, `sequência ${seq}`);
});

test('CSS da cena só referencia imagens públicas por caminho absoluto que existe (o build resolve url() relativo como módulo)', () => {
  const css = src('components/membro/cortejo/cortejo.css');
  const urls = [...css.matchAll(/url\(([^)]+)\)/g)].map(m => m[1].replace(/["']/g, '')).filter(u => !u.startsWith('data:'));
  assert.ok(urls.length > 0);
  for (const u of urls) {
    assert.ok(u.startsWith('/membro/cortejo/'), u);
    assert.ok(statSync(new URL('../public' + u, import.meta.url)).isFile(), u);
  }
});
