import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  AUTO_SPEEDS, AUTO_DEFAULT, clampSpeed, speedPx, autoScrollAdvance, movedExternally, reachedEnd,
  edgeZone, swipeDirection, pullProgress, canHideChrome, isChordLine, sectionLabel, parseLyrics, parseChords,
  railGroups, positionInSection, sectionKey, sectionName, sectionDesc, tickState, changeDirection, pairChords,
  clampFont, readPrefs, writePrefs, readLit, writeLit, toggleLit, prefsKey, litKey,
} from '../components/membro/live/letra-viva.mjs';

const memoria = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }; };

test('rolagem automática: níveis, padrão perto da rolagem antiga e acumulação fracionária', () => {
  assert.equal(AUTO_SPEEDS.length, 7);
  assert.ok(AUTO_SPEEDS.every((v, i) => i === 0 || v > AUTO_SPEEDS[i - 1]), 'níveis crescentes');
  assert.equal(speedPx(AUTO_DEFAULT), 22, 'padrão ≈ 1 px a cada 45 ms');
  assert.equal(clampSpeed(0), 1); assert.equal(clampSpeed(99), 7); assert.equal(clampSpeed('x'), AUTO_DEFAULT);
  // 60 quadros de 16,7 ms a 22 px/s somam ~22 px, sem perder a fração de cada quadro
  let y = 100; for (let i = 0; i < 60; i++) y = autoScrollAdvance(y, 1000 / 60, 22);
  assert.ok(Math.abs(y - 122) < 1e-6, String(y));
  // quadro longo (aba em segundo plano) não vira salto
  assert.equal(autoScrollAdvance(0, 5000, 54), 5.4);
  assert.equal(autoScrollAdvance(10, -5, 22), 10);
});

test('rolagem automática: arrasto do dedo retoma da nova posição; fim da música para', () => {
  assert.equal(movedExternally(300.4, 300), false, 'arredondamento do navegador não conta como gesto');
  assert.equal(movedExternally(520, 300), true);
  assert.equal(reachedEnd(999.2, 1000), true); assert.equal(reachedEnd(900, 1000), false);
});

test('bordas e deslize: esquerda = anterior, direita = próxima, meio = nada; deslize só se for claro e rápido', () => {
  assert.equal(edgeZone(10, 390), -1); assert.equal(edgeZone(380, 390), 1); assert.equal(edgeZone(195, 390), 0); assert.equal(edgeZone(320, 390), 0); assert.equal(edgeZone(60, 390), 0); assert.equal(edgeZone(350, 390), 1);
  assert.equal(edgeZone(10, 0), 0);
  assert.equal(swipeDirection({ dx: -120, dy: 10, dt: 200 }), 1, 'dedo para a esquerda = próxima');
  assert.equal(swipeDirection({ dx: 120, dy: 10, dt: 200 }), -1);
  assert.equal(swipeDirection({ dx: -50, dy: 0, dt: 200 }), 0, 'curto demais');
  assert.equal(swipeDirection({ dx: -120, dy: 90, dt: 200 }), 0, 'diagonal é rolagem');
  assert.equal(swipeDirection({ dx: -120, dy: 0, dt: 900 }), 0, 'lento demais');
  assert.equal(pullProgress(45), 0.5); assert.equal(pullProgress(500), 1); assert.equal(pullProgress(-20), 0);
});

test('controles que somem: nunca com folha, aviso de recusa, teclado nos controles ou sobreposição', () => {
  assert.equal(canHideChrome({}), true);
  assert.equal(canHideChrome({ autoHide: false }), false, 'recolhimento automático desligado');
  assert.equal(canHideChrome({ autoHide: false, manual: true }), true, 'ocultar manual vale mesmo sem o automático');
  for (const k of ['sheetOpen', 'refusalUnread', 'keyboardInDock', 'overlay']) assert.equal(canHideChrome({ manual: true, [k]: true }), false, k);
});

