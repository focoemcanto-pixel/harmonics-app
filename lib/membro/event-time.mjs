// Classificação temporal do evento no Portal do Membro (autorização do dono, 27/12/2026):
// o evento NÃO acaba na hora de início. Ele fica "em andamento" até o término efetivo, calculado pela duração dos
// serviços contratados, e só então vira "concluído". Status concluído/cancelado do cadastro continuam valendo.
//
// término efetivo = início + cerimônia + serviços depois dela (receptivo e outros com duração) + folga
//  - cerimônia: o cadastro não guarda a duração; vale CERIMONIA_MIN.
//  - antessala acontece ANTES do início (convidados chegando): não estende o término.
//  - folga: o atraso real é comum (marcado 16h, começa 16h30); durante a folga o evento aparece "encerrando".
export const CERIMONIA_MIN = 60;
export const FOLGA_MIN = 30;

const num = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);
const ehCerimonia = (s) => ['primary', 'ceremony', 'cerimonia'].includes(String(s?.kind || '').toLowerCase()) || /cerim/i.test(String(s?.label || ''));
const ehAntessala = (s) => /ante/i.test(String(s?.kind || '')) || /antess?ala/i.test(String(s?.label || ''));

/** Minutos de serviço depois do início da cerimônia (receptivo e demais serviços com duração). */
export function minutosDepois(item = {}) {
  const specs = Array.isArray(item.serviceSpecs) ? item.serviceSpecs : [];
  const comDuracao = specs.filter((s) => !ehCerimonia(s) && !ehAntessala(s) && num(s.duration_minutes));
  if (comDuracao.length) return comDuracao.reduce((t, s) => t + num(s.duration_minutes), 0);
  return item.hasReception ? num(item.receptionHours) * 60 : 0;
}

/** Duração prevista em minutos, do início ao fim da apresentação (sem a folga). */
export const duracaoPrevista = (item = {}) => CERIMONIA_MIN + minutosDepois(item);

/**
 * Fase temporal no relógio do portal. `inicio` e `agora` são Date no mesmo referencial (fuso do portal).
 * Devolve 'antes' | 'andamento' | 'encerrando' | 'fim' e o término efetivo.
 */
export function faseNoTempo(inicio, agora, item = {}) {
  const t0 = inicio.getTime(); const fim = t0 + duracaoPrevista(item) * 60000; const limite = fim + FOLGA_MIN * 60000; const t = agora.getTime();
  const fase = t < t0 ? 'antes' : t < fim ? 'andamento' : t < limite ? 'encerrando' : 'fim';
  return { fase, fim: new Date(fim), limite: new Date(limite) };
}
