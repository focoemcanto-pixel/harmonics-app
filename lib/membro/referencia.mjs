// Referência musical: de onde vem e como tocar dentro das regras de cada provedor.
//  - YouTube: motor oficial (IFrame API) no palco visível do player, nunca menor que 200×200 quando aberto.
//  - Instagram: incorporação oficial pública (instagram.com/{p|reel|tv}/<código>/embed/); toca dentro do próprio quadro.
//  - Outro link http(s): abre no navegador; nada é baixado nem extraído.
const YT = /^[\w-]{11}$/;
const IG = /^https?:\/\/(?:www\.)?instagram\.com\/(?:[\w.]+\/)?(p|reel|reels|tv)\/([A-Za-z0-9_-]{5,40})/i;

export function linkSeguro(url) {
  const raw = String(url || '').trim(); if (!raw || raw.length > 1000) return '';
  try { const u = new URL(raw); return ['http:', 'https:'].includes(u.protocol) ? u.href : ''; } catch { return ''; }
}

export function youtubeId(url) {
  const raw = linkSeguro(url); if (!raw) return '';
  try {
    const u = new URL(raw); const h = u.hostname.replace(/^www\.|^m\./, '');
    let id = '';
    if (h === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
    else if (h === 'youtube.com' || h === 'music.youtube.com' || h === 'youtube-nocookie.com') id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})/) || [])[1] || '';
    return YT.test(id) ? id : '';
  } catch { return ''; }
}

export function instagramEmbed(url) {
  const m = linkSeguro(url).match(IG); if (!m) return '';
  const tipo = m[1].toLowerCase() === 'reels' ? 'reel' : m[1].toLowerCase();
  return `https://www.instagram.com/${tipo}/${m[2]}/embed/`;
}

export function provedorReferencia(url, videoId = '') {
  if (YT.test(String(videoId || '').trim()) || youtubeId(url)) return 'youtube';
  if (instagramEmbed(url)) return 'instagram';
  return linkSeguro(url) ? 'link' : '';
}

// Faixa do player a partir da faixa do motor (playlist do GlobalPlayer): o que a interface precisa, sem mais nada.
export function faixaDoPlayer(t = {}) {
  const url = linkSeguro(t.url); const prov = provedorReferencia(url, t.videoId);
  return { titulo: String(t.title || ''), sub: String(t.subtitle || ''), nota: String(t.notes || ''), id: String(t.itemId || ''), prov, emb: prov === 'instagram' ? instagramEmbed(url) : '', url: prov === 'youtube' ? '' : url };
}
