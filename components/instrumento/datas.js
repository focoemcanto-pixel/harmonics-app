const D = (iso) => new Date(`${iso}T12:00:00`);
const limpo = (texto) => texto.replace('.', '');
export const dia = (iso) => (iso ? D(iso).getDate() : '–');
export const mes = (iso) => (iso ? limpo(D(iso).toLocaleDateString('pt-BR', { month: 'short' })) : '');
export const semana = (iso) => (iso ? limpo(D(iso).toLocaleDateString('pt-BR', { weekday: 'short' })) : '');
export const hora = (valor) => {
  const [h, m] = String(valor || '').split(':');
  if (!h || !m) return '';
  return `${Number(h)}h${m === '00' ? '' : m}`;
};
export const longo = (iso, dias) => {
  if (!iso) return 'Sem data';
  if (dias === 0) return 'Hoje';
  if (dias === 1) return 'Amanhã';
  const texto = D(iso).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return texto[0].toUpperCase() + texto.slice(1);
};
export const reais = (valor) => Number(valor || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 });
