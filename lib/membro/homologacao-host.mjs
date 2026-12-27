// A homologação com dados fictícios existe só na máquina local e nas prévias de ramo (claude-*-harmonics-app.*.workers.dev).
// Em qualquer outro endereço (app.bandaharmonics.com, o worker de produção) a rota responde 404.
export function homologacaoPermitida(host) {
  const h = String(host || '').split(',')[0].trim().toLowerCase().replace(/:\d+$/, '');
  return h === 'localhost' || h === '127.0.0.1' || /^claude-[a-z0-9-]+-harmonics-app\.focoemcanto\.workers\.dev$/.test(h);
}
