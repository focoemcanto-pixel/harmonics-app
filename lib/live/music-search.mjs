// Keep internal iframe and external fallback on the same query. Never use the playback reference.
export function buildMusicSearchUrls(title, mode = 'lyrics', artist = '') {
  const chords = mode === 'chords';
  const terms = [String(title || '').trim(), String(artist || '').trim(), chords ? 'cifra site:cifraclub.com.br' : 'letra'].filter(Boolean);
  const query = encodeURIComponent(terms.join(' '));
  return {
    embedded: 'https://www.google.com/search?igu=1&q=' + query,
    external: 'https://www.google.com/search?q=' + query,
    label: chords ? 'Cifra' : 'Letra',
  };
}