test('letra: estrofes, seções e índice só dos versos', () => {
  const b = parseLyrics('Letra fictícia de Entrada A\nverso dois\n\n# Refrão\nrefrão um\n[Ponte]\nponte um\r\n');
  assert.deepEqual(b.map((x) => x.section), ['', 'Refrão', 'Ponte']);
  assert.deepEqual(b.flatMap((x) => x.lines.map((l) => l.i)), [0, 1, 2, 3]);
  assert.equal(b[0].lines[0].text, 'Letra fictícia de Entrada A');
  assert.deepEqual(parseLyrics(''), []);
});

test('cifra: linha só de acordes em destaque, ChordPro em linha, texto comum preservado', () => {
  assert.equal(isChordLine('G   D/F#  Em7   C9'), true);
  assert.equal(isChordLine('Am  F  C  G  (2x)'), true);
  assert.equal(isChordLine('Em teu altar'), false, 'palavra que começa com acorde não é acorde');
  assert.equal(isChordLine('A casa'), false);
  assert.equal(sectionLabel('[Refrão]'), 'Refrão'); assert.equal(sectionLabel('[Am]'), null);
  const l = parseChords('[Intro]\nG  D\nVem [G]comigo [D]agora\ntexto livre\n\n');
  assert.deepEqual(l.map((x) => x.type), ['secao', 'acordes', 'inline', 'texto', 'vazio', 'vazio']);
  assert.deepEqual(l[2].segs, [{ chord: '', text: 'Vem ' }, { chord: 'G', text: 'comigo ' }, { chord: 'D', text: 'agora' }]);
});

test('cifra: acorde sobre a sílaba da mesma coluna (arquivo alinhado por espaços)', () => {
  assert.deepEqual(pairChords('G       D', 'Vem comigo agora'), [{ chord: 'G', text: 'Vem comi' }, { chord: 'D', text: 'go agora' }]);
  assert.deepEqual(pairChords('   Am', 'Eu sei'), [{ chord: '', text: 'Eu ' }, { chord: 'Am', text: 'sei' }]);
  assert.deepEqual(pairChords('C    G', 'Oi'), [{ chord: 'C', text: 'Oi' }, { chord: 'G', text: '' }], 'acorde depois do fim da letra fica sem sílaba');
  const l = parseChords('# Refrão\nG       D\nVem comigo agora\nAm  F\n\n[C] [G]');
  assert.deepEqual(l.map((x) => x.type), ['secao', 'inline', 'acordes', 'vazio', 'acordes']);
  assert.deepEqual(l[2].chords, ['Am', 'F']); assert.deepEqual(l[4].chords, ['C', 'G']);
  assert.equal(sectionDesc('cortejo'), 'Entradas'); assert.equal(sectionDesc('custom'), '');
});

test('trilho: grupos por momento na ordem do roteiro, posição no momento e estado dos tiques', () => {
  const t = [{ section: 'antessala' }, { section: 'cortejo' }, { section: 'Cortejo' }, { section: 'cerimonia' }, { section: 'saida' }, { section: 'custom_event' }];
  assert.deepEqual(railGroups(t).map((g) => [g.key, g.items]), [['antessala', [0]], ['cortejo', [1, 2]], ['cerimonia', [3]], ['saida', [4]], ['outro', [5]]]);
  assert.deepEqual(positionInSection(t, 2), { pos: 2, of: 2 });
  assert.deepEqual(positionInSection(t, 9), { pos: 0, of: 0 });
  assert.equal(sectionKey('Recepção'), 'receptivo'); assert.equal(sectionName('cerimonia'), 'Cerimônia'); assert.equal(sectionName('custom_event'), 'Custom event'); assert.equal(sectionName(''), 'Roteiro');
  assert.deepEqual([0, 1, 2].map((i) => tickState(i, 1)), ['passou', 'agora', 'vem']);
  assert.equal(changeDirection(1, 2), 1); assert.equal(changeDirection(2, 1), -1); assert.equal(changeDirection(-1, 2), 0); assert.equal(changeDirection(2, 2), 0);
});

