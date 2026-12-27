import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { estudoDoLive, validaMaterial, KINDS } from '../lib/membro/estudo.mjs';
import { songKey } from '../lib/live/session.mjs';

test('estudo lê o mesmo acervo do Live, por música do roteiro', () => {
  const t1 = { id: 'r1', title: 'Ave Maria', artist: 'Gounod', key: 'G', videoId: '', suggestionId: null };
  const t2 = { id: 'r2', title: 'Perfect', artist: 'Ed Sheeran', key: '', videoId: 'dQw4w9WgXcQ' };
  const json = { canControl: false, role: 'Violino', session: { tracks: [t1, t2] }, materials: { [songKey(t1)]: { lyrics: 'Ave Maria, gratia plena', chords: 'G D/F# Em' } } };
  const e = estudoDoLive(json);
  assert.equal(e.pode, false); assert.equal(e.papel, 'Violino');
  assert.deepEqual(e.porItem.r1, { letra: 'Ave Maria, gratia plena', cifra: 'G D/F# Em', notas: '', tom: 'G' });
  assert.deepEqual(e.porItem.r2, { letra: '', cifra: '', notas: '', tom: '' });
  assert.equal(estudoDoLive({ canControl: true, session: { tracks: [] } }).pode, true);
  assert.deepEqual(estudoDoLive(null), { pode: false, porItem: {}, papel: '' });
});

test('material: mesmos tipos e limites do Live', () => {
  assert.deepEqual(KINDS, { letra: 'lyrics', cifra: 'chords', notas: 'notes' });
  assert.equal(validaMaterial('letra', 'x'), ''); assert.ok(validaMaterial('letra', '   ')); assert.ok(validaMaterial('audio', 'x')); assert.ok(validaMaterial('cifra', 'x'.repeat(30001)));
});

test('edição pelo estudo usa a ação do Live (material) com a mesma regra: só quem conduz o Live salva', () => {
  const r = fs.readFileSync(new URL('../app/api/membro/live/[id]/route.js', import.meta.url), 'utf8');
  const i = r.indexOf("body.action==='material'"); assert.ok(i > 0);
  const bloco = r.slice(i, r.indexOf('return view(x);', i));
  assert.ok(bloco.includes("if(!auth.canControl)return fail('Apenas o responsável pode editar o acervo compartilhado.',403);"));
  const d = fs.readFileSync(new URL('../app/membro/MemberDashboard.js', import.meta.url), 'utf8');
  assert.ok(/estudoSalva:[^\n]*action: 'material'/.test(d), 'o portal salva pela ação do Live');
});

test('tom alterado no repertório chega ao Live em andamento', () => {
  const r = fs.readFileSync(new URL('../app/api/membro/live/[id]/route.js', import.meta.url), 'utf8');
  const i = r.indexOf('async function refreshTrackMetadata'); const f = r.slice(i, i + 900);
  assert.ok(f.includes('musical_key') && /key:\s*clean\(r\.musical_key/.test(f));
});
