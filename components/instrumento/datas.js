const D = (iso) => new Date(`${iso}T12:00:00`);
const limpo = (texto) => texto.replace('.', '');
// Intl criado uma vez por módulo: criar a cada chamada custava dezenas de ms por troca de aba (perfil 24/12).
const fMes = new Intl.DateTimeFormat('pt-BR', { month: 'short' });
const fSemana = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const fLongo = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const fReais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
export const dia = (iso) => (iso ? D(iso).getDate() : '–');
export const mes = (iso) => (iso ? limpo(fMes.format(D(iso))) : '');
export const semana = (iso) => (iso ? limpo(fSemana.format(D(iso))) : '');
export const hora = (valor) => {
  const [h, m] = String(valor || '').split(':');
  if (!h || !m) return '';
  return `${Number(h)}h${m === '00' ? '' : m}`;
};
export const longo = (iso, dias) => {
  if (!iso) return 'Sem data';
  if (dias === 0) return 'Hoje';
  if (dias === 1) return 'Amanhã';
  const texto = fLongo.format(D(iso));
  return texto[0].toUpperCase() + texto.slice(1);
};
export const reais = (valor) => fReais.format(Number(valor || 0));