test('preferências por músico: fonte, velocidade, aba e recolhimento; Notas não vira padrão', () => {
  const s = memoria();
  assert.deepEqual(readPrefs(s, 'u1'), { font: null, speed: AUTO_DEFAULT, tab: null, autoHide: true, hint: true });
  writePrefs(s, 'u1', { font: 99, speed: 6, tab: 'chords' }); writePrefs(s, 'u1', { autoHide: false, hint: false });
  assert.deepEqual(readPrefs(s, 'u1'), { font: 52, speed: 6, tab: 'chords', autoHide: false, hint: false });
  writePrefs(s, 'u1', { tab: 'notes' }); assert.equal(readPrefs(s, 'u1').tab, null);
  assert.deepEqual(readPrefs(s, 'u2').tab, null, 'outra conta não herda');
  s.setItem(prefsKey('u3'), '{quebrado'); assert.equal(readPrefs(s, 'u3').speed, AUTO_DEFAULT);
  assert.equal(clampFont(10), 20); assert.equal(clampFont('abc'), 28);
});

test('linha acesa: por conta, evento e música; tocar de novo apaga', () => {
  const s = memoria();
  let m = toggleLit({}, 'song-1', 3); writeLit(s, 'u1', 'ev1', m);
  assert.deepEqual(readLit(s, 'u1', 'ev1'), { 'song-1': 3 });
  assert.deepEqual(readLit(s, 'u1', 'ev2'), {}); assert.deepEqual(readLit(s, 'u2', 'ev1'), {});
  m = toggleLit(m, 'song-1', 3); writeLit(s, 'u1', 'ev1', m);
  assert.equal(s.getItem(litKey('u1', 'ev1')), null, 'sem marca, a chave sai do aparelho');
});

test('Live real: contrato com as baterias (seletores e textos) continua no componente', () => {
  const src = fs.readFileSync(new URL('../components/membro/MemberLive.js', import.meta.url), 'utf8');
  for (const s of ['data-live-aviso', 'Dispensar aviso', 'Voltar à escala', 'Harmonics Live', 'Sincronizado com a escala', 'Sem conexão · guardado neste aparelho',
    ' mudanças serão enviadas', ' mudança será enviada', '● AO VIVO', 'Repertório atualizado.', 'Conferindo o repertório…', 'Alteração não sincronizada',
    'Vídeo de referência', 'Música anterior', 'Próxima', "'Confirmar: '", 'Cancelar', 'Iniciar · previsto ', ' · Finalizar', 'Preparar repertório', 'Orientações da noiva',
    'Subir ', 'Descer ', 'Adicionar música', 'Inserir após a atual', 'Salvar no acervo', 'Material musical autorizado', 'Voltar à primeira música', "'Tela cheia'",
    'Ver roteiro. Música ', 'Diminuir fonte', 'Aumentar fonte', 'Ocultar controles', 'Bilhete da noiva', 'className="lv-letra"']) assert.ok(src.includes(s), s);
  // protótipo A: sem barra de app visível, sem bloco de estado grande, sem selo de velocidade no dock
  for (const s of ['lv-barra', 'lv-meta', 'lv-art', 'lv-alca', 'Tempo da cerimônia']) assert.ok(!src.includes(s), s);
  assert.ok(!src.includes('scrollBy(0,1)'), 'rolagem fixa antiga substituída');
  assert.ok(src.includes("import './live/letra-viva.css'"));
  const css = fs.readFileSync(new URL('../components/membro/live/letra-viva.css', import.meta.url), 'utf8');
  const corpo = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  const sel = [...corpo.matchAll(/([^{};]+)\{/g)].map((m) => m[1].trim()).filter((x) => x && !x.startsWith('@'));
  assert.ok(sel.length > 100, 'seletores lidos');
  const fora = sel.flatMap((x) => x.split(',')).map((x) => x.trim()).filter((x) => !x.startsWith('.lv-root'));
  assert.deepEqual(fora, [], 'todo seletor fica dentro de .lv-root');
});
