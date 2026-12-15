// Native links preserve click activation and request an attachment from the serving endpoint.
export function repertoireDownloadName(item) {
  const name = String(item?.clientName || 'Evento').replace(/[\u0000-\u001f\u007f/\\:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90) || 'Evento';
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(item?.eventDate || ''));
  return ['Repertório', name, parts ? [parts[3], parts[2], parts[1]].join('.') : ''].filter(Boolean).join(' - ') + '.pdf';
}

export function nativeRepertoireDownload(item, storageBase = '') {
  const raw = String(item?.repertorioPdfUrl || '').trim();
  if (!raw) return null;
  try {
    const appOrigin = 'https://app.bandaharmonics.com';
    const url = new URL(raw, appOrigin);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    const filename = repertoireDownloadName(item);
    if (url.origin === appOrigin && /^\/api\/cliente\/repertorio\/pdf\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) {
      url.pathname = url.pathname.replace(/\/$/, '');
      url.searchParams.set('download', '1');
      return { href: url.pathname + url.search, filename };
    }
    let configuredOrigin = '';
    try { configuredOrigin = new URL(storageBase).origin; } catch {}
    const knownStorage = /^[a-z0-9-]+\.supabase\.co$/i.test(url.hostname) || url.origin === configuredOrigin;
    if (knownStorage && /^\/storage\/v1\/object\/(?:public|sign)\/repertoire-pdfs\/.+\.pdf$/i.test(url.pathname)) {
      url.searchParams.set('download', filename);
      url.hash = '';
      return { href: url.href, filename };
    }
  } catch {}
  return null;
}
