import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { provedorReferencia, instagramEmbed, youtubeId, linkSeguro, faixaDoPlayer } from '../lib/membro/referencia.mjs';

test('provedor da referência: YouTube, Instagram oficial, link comum', () => {
  assert.equal(provedorReferencia('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'youtube');
  assert.equal(provedorReferencia('https://youtu.be/dQw4w9WgXcQ?t=3'), 'youtube');
  assert.equal(provedorReferencia('https://youtube.com/shorts/dQw4w9WgXcQ'), 'youtube');
  assert.equal(provedorReferencia('', 'dQw4w9WgXcQ'), 'youtube');
  assert.equal(provedorReferencia('https://www.instagram.com/reel/C1a2B3c4D5e/?igsh=x'), 'instagram');
  assert.equal(provedorReferencia('https://open.spotify.com/track/1'), 'link');
  assert.equal(provedorReferencia('javascript:alert(1)'), ''); assert.equal(provedorReferencia(''), '');
});

test('Instagram: só a incorporação pública oficial', () => {
  assert.equal(instagramEmbed('https://instagram.com/p/C1a2B3c4D5e/'), 'https://www.instagram.com/p/C1a2B3c4D5e/embed/');
  assert.equal(instagramEmbed('https://www.instagram.com/reels/C1a2B3c4D5e'), 'https://www.instagram.com/reel/C1a2B3c4D5e/embed/');
  assert.equal(instagramEmbed('https://www.instagram.com/fulano/reel/C1a2B3c4D5e/'), 'https://www.instagram.com/reel/C1a2B3c4D5e/embed/');
  assert.equal(instagramEmbed('https://www.instagram.com/fulano/'), ''); assert.equal(instagramEmbed('https://evil.com/instagram.com/p/C1a2B3c4D5e'), '');
});

test('YouTube id e link seguro', () => {
  assert.equal(youtubeId('https://m.youtube.com/watch?v=dQw4w9WgXcQ&list=x'), 'dQw4w9WgXcQ'); assert.equal(youtubeId('https://vimeo.com/1'), '');
  assert.equal(linkSeguro(' https://a.com/x '), 'https://a.com/x'); assert.equal(linkSeguro('data:text/html,x'), '');
});

test('faixa do player: Instagram com incorporação, YouTube sem link externo', () => {
  const ig = faixaDoPlayer({ title: 'Ave', subtitle: 'Cortejo', itemId: 7, url: 'https://www.instagram.com/p/C1a2B3c4D5e/' });
  assert.deepEqual(ig, { titulo: 'Ave', sub: 'Cortejo', nota: '', id: '7', prov: 'instagram', emb: 'https://www.instagram.com/p/C1a2B3c4D5e/embed/', url: 'https://www.instagram.com/p/C1a2B3c4D5e/' });
  const yt = faixaDoPlayer({ title: 'X', videoId: 'dQw4w9WgXcQ', url: 'https://youtu.be/dQw4w9WgXcQ' });
  assert.equal(yt.prov, 'youtube'); assert.equal(yt.url, ''); assert.equal(yt.emb, '');
});

test('player único: portal e Live usam o mesmo componente; o player antigo não aparece mais no Live', async () => {

  const live = fs.readFileSync(new URL('../components/membro/MemberLive.js', import.meta.url), 'utf8');
  assert.ok(live.includes('<PlayerHarmonics') && !/<MiniPlayerBar\b|<MembroPlayerModal\b/.test(live));
  const portal = fs.readFileSync(new URL('../components/membro/amethyst/AmethystPortal.js', import.meta.url), 'utf8');
  assert.ok(portal.includes('<PlayerHarmonics'));
  const comp = fs.readFileSync(new URL('../components/membro/player/PlayerHarmonics.jsx', import.meta.url), 'utf8');
  assert.ok(/data-modo=\{ytToca \? modo : 'video'\}/.test(comp), 'modo compacto só para YouTube');
  const css = fs.readFileSync(new URL('../components/membro/player/player-harmonics.css', import.meta.url), 'utf8');
  assert.ok(/\[data-modo=compacto\] \.am-plv\{width:200px;height:200px/.test(css), 'vídeo do YouTube nunca menor que 200×200');
});

test('player único: cada toque vale uma vez (sem a ponte antiga do artefato também tratando o botão)', () => {
  const j = fs.readFileSync(new URL('../components/membro/player/PlayerHarmonics.jsx', import.meta.url), 'utf8');
  const a = fs.readFileSync(new URL('../components/membro/amethyst/AmethystPortal.js', import.meta.url), 'utf8');
  assert.ok(!/data-a="am-pl"/.test(j), 'botões do player sem data-a do artefato');
  assert.ok(!/case 'am-pl'/.test(a), 'ponte sem o caso do player antigo');
});
