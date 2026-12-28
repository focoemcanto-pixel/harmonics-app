'use client';

export async function pedir(url, method = 'GET', body) {
  let resposta;
  try {
    resposta = await fetch(url, { method, cache: 'no-store', credentials: 'include', ...(body instanceof Blob ? { body, headers: { 'Content-Type': body.type } } : body === undefined ? {} : { body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }) });
  } catch { throw new Error('Sem conexão. Confira a internet e tente de novo.'); }
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok || !dados?.ok) throw Object.assign(new Error(dados?.error || 'Não foi possível concluir agora. Tente de novo.'), { code: dados?.code });
  return dados;
}

// Foto do aparelho vira JPEG de até 512 KB, o teto do servidor.
export async function prepararFoto(arquivo) {
  let bmp;
  try { bmp = await createImageBitmap(arquivo, { imageOrientation: 'from-image' }); } catch { throw new Error('Este arquivo não abriu como imagem. Use uma foto JPG, PNG ou WebP.'); }
  try {
    for (const [lado, q] of [[1400, 0.86], [1200, 0.8], [1000, 0.72], [800, 0.65]]) {
      const e = Math.min(1, lado / Math.max(bmp.width, bmp.height)); const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * e); c.height = Math.round(bmp.height * e);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise((ok) => { c.toBlob(ok, 'image/jpeg', q); });
      if (blob && blob.size <= 512 * 1024) return blob;
    }
  } finally { bmp.close?.(); }
  throw new Error('A foto continuou pesada demais. Tente outra.');
}
