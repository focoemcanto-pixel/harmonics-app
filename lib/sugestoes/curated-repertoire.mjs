// Identifica o momento escolhido no repertorio, nao a posicao numerica do cortejo.
const clean = (value) => String(value ?? '').trim();
export function momentKey(value) {
  return clean(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export function curatedMomentName(row = {}) {
  const section = momentKey(row.section);
  const who = clean(row.who_enters);
  const moment = clean(row.moment);
  const label = clean(row.label);
  // Uma entrada personalizada (por exemplo, madrinhas) tem prioridade sobre
  // os rótulos genéricos de seção e sobre o número da entrada.
  if (section === 'cortejo' && who) return who;
  if (moment && !['cortejo','cerimonia','entrada','referencia'].includes(momentKey(moment))) return moment;
  if (who) return who;
  if (label && !/^(entrada|faixa|referencia)(-\d+)?$/.test(momentKey(label))) return label;
  return ({antessala:'Antessala', antesala:'Antessala', cerimonia:'Cerimônia',
    saida:'Saída dos noivos', receptivo:'Receptivo'})[section] || '';
}

export function curatedSongSnapshot(row = {}) {
  const title = clean(row.song_name);
  const moment = curatedMomentName(row);
  if (!title || !momentKey(moment)) return null;
  const reference = clean(row.reference_link);
  let youtubeId = clean(row.reference_video_id);
  if (!/^[A-Za-z0-9_-]{11}$/.test(youtubeId)) {
    youtubeId = '';
    try {
      const url = new URL(reference);
      const host = url.hostname.toLowerCase();
      const candidate = host === 'youtu.be' ? url.pathname.split('/')[1]
        : ['youtube.com','www.youtube.com','m.youtube.com'].includes(host)
          ? (url.searchParams.get('v') || (/^\/(shorts|embed|live)\//.test(url.pathname) ? url.pathname.split('/')[2] : '')) : '';
      if (/^[A-Za-z0-9_-]{11}$/.test(candidate || '')) youtubeId = candidate;
    } catch {}
  }
  let youtubeUrl = null;
  if (youtubeId) youtubeUrl = 'https://www.youtube.com/watch?v=' + youtubeId;
  else {
    try {
      const url = new URL(reference);
      if (url.protocol === 'https:' || url.protocol === 'http:') youtubeUrl = url.href;
    } catch {}
  }
  return {
    title, artist: clean(row.artists) || null, moment,
    youtube_id: youtubeId || null, youtube_url: youtubeUrl,
    thumbnail_url: youtubeId ? 'https://img.youtube.com/vi/' + youtubeId + '/hqdefault.jpg' : null,
  };
}
